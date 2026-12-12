// SPDX-License-Identifier: MIT
'use strict';

var assert = require('assert');
var config = require('../core/config.js');
var gameLib = require('../core/game.js');
var sim = require('../signals/sim.js');
var script = require('../signals/script.js');

var STILL = { rpm: 850, throttle: 0, speedKmh: 0 };

/* Runs a game ms long at dt with the source; returns the game. */
function run(game, source, t0, ms, dt, opts) {
    for (var t = t0 + dt; t <= t0 + ms; t += dt) game.step(dt, source.read(t), opts);
    return game;
}

function start(seed) {
    var g = gameLib.createGame({ seed: seed || 1 });
    var s = sim.createSimSource();
    s.blip(0, 0.8);
    run(g, s, 0, 100, 10);
    assert.strictEqual(g.status().phase, 'playing');
    return { g: g, s: s };
}

/* Steps until the score passes n or the game ends; an autopilot blips when the
 * bird is under the next gap's middle. */
function autopilot(g, s, ms) {
    var last = -1000;
    for (var t = 0; t < ms; t += 16) {
        var d = g.debug();
        var next = null;
        d.pipes.forEach(function (p) {
            if (p.x + config.PIPES.w > config.BIRD.x - 10 && (!next || p.x < next.x)) next = p;
        });
        var aim = next ? (next.gapTop + next.gapBottom) / 2 : 400;
        if (g.status().phase === 'playing' && d.y + config.BIRD.h / 2 > aim + 20 && d.vy > -50 && t - last > 250) {
            s.blip(100000 + t, 0.6);
            last = t;
        }
        g.step(16, s.read(100000 + t));
        if (g.status().phase !== 'playing') break;
    }
}

module.exports = [
    { name: 'Schwerkraft: die Figur fällt und wird schneller, bis maxFall', fn: function () {
        var o = start();
        var y0 = o.g.debug().y;
        run(o.g, o.s, 100, 200, 10);
        var d1 = o.g.debug();
        assert.ok(d1.y < y0 || d1.vy > -config.PHYSICS.jumpMax, 'nach dem Sprung');
        for (var i = 0; i < 100 && o.g.status().phase === 'playing'; i++) o.g.step(10, STILL);
        assert.ok(o.g.debug().vy <= config.PHYSICS.maxFall);
    } },
    { name: 'Gasstoß: Sprunghöhe skaliert mit der Stärke und ist gedeckelt', fn: function () {
        function vyAfter(to) {
            var g = gameLib.createGame({ seed: 1 });
            var s = sim.createSimSource();
            s.blip(0, to);
            var top = 0;
            for (var t = 10; t <= 250; t += 10) {
                g.step(10, s.read(t));
                top = Math.min(top, g.debug().vy);
            }
            return top;
        }
        var weak = vyAfter(0.3), mid = vyAfter(0.5), full = vyAfter(0.9), max = vyAfter(1);
        assert.ok(weak < 0 && mid < weak && full < mid, weak + ' ' + mid + ' ' + full);
        assert.ok(Math.abs(full - max) < 1e-9, 'gedeckelt');
        /* jumpMax, less one 10-ms step of gravity taken in the same step */
        assert.ok(Math.abs(full + config.PHYSICS.jumpMax) <= config.PHYSICS.gravity * 0.01 + 1e-9, String(full));
        var range = config.PHYSICS.jumpMax - config.PHYSICS.jumpMin;
        assert.ok(weak > -(config.PHYSICS.jumpMin + 0.2 * range), 'ein schwacher Stoß springt wenig über jumpMin: ' + weak);
    } },
    { name: 'Boden beendet das Spiel', fn: function () {
        var o = start();
        for (var i = 0; i < 400 && o.g.status().phase === 'playing'; i++) o.g.step(10, STILL);
        assert.strictEqual(o.g.status().phase, 'over');
    } },
    { name: 'Kollision mit einem Hindernis beendet das Spiel', fn: function () {
        var o = start();
        var d = o.g.debug();
        /* ein Hindernis genau an der Figur, die Lücke weit über ihr */
        o.g.placePipe(0, config.BIRD.x - 10, config.PLAY.y + 5, config.PLAY.y + 60);
        o.g.step(10, STILL);
        assert.strictEqual(o.g.status().phase, 'over');
        assert.ok(d.y > config.PLAY.y + 60);
    } },
    { name: 'durch die Lücke gibt einen Punkt, keine Kollision', fn: function () {
        var o = start();
        var y = o.g.debug().y;
        o.g.placePipe(0, config.BIRD.x - config.PIPES.w + 2, y - 100, y + 150);
        o.g.placePipe(1, 5000, 300, 500);
        o.g.placePipe(2, 6000, 300, 500);
        o.g.step(16, STILL);
        assert.strictEqual(o.g.status().phase, 'playing');
        assert.strictEqual(o.g.status().score, 1);
    } },
    { name: 'die Lücke wird mit der Punktzahl enger, bis gapMin', fn: function () {
        var o = start(3);
        var first = o.g.debug().gap;
        autopilot(o.g, o.s, 120000);
        var st = o.g.status();
        assert.ok(st.score >= 10, 'Autopilot schafft mindestens 10, war ' + st.score);
        assert.ok(o.g.debug().gap < first);
        assert.ok(o.g.debug().gap >= config.PIPES.gapMin);
    } },
    { name: 'Highscore steigt, Game Over, Neustart per Gasstoß erst nach overDelayMs', fn: function () {
        var g = gameLib.createGame({ seed: 5, highscore: 0 });
        var s = sim.createSimSource();
        s.blip(0, 0.8);
        run(g, s, 0, 100, 10);
        g.placePipe(0, config.BIRD.x - config.PIPES.w + 2, config.PLAY.y, config.PLAY.y + 400);
        g.step(10, STILL);
        assert.strictEqual(g.status().score, 1);
        for (var i = 0; i < 400 && g.status().phase === 'playing'; i++) g.step(10, STILL);
        var st = g.status();
        assert.strictEqual(st.phase, 'over');
        assert.strictEqual(st.highscore, 1);
        assert.ok(st.newHighscore);
        /* sofort ein Gasstoß: zu früh */
        var t = 10000;
        s.blip(t, 0.8);
        run(g, s, t, 150, 10);
        assert.strictEqual(g.status().phase, 'over');
        run(g, s, t + 150, config.RULES.overDelayMs, 10);
        s.blip(t + 1500, 0.8);
        run(g, s, t + 1500, 150, 10);
        assert.strictEqual(g.status().phase, 'playing');
        assert.strictEqual(g.status().score, 0);
        assert.strictEqual(g.status().highscore, 1);
    } },
    { name: 'deterministisch: gleicher Seed, gleiche Schritte, gleiche Listen', fn: function () {
        function trace(seed) {
            var g = gameLib.createGame({ seed: seed });
            var src = script.createScriptSource({ points: [{ t: 0, throttle: 0 }, { t: 50, throttle: 0.8 },
                { t: 300, throttle: 0 }, { t: 700, throttle: 0 }, { t: 760, throttle: 0.7 }, { t: 900, throttle: 0 }] });
            var out = [];
            for (var t = 0; t < 3000; t += 16) {
                g.step(16, src.read(t));
                out.push(JSON.stringify(g.draw()));
            }
            return out.join('\n');
        }
        assert.strictEqual(trace(42), trace(42));
        assert.notStrictEqual(trace(42), trace(43));
    } },
    { name: 'Drehzahl färbt den Hintergrund, kleines Zittern ändert nichts', fn: function () {
        var g = gameLib.createGame({ seed: 1 });
        g.step(16, { rpm: 900, throttle: 0, speedKmh: 0 });
        var a = g.draw()[0];
        g.step(16, { rpm: 960, throttle: 0, speedKmh: 0 });
        assert.strictEqual(g.draw()[0].rpm, a.rpm);
        g.step(16, { rpm: 7000, throttle: 0, speedKmh: 0 });
        var b = g.draw()[0];
        assert.ok(b.rpm > a.rpm);
        assert.ok(b.red);
    } }
];
