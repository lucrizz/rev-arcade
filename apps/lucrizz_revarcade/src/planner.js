// SPDX-License-Identifier: MIT
/**
 * From draw lists (core/game.js) to cluster-render messages: the first list
 * makes the layers, every later one sends only what changed, and a list
 * like the last sends nothing. Pure: no socket, Node 8 and browsers. The
 * cluster backend (cluster_backend.js) hands the messages to the
 * ClusterRender client; the preview counts their bytes (wireBytes).
 *
 * Messages are shaped as PROTOCOL.md has them, with the refs the client
 * gives out (1, 2, 3... in the order things are made; never reused):
 *   { op: 'asset', ref, target, format, w, h, sampling, wrap }
 *   { op: 'frame', ref, px }                    the asset's pixels, whole
 *   { op: 'layer', ref, target, kind: 'effect', class, z, x, y, w, h, fs }
 *   { op: 'bind', ref, sampler, asset }
 *   { op: 'uniform', ref, name, v, type? }
 *   { op: 'animate', ref, anim, property: 'uniform', name, keys, loop, interp }
 *   { op: 'stop', ref, anim }
 *   { op: 'set', ref, x?, y?, w?, rotate?, visible? }
 *   { op: 'drop', ref }
 *
 * Every draw object becomes one effect layer (iDrive 8 takes effect layers;
 * no cut-outs, no instances). An object a list leaves out is hidden
 * (visible 0), not dropped, so it comes back without a new shader.
 */
'use strict';

var sprites = require('./sprites.js');
var shaders = require('./shaders.js');

var Z = { backdrop: -100, pipe: 0, rect: 10, sprite: 20, text: 30 };
var FS = { backdrop: shaders.BACKDROP_FS, pipe: shaders.PIPE_FS, rect: shaders.RECT_FS, sprite: shaders.SPRITE_FS,
    text: shaders.TEXT_FS };
var TEXT_MAX = 32;
var CAP_SCALE = 3;   // the pipe's cap drawn at 3x, as the bird

function r5(v) {
    return Math.round(v * 1e5) / 1e5;
}

function vstr(values) {
    return values.map(r5).join(' ');
}

function cellUv(c) {
    var A = sprites.ATLAS;
    return [c.x / A.w, c.y / A.h, c.w / A.w, c.h / A.h];
}

/* The wire size of a message: the 5-byte header and its JSON body, or a
 * frame's header and pixels (PROTOCOL.md "Framing", "Frames"). */
function wireBytes(m) {
    if (m.op === 'frame') return 5 + 14 + m.px.length;
    var s = JSON.stringify(m);
    var n = 0;
    for (var i = 0; i < s.length; i++) {
        var c = s.charCodeAt(i);
        n += c < 0x80 ? 1 : c < 0x800 ? 2 : (c >= 0xD800 && c < 0xDC00) ? 2 : 3;
    }
    return 5 + n;
}

/* Where a text object is drawn: its rect, the glyph codes, the scale. */
function textBox(o) {
    var str = String(o.text).slice(0, TEXT_MAX);
    var scale = Math.max(1, Math.round(o.size / sprites.FONT.ch));
    var w = Math.max(1, str.length) * sprites.FONT.cw * scale;
    var h = sprites.FONT.ch * scale;
    var x = o.align === 'center' ? Math.round(o.x - w / 2) : o.align === 'right' ? Math.round(o.x - w) : Math.round(o.x);
    var codes = [];
    for (var i = 0; i < TEXT_MAX; i++) codes.push(i < str.length ? sprites.glyphCode(str.charAt(i)) : 0);
    return { x: x, y: Math.round(o.y), w: w, h: h, codes: codes, len: Math.max(1, str.length) };
}

/* The rect and uniforms an object's layer has. */
function look(o) {
    var C = { x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.w), h: Math.round(o.h), u: {}, rot: 0 };
    if (o.kind === 'backdrop') {
        var p = o.play;
        C.u.u_play = { v: vstr([(p.x - o.x) / o.w, (p.y - o.y) / o.h, p.w / o.w, p.h / o.h]) };
        C.u.u_px = { v: vstr([p.w, p.h]) };
        C.u.u_heat = { v: vstr([Math.max(0, Math.min(1, (o.rpm || 0) / 7000))]) };
        C.u.u_red = { v: o.red ? '1' : '0' };
        C.u.u_blank = { v: o.blank ? '1' : '0' };
    } else if (o.kind === 'rect') {
        C.u.u_color = { v: vstr(o.color) };
    } else if (o.kind === 'sprite') {
        C.u.u_cell = { v: vstr(cellUv(sprites.CELLS[o.sprite])) };
        C.rot = o.rot || 0;
        C.anim = o.anim || null;
    } else if (o.kind === 'pipe') {
        C.u.u_body = { v: vstr(cellUv(sprites.CELLS.pipe_body)) };
        C.u.u_cap = { v: vstr(cellUv(sprites.CELLS.pipe_cap)) };
        C.u.u_gap = { v: vstr([o.gapTop / o.h, o.gapBottom / o.h]) };
        C.u.u_caph = { v: vstr([sprites.CELLS.pipe_cap.h * CAP_SCALE / o.h]) };
        C.u.u_span = { v: vstr([o.u0, o.u1]) };
    } else if (o.kind === 'text') {
        var b = textBox(o);
        C.x = b.x;
        C.y = b.y;
        C.w = b.w;
        C.h = b.h;
        var F = sprites.FONT, A = sprites.ATLAS;
        C.u.u_font = { v: vstr([F.x / A.w, F.y / A.h, F.cw / A.w, F.ch / A.h]) };
        C.u.u_text = { v: b.codes.join(' '), type: 'vec4' };
        C.u.u_len = { v: String(b.len) };
        C.u.u_color = { v: vstr(o.color) };
    } else {
        return null;
    }
    return C;
}

function animKeys(name) {
    var a = sprites.ANIMS[name];
    var keys = a.cells.map(function (c, i) { return (i * a.ms) + ':' + cellUv(sprites.CELLS[c]).map(r5).join(','); });
    /* the first again at the end, so the loop holds the last cell its time too */
    keys.push((a.cells.length * a.ms) + ':' + cellUv(sprites.CELLS[a.cells[0]]).map(r5).join(','));
    return keys.join(' ');
}

function createPlanner(opts) {
    var o = opts || {};
    var target = o.target || 'widget';
    var atlasPx = o.atlas || sprites.buildAtlas();
    var nextRef = 1;
    var atlasRef = 0;
    var layers = {};   // id -> { ref, kind, x, y, w, h, rot, visible, u: {name: v}, anim, animNo }
    var order = [];    // ids in the order made

    function make(out, id, obj, C) {
        var ref = nextRef++;
        out.push({ op: 'layer', ref: ref, target: target, kind: 'effect', 'class': 'content', z: Z[obj.kind],
            x: C.x, y: C.y, w: C.w, h: C.h, fs: FS[obj.kind] });
        var L = { ref: ref, kind: obj.kind, x: C.x, y: C.y, w: C.w, h: C.h, rot: 0, visible: true, u: {}, anim: null,
            animNo: 0 };
        layers[id] = L;
        order.push(id);
        if (obj.kind !== 'backdrop' && obj.kind !== 'rect') out.push({ op: 'bind', ref: ref, sampler: 'u_atlas', asset: atlasRef });
        return L;
    }

    function update(out, L, C) {
        var set = { op: 'set', ref: L.ref };
        var any = false;
        ['x', 'y', 'w', 'h'].forEach(function (k) {
            if (L[k] !== C[k]) { set[k] = C[k]; L[k] = C[k]; any = true; }
        });
        if (L.rot !== C.rot) { set.rotate = C.rot; L.rot = C.rot; any = true; }
        if (!L.visible) { set.visible = 1; L.visible = true; any = true; }
        if (any) out.push(set);
        Object.keys(C.u).forEach(function (name) {
            var u = C.u[name];
            if (L.u[name] === u.v) return;
            /* the cell a running animation owns is set when it stops */
            if (name === 'u_cell' && C.anim && L.anim === C.anim) { L.u[name] = u.v; return; }
            var m = { op: 'uniform', ref: L.ref, name: name, v: u.v };
            if (u.type) m.type = u.type;
            out.push(m);
            L.u[name] = u.v;
        });
        if (L.kind === 'sprite' && (C.anim || null) !== L.anim) {
            if (L.anim) {
                out.push({ op: 'stop', ref: L.ref, anim: L.animNo });
                L.animNo = 0;
            }
            if (C.anim) {
                L.animNo = L.animNo || 1;
                out.push({ op: 'animate', ref: L.ref, anim: L.animNo, property: 'uniform', name: 'u_cell',
                    keys: animKeys(C.anim), loop: 1, interp: 'step' });
            }
            L.anim = C.anim || null;
        }
    }

    return {
        /* The messages that bring the cluster to this draw list. */
        plan: function (list) {
            var out = [];
            if (!atlasRef) {
                atlasRef = nextRef++;
                out.push({ op: 'asset', ref: atlasRef, target: target, format: 'rgba8', w: sprites.ATLAS.w,
                    h: sprites.ATLAS.h, sampling: 'nearest', wrap: 'clamp' });
                out.push({ op: 'frame', ref: atlasRef, px: atlasPx });
            }
            var seen = {};
            (list || []).forEach(function (obj) {
                var C = look(obj);
                if (!C || seen[obj.id]) return;
                seen[obj.id] = true;
                var L = layers[obj.id];
                if (L && L.kind !== obj.kind) throw new Error('draw object ' + obj.id + ' changed kind');
                if (!L) L = make(out, obj.id, obj, C);
                update(out, L, C);
            });
            order.forEach(function (id) {
                var L = layers[id];
                if (!seen[id] && L.visible) {
                    out.push({ op: 'set', ref: L.ref, visible: 0 });
                    L.visible = false;
                }
            });
            return out;
        },
        /* Drops every layer, then the atlas: nothing of the game stays on the
         * cluster. The next plan makes everything again. */
        dropAll: function () {
            var out = [];
            order.slice().reverse().forEach(function (id) { out.push({ op: 'drop', ref: layers[id].ref }); });
            if (atlasRef) out.push({ op: 'drop', ref: atlasRef });
            layers = {};
            order = [];
            atlasRef = 0;
            return out;
        },
        target: function () { return target; },
        refOf: function (id) { return layers[id] ? layers[id].ref : 0; }
    };
}

module.exports = { createPlanner: createPlanner, wireBytes: wireBytes, textBox: textBox, TEXT_MAX: TEXT_MAX,
    CAP_SCALE: CAP_SCALE };

/* generated by tools/build.js from backends/cluster/planner.js: edit that file, then npm run build */
