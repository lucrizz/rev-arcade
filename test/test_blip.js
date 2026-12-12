// SPDX-License-Identifier: MIT
'use strict';

var assert = require('assert');
var config = require('../core/config.js');
var blipLib = require('../core/blip.js');

/* Feeds a ramp from a to b over ms, in steps of dt; returns the blips. */
function ramp(d, t0, a, b, ms, dt) {
    var out = [];
    for (var t = 0; t <= ms; t += dt) {
        var r = d.sample(t0 + t, a + (b - a) * (ms ? t / ms : 1));
        if (r) out.push(r);
    }
    return out;
}

module.exports = [
    { name: 'Schwellen stehen in der Config: 150 ms, 0,25', fn: function () {
        assert.strictEqual(config.BLIP.windowMs, 150);
        assert.strictEqual(config.BLIP.minRise, 0.25);
    } },
    { name: 'Anstieg um 0,25 in 150 ms ist ein Gasstoß', fn: function () {
        var d = blipLib.createBlipDetector();
        d.sample(0, 0);
        assert.ok(d.sample(150, 0.25), 'genau 0,25 nach 150 ms');
        var d2 = blipLib.createBlipDetector();
        d2.sample(0, 0.1);
        var b = d2.sample(150, 0.36);
        assert.ok(b, 'erkannt');
        assert.ok(Math.abs(b.rise - 0.26) < 1e-9);
    } },
    { name: 'Anstieg knapp unter 0,25 ist keiner', fn: function () {
        var d = blipLib.createBlipDetector();
        assert.deepStrictEqual(ramp(d, 0, 0.1, 0.34, 140, 10), []);
    } },
    { name: 'derselbe Anstieg über mehr als 150 ms ist keiner', fn: function () {
        var d = blipLib.createBlipDetector();
        /* 0,3 über 300 ms: in jedem 150-ms-Fenster nur 0,15 */
        assert.deepStrictEqual(ramp(d, 0, 0, 0.3, 300, 10), []);
    } },
    { name: 'Stärke wächst mit dem Anstieg und ist gedeckelt', fn: function () {
        function strength(to) {
            var d = blipLib.createBlipDetector();
            d.sample(0, 0);
            return d.sample(60, to).strength;
        }
        assert.strictEqual(strength(0.25), 0);
        assert.ok(strength(0.45) > 0 && strength(0.45) < 1);
        assert.ok(strength(0.45) < strength(0.6));
        assert.strictEqual(strength(config.BLIP.fullRise), 1);
        assert.strictEqual(strength(1), 1);
    } },
    { name: 'gehaltenes Pedal ist ein Gasstoß, erst Loslassen macht wieder scharf', fn: function () {
        var d = blipLib.createBlipDetector();
        function fresh(list) { return list.filter(function (b) { return !b.update; }).length; }
        var n = fresh(ramp(d, 0, 0, 0.8, 60, 10));
        for (var t = 70; t < 1000; t += 10) { var b = d.sample(t, 0.8); if (b && !b.update) n++; }
        assert.strictEqual(n, 1);
        /* kurz lupfen und wieder drauf: ein zweiter */
        n += fresh(ramp(d, 1000, 0.8, 0.4, 100, 10));
        for (var t2 = 1110; t2 < 1400; t2 += 10) d.sample(t2, 0.4);
        n += fresh(ramp(d, 1400, 0.4, 0.9, 60, 10));
        assert.strictEqual(n, 2);
    } },
    { name: 'ein weiter steigender Stoß meldet sich sofort und wächst dann nach', fn: function () {
        var d = blipLib.createBlipDetector();
        var got = ramp(d, 0, 0, 0.9, 90, 10);
        assert.ok(got.length >= 2);
        assert.ok(!got[0].update, 'zuerst die Meldung');
        assert.ok(got[0].strength < 0.2, 'sofort beim Überschreiten der Schwelle');
        assert.ok(got.slice(1).every(function (b) { return b.update; }));
        assert.strictEqual(got[got.length - 1].strength, 1);
        /* nach dem Fenster wächst nichts mehr */
        assert.strictEqual(d.sample(400, 1), null);
    } },
    { name: 'ungültige Werte zählen als 0, Werte über 1 als 1', fn: function () {
        var d = blipLib.createBlipDetector();
        d.sample(0, NaN);
        d.sample(10, undefined);
        var b = d.sample(20, 5);
        assert.ok(b);
        assert.strictEqual(b.rise, 1);
    } },
    { name: 'reset vergisst den Verlauf', fn: function () {
        var d = blipLib.createBlipDetector();
        d.sample(0, 0);
        d.reset();
        assert.strictEqual(d.sample(50, 0.5), null);
    } }
];
