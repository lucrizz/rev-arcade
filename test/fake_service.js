// SPDX-License-Identifier: MIT
/**
 * A stand-in for cluster-render on a Unix socket, for tests: answers the
 * hello as an iDrive 8 service does (PROTOCOL.md "Service to client"),
 * checks every message against PROTOCOL.md and records it.
 *
 * Checks: the framing (u32 LE length | u8 type | body), type J or F only;
 * J: a flat JSON object (string and number values; no arrays, objects,
 * booleans or null), a known op with only that op's fields, refs made
 * before they are used, unique, positive; layers on a target the hello
 * named, class and z in range, effect layers with fs; uniforms 1-4
 * numbers, or with type whole elements up to 1024; animate keys well
 * formed (at most 256, the same count each); at most 64 layers and 16
 * assets; F: an asset's ref, pixels the size of the asset (w*h*4 for
 * rgba8, whole) or of its rects.
 */
'use strict';

var net = require('net');
var fs = require('fs');

var HELLO_TARGETS = 'map:874x749,hud:353x203,guide:702x213,widget:2240x896,popup:2240x896';

var SET_FIELDS = ['class', 'z', 'x', 'y', 'w', 'h', 'visible', 'exclusive', 'prewarm', 'preload', 'contend',
    'guide_hold', 'yield', 'others_fps', 'hosted', 'opacity', 'rotate', 'sx', 'sy', 'px', 'py'];
var LOOK = ['blend', 'blend_src', 'blend_dst', 'blend_src_alpha', 'blend_dst_alpha', 'blend_op', 'blend_op_alpha',
    'color_mask'];
var FIELDS = {
    hello: ['app', 'proto'],
    layer: ['ref', 'target', 'kind', 'canvas', 'fs', 'vs', 'time_fps', 'time'].concat(SET_FIELDS, LOOK),
    asset: ['ref', 'target', 'format', 'w', 'h', 'sampling', 'wrap', 'wrap_u', 'wrap_v', 'anisotropy', 'cube'],
    set: ['ref'].concat(SET_FIELDS, LOOK),
    uniform: ['ref', 'name', 'v', 'type', 'part'],
    bind: ['ref', 'part', 'sampler', 'asset'],
    animate: ['ref', 'part', 'anim', 'property', 'name', 'keys', 'loop', 'interp'],
    stop: ['ref', 'anim'],
    drop: ['ref'],
    status: []
};
var WIDTH = { float: 1, vec2: 2, vec3: 3, vec4: 4, mat4: 16 };

function createFakeService(sockPath, opts) {
    var o = opts || {};
    var targets = o.targets || HELLO_TARGETS;
    var targetNames = targets.split(',').map(function (t) { return t.split(':')[0]; });
    var errors = [];
    var messages = [];   // { t, type, bytes, json }
    var conns = [];
    var state = null;

    function fail(why, m) {
        errors.push(why + (m ? ': ' + JSON.stringify(m).slice(0, 200) : ''));
    }

    function freshState() {
        return { hello: false, refs: {}, layers: 0, assets: 0 };
    }

    function send(sock, obj) {
        var body = Buffer.from(JSON.stringify(obj), 'utf8');
        var m = Buffer.alloc(5 + body.length);
        m.writeUInt32LE(body.length + 1, 0);
        m[4] = 0x4a;
        body.copy(m, 5);
        sock.write(m);
    }

    function checkJson(sock, m) {
        if (!m || typeof m !== 'object' || Array.isArray(m)) return fail('not an object', m);
        Object.keys(m).forEach(function (k) {
            var v = m[k];
            if (typeof v !== 'string' && !(typeof v === 'number' && isFinite(v))) fail('value of ' + k + ' not a string or finite number', m);
        });
        var known = FIELDS[m.op];
        if (!known) return fail('unknown op ' + m.op, m);
        Object.keys(m).forEach(function (k) {
            if (k !== 'op' && known.indexOf(k) < 0) fail('field ' + k + ' not of op ' + m.op, m);
        });
        if (m.op === 'hello') {
            if (state.hello) fail('second hello', m);
            if (m.proto !== 1) fail('proto not 1', m);
            state.hello = true;
            send(sock, { ev: 'hello', proto: 1, backend: 'id8', targets: targets, render_state: 1, samplers: 1,
                text: 1, canvas: 1, cutout: 0 });
            return;
        }
        if (!state.hello) fail('op before hello', m);
        if (m.op === 'status') return;
        if (!(typeof m.ref === 'number' && m.ref > 0 && Math.floor(m.ref) === m.ref)) return fail('bad ref', m);
        var r = state.refs[m.ref];
        if (m.op === 'layer' || m.op === 'asset') {
            if (r) return fail('ref made twice', m);
            if (targetNames.indexOf(m.target) < 0) fail('target ' + m.target + ' not in hello', m);
            if (m.op === 'layer') {
                if (++state.layers > 64) fail('more than 64 layers', m);
                if (m.kind !== 'effect') fail('only effect layers expected', m);
                if (typeof m.fs !== 'string' || !m.fs || m.fs.length > 65536) fail('effect without fs', m);
                if (m['class'] !== undefined && ['ambient', 'content', 'overlay', 'alert'].indexOf(m['class']) < 0) fail('class', m);
                if (m.z !== undefined && (m.z < -1000 || m.z > 1000)) fail('z out of range', m);
                state.refs[m.ref] = { kind: 'layer', target: m.target };
            } else {
                if (++state.assets > 16) fail('more than 16 assets', m);
                if ((m.format || 'rgba8') !== 'rgba8') fail('only rgba8 expected (iDrive 8: etc2 untested)', m);
                if (!(m.w >= 1 && m.w <= 2048 && m.h >= 1 && m.h <= 2048)) fail('asset size', m);
                state.refs[m.ref] = { kind: 'asset', target: m.target, w: m.w, h: m.h };
            }
            return;
        }
        if (!r) return fail(m.op + ' of a ref not made', m);
        if (m.op === 'drop') {
            if (r.kind === 'layer') state.layers--;
            else state.assets--;
            delete state.refs[m.ref];
            return;
        }
        if (r.kind !== 'layer') return fail(m.op + ' of an asset', m);
        if (m.op === 'set') {
            if (Object.keys(m).length < 3) fail('set without fields', m);
            ['x', 'y', 'w', 'h', 'z', 'rotate'].forEach(function (k) {
                if (m[k] !== undefined && typeof m[k] !== 'number') fail(k + ' not a number', m);
            });
            if (m.visible !== undefined && m.visible !== 0 && m.visible !== 1) fail('visible not 0/1', m);
        } else if (m.op === 'uniform') {
            var nums = String(m.v).split(' ');
            if (!nums.every(function (x) { return x !== '' && isFinite(Number(x)); })) fail('v not numbers', m);
            if (m.type === undefined) {
                if (nums.length < 1 || nums.length > 4) fail('v needs 1-4 numbers without type', m);
            } else if (!WIDTH[m.type] || nums.length % WIDTH[m.type] || nums.length > 1024) fail('v does not fit type', m);
        } else if (m.op === 'bind') {
            var a = state.refs[m.asset];
            if (!a || a.kind !== 'asset') fail('bind of no asset', m);
            else if (a.target !== r.target) fail('bind across targets', m);
        } else if (m.op === 'animate') {
            if (['rotate', 'translate', 'scale', 'uniform'].indexOf(m.property) < 0) fail('property', m);
            if (m.property === 'uniform' && !m.name) fail('uniform animation without name', m);
            var keys = String(m.keys).split(' ');
            if (keys.length > 256) fail('more than 256 keys', m);
            var width = -1, lastT = -1;
            keys.forEach(function (k) {
                var parts = k.split(':');
                var t = Number(parts[0]);
                var vals = (parts[1] || '').split(',');
                if (!(t >= lastT)) fail('keys not ascending', m);
                lastT = t;
                if (width >= 0 && vals.length !== width) fail('keys of different widths', m);
                width = vals.length;
                if (!vals.every(function (x) { return isFinite(Number(x)) && x !== ''; })) fail('key values', m);
            });
            if (m.property === 'uniform' && [1, 3, 4].indexOf(width) < 0) fail('uniform key width', m);
            if (['linear', 'step'].indexOf(m.interp) < 0) fail('interp', m);
            if (m.loop !== 0 && m.loop !== 1) fail('loop', m);
        }
    }

    function checkFrame(body) {
        if (body.length < 14) return fail('frame too short');
        var ref = body.readUInt32LE(0);
        var n = body.readUInt16LE(12);
        var a = state.refs[ref];
        if (!a || a.kind !== 'asset') return fail('frame of no asset ' + ref);
        var head = 14 + n * 8;
        var need = 0;
        if (n === 0) need = a.w * a.h * 4;
        for (var i = 0; i < n; i++) {
            var w = body.readUInt16LE(14 + i * 8 + 4), h = body.readUInt16LE(14 + i * 8 + 6);
            need += w * h * 4;
        }
        if (body.length - head !== need) fail('frame pixels ' + (body.length - head) + ' not ' + need);
    }

    var server = net.createServer(function (sock) {
        conns.push(sock);
        state = freshState();
        var buf = Buffer.alloc(0);
        sock.on('data', function (d) {
            buf = Buffer.concat([buf, d]);
            while (buf.length >= 5) {
                var len = buf.readUInt32LE(0);
                if (len < 1) { fail('length 0'); buf = Buffer.alloc(0); return; }
                if (buf.length < 4 + len) break;
                var type = buf[4];
                var body = buf.slice(5, 4 + len);
                buf = buf.slice(4 + len);
                var rec = { t: Date.now(), type: String.fromCharCode(type), bytes: 4 + len };
                messages.push(rec);
                if (type === 0x4a) {
                    var m;
                    try {
                        m = JSON.parse(body.toString('utf8'));
                    } catch (e) {
                        fail('JSON does not parse');
                        continue;
                    }
                    rec.json = m;
                    checkJson(sock, m);
                } else if (type === 0x46) {
                    checkFrame(body);
                } else {
                    fail('unexpected message type ' + type);
                }
            }
        });
        sock.on('error', function () {});
    });

    return {
        listen: function () {
            try { fs.unlinkSync(sockPath); } catch (e) { /* none */ }
            return new Promise(function (res) { server.listen(sockPath, res); });
        },
        /* tells the client a layer's state (PROTOCOL.md "layer" event) */
        layerEvent: function (ref, st) {
            conns.forEach(function (c) { send(c, { ev: 'layer', ref: ref, target: 'widget', state: st }); });
        },
        errors: errors,
        messages: messages,
        state: function () { return state; },
        close: function () {
            conns.forEach(function (c) { c.destroy(); });
            return new Promise(function (res) { server.close(function () { res(); }); });
        }
    };
}

module.exports = { createFakeService: createFakeService, HELLO_TARGETS: HELLO_TARGETS };
