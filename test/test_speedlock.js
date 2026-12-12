// SPDX-License-Identifier: MIT
/**
 * The speed lock (core/game.js): the game runs only at exactly 0 km/h.
 */
'use strict';

var assert = require('assert');
var gameLib = require('../core/game.js');
var sim = require('../signals/sim.js');
var car = require('../signals/car.js');

function playing() {
    var g = gameLib.createGame({ seed: 9 });
    var s = sim.createSimSource();
    s.blip(0, 0.8);
    for (var t = 10; t <= 100; t += 10) g.step(10, s.read(t));
    assert.strictEqual(g.status().phase, 'playing');
    return { g: g, s: s };
}

function onlyPaused(list) {
    assert.deepStrictEqual(list.map(function (o) { return o.id; }), ['bg', 'msg']);
    assert.strictEqual(list[0].blank, true, 'der Hintergrund ist schwarz');
    assert.strictEqual(list[1].text, 'PAUSIERT');
}

module.exports = [
    { name: 'rollt das Auto, pausiert das Spiel im selben Schritt und zeigt nur PAUSIERT', fn: function () {
        [0.1, 1, 5, 250, -1].forEach(function (speed) {
            var o = playing();
            var before = o.g.debug();
            o.g.step(16, { rpm: 900, throttle: 0, speedKmh: speed });
            assert.strictEqual(o.g.status().phase, 'paused', 'bei ' + speed);
            onlyPaused(o.g.draw());
            /* nichts bewegt sich weiter */
            var after = o.g.debug();
            assert.strictEqual(after.y, before.y);
            assert.deepStrictEqual(after.pipes, before.pipes);
        });
    } },
    { name: 'fehlendes oder ungültiges Tempo zählt als rollend', fn: function () {
        [undefined, null, NaN, Infinity, '0', {}].forEach(function (speed) {
            var o = playing();
            o.g.step(16, { rpm: 900, throttle: 0, speedKmh: speed });
            assert.strictEqual(o.g.status().phase, 'paused', 'bei ' + String(speed));
        });
        var o2 = playing();
        o2.g.step(16, {});
        assert.strictEqual(o2.g.status().phase, 'paused');
    } },
    { name: 'auch im Startbildschirm und nach Game Over sperrt das Tempo', fn: function () {
        var g = gameLib.createGame({ seed: 1 });
        g.step(16, { rpm: 900, throttle: 0, speedKmh: 3 });
        onlyPaused(g.draw());
        var s = sim.createSimSource({ speedKmh: 3 });
        s.blip(100, 1);
        for (var t = 100; t < 400; t += 10) g.step(10, s.read(t));
        assert.strictEqual(g.status().phase, 'paused', 'Gasstoß während der Fahrt startet nichts');
    } },
    { name: 'Gasstöße während der Fahrt werden verworfen; zurück bei 0 braucht es einen neuen', fn: function () {
        var o = playing();
        o.s.set({ speedKmh: 4 });
        o.s.blip(200, 1);
        for (var t = 110; t <= 260; t += 10) o.g.step(10, o.s.read(t));
        assert.strictEqual(o.g.status().phase, 'paused');
        /* steht wieder, Pedal noch vom Stoß oben: kein Weiterspielen */
        o.s.set({ speedKmh: 0 });
        for (var t2 = 270; t2 <= 700; t2 += 10) o.g.step(10, o.s.read(t2));
        assert.strictEqual(o.g.status().phase, 'resume');
        var y = o.g.debug().y;
        for (var t3 = 710; t3 <= 1500; t3 += 10) o.g.step(10, o.s.read(t3));
        assert.strictEqual(o.g.debug().y, y, 'ohne Gasstoß bewegt sich nichts');
        o.s.blip(1600, 0.8);
        for (var t4 = 1510; t4 <= 1700; t4 += 10) o.g.step(10, o.s.read(t4));
        assert.strictEqual(o.g.status().phase, 'playing');
    } },
    { name: 'die Signalquelle car ohne Werte hält das Spiel pausiert', fn: function () {
        var c = car.createCarSource();
        var g = gameLib.createGame({ seed: 1 });
        g.step(16, c.read(1000));
        assert.strictEqual(g.status().phase, 'paused');
        c.feed({ rpm: 800, throttle: 0, speedKmh: 0 }, 2000);
        g.step(16, c.read(2100));
        assert.strictEqual(g.status().phase, 'resume');
        /* veraltete Werte (älter als staleMs) zählen als fehlend */
        g.step(16, c.read(5000));
        assert.strictEqual(g.status().phase, 'paused');
    } },
    { name: 'hold (Widget nicht angezeigt) friert das Spiel ein', fn: function () {
        var o = playing();
        var y = o.g.debug().y;
        for (var t = 0; t < 1000; t += 16) o.g.step(16, { rpm: 900, throttle: 0, speedKmh: 0 }, { hold: true });
        assert.strictEqual(o.g.debug().y, y);
        assert.strictEqual(o.g.status().phase, 'resume');
    } }
];
