// SPDX-License-Identifier: MIT
/**
 * The cluster backend: draw lists onto the cluster through cluster-render
 * (its Node client, cluster_render_client.js, MPL-2.0). Node 8; only the
 * builtins net and events (through the client).
 *
 *   var be = createClusterBackend({ app: 'lucrizz_revarcade' });
 *   be.start();
 *   be.draw(game.draw());    // as often as wanted; at most maxHz go out
 *   be.held()                // true while the layers are not shown: pause the game
 *   be.setActive(false);     // drops everything; true makes it again
 *   be.stop();
 *
 * The target: 'revarcade' when the service's hello names it (the optional
 * tool revarcade-widget adds it), else 'widget'. Nothing here stops,
 * starts or restarts the service; a lost connection is the client's to
 * make again (it replays every layer).
 */
'use strict';

var client = require('./cluster_render_client.js');
var plannerLib = require('./planner.js');
var sprites = require('./sprites.js');

var OWN_TARGET = 'revarcade';

/* The target to draw on, from a hello's targets ("name:WxH,..."). */
function pickTarget(targets) {
    var names = String(targets || '').split(',').map(function (t) { return t.split(':')[0]; });
    return names.indexOf(OWN_TARGET) >= 0 ? OWN_TARGET : 'widget';
}

function createClusterBackend(opts) {
    var o = opts || {};
    var Render = o.ClusterRender || client.ClusterRender;
    var cr = new Render(o.app || 'lucrizz_revarcade', o.socketPath);
    var log = o.log || function () {};
    var now = o.now || function () { return Date.now(); };
    var minGap = 1000 / (o.maxHz || 30);
    var atlas = o.atlas || sprites.buildAtlas();
    var planner = null;
    var refs = {};          // planner ref -> client ref
    var active = true;
    var ready = false;
    var bgState = '';       // the backdrop layer's last state
    var lastSent = -Infinity;
    var pending = null;     // the newest list not sent yet
    var sentBytes = 0;
    var started = false;

    cr.on('ready', function () {
        ready = true;
        var t = pickTarget(cr.targets);
        if (planner && planner.target() !== t) {
            /* the target changed under us (the tool installed or removed):
             * start over on the new one */
            apply(planner.dropAll());
            planner = null;
        }
        if (!planner) planner = plannerLib.createPlanner({ target: t, atlas: atlas });
        log('cluster-render ready, target ' + t);
        if (pending) flush(true);
    });
    cr.on('disconnected', function () {
        ready = false;
        bgState = '';
    });
    cr.on('layer', function (ref, state, reason) {
        if (planner && ref === refs[planner.refOf('bg')]) {
            bgState = state;
            log('layer ' + state + (reason ? ' (' + reason + ')' : ''));
        }
    });
    cr.on('refused', function (op, ref, reason) {
        log('refused ' + op + ' ' + ref + ': ' + reason);
    });
    cr.on('quarantine', function (why) {
        if (why) log('quarantined: ' + why);
    });

    function bytesOf(m) {
        return plannerLib.wireBytes(m);
    }

    function numbers(v) {
        return String(v).split(' ').map(Number);
    }

    function apply(msgs) {
        msgs.forEach(function (m) {
            var ref = refs[m.ref];
            sentBytes += bytesOf(m);
            if (m.op === 'asset') {
                refs[m.ref] = cr.asset({ target: m.target, format: m.format, w: m.w, h: m.h, sampling: m.sampling,
                    wrap: m.wrap });
            } else if (m.op === 'frame') {
                var px = Buffer.from(m.px.buffer, m.px.byteOffset, m.px.length);
                cr.pixels(ref, null, px);
            } else if (m.op === 'layer') {
                refs[m.ref] = cr.effect({ target: m.target, klass: m['class'], z: m.z, x: m.x, y: m.y, w: m.w, h: m.h,
                    fs: m.fs });
            } else if (m.op === 'bind') {
                cr.bind(ref, m.sampler, refs[m.asset]);
            } else if (m.op === 'uniform') {
                cr.uniform(ref, m.name, numbers(m.v), m.type ? { type: m.type } : undefined);
            } else if (m.op === 'animate') {
                cr.animate(ref, { anim: m.anim, property: m.property, name: m.name, keys: m.keys, loop: !!m.loop,
                    interp: m.interp });
            } else if (m.op === 'stop') {
                cr.stop(ref, m.anim);
            } else if (m.op === 'set') {
                var s = {};
                ['x', 'y', 'w', 'h', 'visible'].forEach(function (k) { if (m[k] !== undefined) s[k] = m[k]; });
                if (m.rotate !== undefined) s.rotate = m.rotate;
                cr.set(ref, s);
            } else if (m.op === 'drop') {
                cr.drop(ref);
                delete refs[m.ref];
            }
        });
    }

    function flush(force) {
        if (!ready || !planner || !active || !pending) return;
        var t = now();
        if (!force && t - lastSent < minGap) return;
        lastSent = t;
        var list = pending;
        pending = null;
        apply(planner.plan(list));
    }

    return {
        start: function () {
            if (started) return;
            started = true;
            cr.connect();
        },
        stop: function () {
            if (!started) return;
            started = false;
            if (planner) apply(planner.dropAll());
            planner = null;
            cr.close();
            ready = false;
        },
        /* the newest draw list; sent now or with the next draw after minGap */
        draw: function (list) {
            pending = list;
            flush(false);
        },
        /* game on (true) or off: off drops every layer, and the cluster
         * shows its own content again */
        setActive: function (on) {
            if (on === active) return;
            active = !!on;
            if (!active && planner) {
                apply(planner.dropAll());
                bgState = '';
            }
        },
        /* the game waits while this is true: not connected, switched off,
         * or the layers not on screen */
        held: function () {
            return !ready || !active || bgState !== 'shown';
        },
        /* the client's ref of the backdrop layer, whose state held() follows */
        bgRef: function () {
            return planner ? refs[planner.refOf('bg')] || 0 : 0;
        },
        state: function () {
            return { ready: ready, active: active, layer: bgState, target: planner ? planner.target() : '',
                bytes: sentBytes };
        },
        client: cr
    };
}

module.exports = { createClusterBackend: createClusterBackend, pickTarget: pickTarget, OWN_TARGET: OWN_TARGET };

/* generated by tools/build.js from backends/cluster/cluster_backend.js: edit that file, then npm run build */
