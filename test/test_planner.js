// SPDX-License-Identifier: MIT
'use strict';

var assert = require('assert');
var gameLib = require('../core/game.js');
var sim = require('../signals/sim.js');
var plannerLib = require('../backends/cluster/planner.js');
var sprites = require('../core/sprites.js');

function bytes(msgs) {
    return msgs.reduce(function (n, m) { return n + plannerLib.wireBytes(m); }, 0);
}

module.exports = [
    { name: 'die erste Liste macht Atlas und Layer, danach nur Änderungen', fn: function () {
        var g = gameLib.createGame({ seed: 1 });
        var p = plannerLib.createPlanner();
        var first = p.plan(g.draw());
        assert.strictEqual(first[0].op, 'asset');
        assert.strictEqual(first[1].op, 'frame');
        assert.strictEqual(first[1].px.length, sprites.ATLAS.w * sprites.ATLAS.h * 4);
        var layers = first.filter(function (m) { return m.op === 'layer'; });
        assert.strictEqual(layers.length, g.draw().length);
        assert.deepStrictEqual(p.plan(g.draw()), [], 'dieselbe Liste: nichts');
    } },
    { name: 'Leerlauf (Startbildschirm, Pause, Game Over) sendet nichts', fn: function () {
        var g = gameLib.createGame({ seed: 1 });
        var s = sim.createSimSource();
        var p = plannerLib.createPlanner();
        var t = 0;
        function settle(ms) {
            for (var end = t + ms; t < end; t += 33) {
                g.step(33, s.read(t));
                p.plan(g.draw());
            }
        }
        function quiet(ms) {
            var n = 0;
            for (var end = t + ms; t < end; t += 33) {
                g.step(33, s.read(t));
                n += bytes(p.plan(g.draw()));
            }
            return n;
        }
        settle(200);
        assert.strictEqual(quiet(3000), 0, 'Startbildschirm');
        s.blip(t, 0.7);
        settle(500);
        s.set({ speedKmh: 8 });
        settle(100);
        assert.strictEqual(quiet(3000), 0, 'pausiert');
        s.set({ speedKmh: 0 });
        settle(100);
        assert.strictEqual(quiet(3000), 0, 'wartet auf Gasstoß');
        s.blip(t, 0.7);
        settle(6000);
        assert.strictEqual(g.status().phase, 'over');
        assert.strictEqual(quiet(3000), 0, 'Game Over');
    } },
    { name: 'Drehzahl-Zittern im Leerlauf sendet nichts', fn: function () {
        var g = gameLib.createGame({ seed: 1 });
        var p = plannerLib.createPlanner();
        g.step(33, { rpm: 850, throttle: 0, speedKmh: 0 });
        p.plan(g.draw());
        var n = 0;
        for (var i = 0; i < 300; i++) {
            g.step(33, { rpm: 850 + ((i * 37) % 120) - 60, throttle: 0, speedKmh: 0 });
            n += bytes(p.plan(g.draw()));
        }
        assert.strictEqual(n, 0);
    } },
    { name: 'beim Spielen bleibt der Verkehr klein (unter 16 KB/s bei 30 Updates/s)', fn: function () {
        var g = gameLib.createGame({ seed: 2 });
        var s = sim.createSimSource();
        var p = plannerLib.createPlanner();
        p.plan(g.draw());
        var t = 0, total = 0;
        s.blip(0, 0.7);
        for (var i = 0; i < 300; i++) {
            t += 33;
            if (i % 12 === 0) s.blip(t, 0.6);
            g.step(33, s.read(t));
            total += bytes(p.plan(g.draw()));
        }
        assert.ok(total / 10 < 16 * 1024, (total / 10) + ' B/s');
    } },
    { name: 'was fehlt, wird versteckt und kommt ohne neuen Layer zurück', fn: function () {
        var p = plannerLib.createPlanner();
        var a = { id: 'a', kind: 'rect', x: 900, y: 300, w: 10, h: 10, color: [1, 0, 0, 1] };
        p.plan([a]);
        assert.deepStrictEqual(p.plan([]), [{ op: 'set', ref: p.refOf('a'), visible: 0 }]);
        var back = p.plan([a]);
        assert.deepStrictEqual(back, [{ op: 'set', ref: p.refOf('a'), visible: 1 }]);
    } },
    { name: 'dropAll nimmt alles weg, Layer vor dem Atlas; Refs werden nie wiederverwendet', fn: function () {
        var g = gameLib.createGame({ seed: 1 });
        var p = plannerLib.createPlanner();
        var first = p.plan(g.draw());
        var drops = p.dropAll();
        assert.strictEqual(drops.length, first.filter(function (m) { return m.op === 'layer' || m.op === 'asset'; }).length);
        assert.strictEqual(drops[drops.length - 1].ref, first[0].ref, 'der Atlas zuletzt');
        var again = p.plan(g.draw());
        var maxOld = Math.max.apply(null, first.map(function (m) { return m.ref; }));
        assert.ok(again[0].ref > maxOld);
    } },
    { name: 'Sprite-Animation läuft im Dienst: ein animate, keine Uniform pro Bild', fn: function () {
        var p = plannerLib.createPlanner();
        var bird = { id: 'b', kind: 'sprite', x: 950, y: 400, w: 51, h: 36, sprite: 'bird_mid', anim: 'flap', rot: 0 };
        var first = p.plan([bird]);
        var anim = first.filter(function (m) { return m.op === 'animate'; });
        assert.strictEqual(anim.length, 1);
        assert.strictEqual(anim[0].interp, 'step');
        assert.strictEqual(anim[0].loop, 1);
        anim[0].keys.split(' ').forEach(function (k) { assert.strictEqual(k.split(':')[1].split(',').length, 4); });
        assert.deepStrictEqual(p.plan([bird]), []);
        var dead = Object.assign({}, bird, { sprite: 'bird_dead', anim: null });
        var msgs = p.plan([dead]);
        assert.ok(msgs.some(function (m) { return m.op === 'stop'; }));
        assert.ok(msgs.some(function (m) { return m.op === 'uniform' && m.name === 'u_cell'; }));
    } },
    { name: 'wireBytes zählt Kopf und UTF-8', fn: function () {
        assert.strictEqual(plannerLib.wireBytes({ op: 'drop', ref: 1 }), 5 + '{"op":"drop","ref":1}'.length);
        assert.strictEqual(plannerLib.wireBytes({ op: 'x', s: 'ä' }), 5 + '{"op":"x","s":"ä"}'.length + 1);
        assert.strictEqual(plannerLib.wireBytes({ op: 'frame', ref: 1, px: new Uint8Array(16) }), 5 + 14 + 16);
    } }
];
