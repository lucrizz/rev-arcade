// SPDX-License-Identifier: MIT
/**
 * Everything of the game lies where the M layout shows it, below the notch,
 * inside both measured safe rects (cluster-render README.md "iDrive 8").
 */
'use strict';

var assert = require('assert');
var config = require('../core/config.js');
var gameLib = require('../core/game.js');
var sim = require('../signals/sim.js');
var planner = require('../backends/cluster/planner.js');

function inside(r, a) {
    return r.x >= a.x && r.y >= a.y && r.x + r.w <= a.x + a.w && r.y + r.h <= a.y + a.h;
}

/* the rect an object covers on the canvas */
function box(o) {
    if (o.kind === 'text') {
        var b = planner.textBox(o);
        return { x: b.x, y: b.y, w: b.w, h: b.h };
    }
    if (o.kind === 'sprite' && o.rot) {
        /* turned about its centre: the circle around it */
        var r = Math.ceil(Math.sqrt(o.w * o.w + o.h * o.h) / 2);
        return { x: o.x + o.w / 2 - r, y: o.y + o.h / 2 - r, w: 2 * r, h: 2 * r };
    }
    return { x: o.x, y: o.y, w: o.w, h: o.h };
}

function check(list, where) {
    var V = config.VISIBLE;
    list.forEach(function (o) {
        if (o.kind === 'backdrop') {
            assert.ok(inside(o.play, V.m), where + ': Spielfeld im M-Layout');
            return;
        }
        var b = box(o);
        assert.ok(inside(b, V.m), where + ': ' + o.id + ' im M-Layout ' + JSON.stringify(b));
        assert.ok(inside(b, V.safeLayout4) && inside(b, V.safeLayout5), where + ': ' + o.id + ' in beiden Safe-Rects');
        assert.ok(b.y >= V.notchBottom, where + ': ' + o.id + ' unter dem Ausschnitt');
    });
}

module.exports = [
    { name: 'das Spielfeld liegt im M-Layout, unter dem Ausschnitt, in beiden Safe-Rects', fn: function () {
        var P = config.PLAY, V = config.VISIBLE;
        assert.ok(inside(P, V.m) && inside(P, V.normal));
        assert.ok(P.y >= V.notchBottom);
        assert.ok(inside(P, V.safeLayout4) && inside(P, V.safeLayout5));
    } },
    { name: 'jedes Zeichenobjekt bleibt in jedem Zustand im sichtbaren Bereich', fn: function () {
        var g = gameLib.createGame({ seed: 11 });
        var s = sim.createSimSource();
        check(g.draw(), 'Start');
        var t = 0;
        for (var i = 0; i < 3000; i++) {
            t += 16;
            if (i % 30 === 0) s.blip(t, 0.5 + (i % 90) / 300);
            if (i === 2000) s.set({ speedKmh: 2 });
            if (i === 2100) s.set({ speedKmh: 0 });
            g.step(16, s.read(t));
            check(g.draw(), 'Schritt ' + i + ' (' + g.status().phase + ')');
        }
    } },
    { name: 'lange Texte (Rekord mit 6 Stellen) passen noch', fn: function () {
        var g = gameLib.createGame({ seed: 1, highscore: 999999 });
        check(g.draw(), 'Rekord');
    } }
];
