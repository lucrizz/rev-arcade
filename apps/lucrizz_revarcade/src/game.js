// SPDX-License-Identifier: MIT
/**
 * Rev Bird: the game, with no input or output of its own.
 *
 *   var game = createGame({ seed: 42, highscore: 0 });
 *   game.step(dtMs, { rpm, throttle, speedKmh }, { hold: false });
 *   var list = game.draw();     // draw objects, below
 *   var s = game.status();      // { phase, score, highscore, newHighscore }
 *
 * The figure falls; a throttle blip (core/blip.js) makes it jump, higher
 * for a stronger blip, capped. Pipes come from the right; their gap
 * narrows with the score. The game runs only at a standstill: any
 * speedKmh other than exactly 0 (also a missing or invalid one) pauses it
 * at once and the draw list is a black canvas (backdrop blank) and the word
 * PAUSIERT alone. Back at 0 it waits
 * for a blip before it goes on. opts.hold (the widget not on screen, the
 * game switched off) freezes it the same way, without the pause screen.
 *
 * Draw objects (canvas pixels, top-left; ids stay the same from frame to
 * frame, an object left out is not drawn):
 *   { id, kind: 'backdrop', x, y, w, h, play: {x,y,w,h}, rpm, red, blank (all black) }
 *   { id, kind: 'rect', x, y, w, h, color: [r,g,b,a] }
 *   { id, kind: 'sprite', x, y, w, h, sprite, anim (ANIMS name or null), rot (degrees) }
 *   { id, kind: 'pipe', x, y, w, h, gapTop, gapBottom (px from y), u0, u1 (the part of the pipe's width shown) }
 *   { id, kind: 'text', x, y, size, align ('left'|'center'|'right', about x), text, color }
 *
 * Deterministic: the same seed and the same steps give the same lists.
 * Node 8 and browsers.
 */
'use strict';

var config = require('./config.js');
var rngLib = require('./rng.js');
var blipLib = require('./blip.js');

var PLAY = config.PLAY;
var C = config.COLORS;

function createGame(opts) {
    var o = opts || {};
    var cfg = o.config || config;
    var rng = rngLib.createRng(o.seed === undefined ? 1 : o.seed);
    var blip = blipLib.createBlipDetector(cfg.BLIP);
    var groundTop = PLAY.y + PLAY.h - cfg.GROUND.h;
    /* the figure turns about its centre: its top stays this far below the
     * play area's, so the turned sprite stays inside it */
    var ceiling = PLAY.y + Math.ceil(Math.sqrt(cfg.BIRD.w * cfg.BIRD.w + cfg.BIRD.h * cfg.BIRD.h) / 2 - cfg.BIRD.h / 2);

    var s = {
        phase: 'ready',
        resumeTo: 'ready',
        now: 0,
        overMs: 0,
        score: 0,
        highscore: Math.max(0, Math.floor(o.highscore || 0)),
        newHighscore: false,
        y: 0,
        vy: 0,
        pipes: [],
        rpmLevel: 0
    };

    function gapSize() {
        var g = cfg.PIPES.gapStart - s.score * cfg.PIPES.gapShrinkPerPoint;
        return g < cfg.PIPES.gapMin ? cfg.PIPES.gapMin : g;
    }

    function newGap(p) {
        var size = gapSize();
        var lo = PLAY.y + cfg.PIPES.margin;
        var hi = groundTop - cfg.PIPES.margin - size;
        p.gapTop = Math.round(rng.range(lo, hi));
        p.gapBottom = p.gapTop + size;
        p.passed = false;
    }

    function reset() {
        s.phase = 'ready';
        s.score = 0;
        s.newHighscore = false;
        s.overMs = 0;
        s.y = PLAY.y + Math.round((PLAY.h - cfg.BIRD.h) / 2);
        s.vy = 0;
        s.pipes = [];
        for (var i = 0; i < cfg.PIPES.count; i++) {
            var p = { x: PLAY.x + cfg.PIPES.firstAt + i * cfg.PIPES.spacing };
            newGap(p);
            s.pipes.push(p);
        }
    }
    reset();

    /* A blip sets the upward speed; its update (the stab grew) only ever
     * makes it faster, and only while the figure still rises. */
    function jump(b) {
        var v = -(cfg.PHYSICS.jumpMin + b.strength * (cfg.PHYSICS.jumpMax - cfg.PHYSICS.jumpMin));
        if (!b.update) s.vy = v;
        else if (s.vy < 0 && v < s.vy) s.vy = v;
    }

    function fall(dt) {
        s.vy += cfg.PHYSICS.gravity * dt;
        if (s.vy > cfg.PHYSICS.maxFall) s.vy = cfg.PHYSICS.maxFall;
        s.y += s.vy * dt;
        if (s.y < ceiling) {
            s.y = ceiling;
            if (s.vy < 0) s.vy = 0;
        }
    }

    function hitBox() {
        var i = cfg.BIRD.hitInset;
        return { x: cfg.BIRD.x + i, y: s.y + i, w: cfg.BIRD.w - 2 * i, h: cfg.BIRD.h - 2 * i };
    }

    function overlaps(a, b) {
        return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    }

    function gameOver() {
        s.phase = 'over';
        s.overMs = 0;
        if (s.score > s.highscore) {
            s.highscore = s.score;
            s.newHighscore = true;
        }
    }

    function play(dt) {
        fall(dt);
        var box = hitBox();
        if (s.y + cfg.BIRD.h - cfg.BIRD.hitInset >= groundTop) {
            s.y = groundTop - cfg.BIRD.h + cfg.BIRD.hitInset;
            gameOver();
            return;
        }
        var span = cfg.PIPES.count * cfg.PIPES.spacing;
        for (var i = 0; i < s.pipes.length; i++) {
            var p = s.pipes[i];
            p.x -= cfg.PIPES.speed * dt;
            if (p.x + cfg.PIPES.w < PLAY.x) {
                p.x += span;
                newGap(p);
            }
            var top = { x: p.x, y: PLAY.y, w: cfg.PIPES.w, h: p.gapTop - PLAY.y };
            var bottom = { x: p.x, y: p.gapBottom, w: cfg.PIPES.w, h: groundTop - p.gapBottom };
            if (overlaps(box, top) || overlaps(box, bottom)) {
                gameOver();
                return;
            }
            if (!p.passed && p.x + cfg.PIPES.w < cfg.BIRD.x) {
                p.passed = true;
                s.score++;
            }
        }
    }

    function moving(speed) {
        return !(typeof speed === 'number' && speed === 0);
    }

    function step(dtMs, signals, stepOpts) {
        var sig = signals || {};
        var dms = typeof dtMs === 'number' && dtMs > 0 ? dtMs : 0;
        var dt = Math.min(dms, cfg.PHYSICS.maxStepMs) / 1000;
        s.now += dms;
        if (typeof sig.rpm === 'number' && isFinite(sig.rpm) &&
            Math.abs(sig.rpm - s.rpmLevel) >= cfg.RULES.rpmStep) {
            s.rpmLevel = Math.max(0, Math.round(sig.rpm / 50) * 50);
        }
        /* the speed lock comes first: nothing else runs while the car rolls */
        if (moving(sig.speedKmh)) {
            if (s.phase !== 'paused') {
                s.resumeTo = s.phase === 'resume' ? s.resumeTo : s.phase;
                s.phase = 'paused';
            }
            blip.reset();
            return;
        }
        if (s.phase === 'paused') {
            s.phase = 'resume';
            blip.reset();
        }
        if (stepOpts && stepOpts.hold) {
            if (s.phase === 'playing') {
                s.resumeTo = 'playing';
                s.phase = 'resume';
            }
            blip.reset();
            return;
        }
        var b = blip.sample(s.now, sig.throttle);
        if (s.phase === 'ready') {
            if (b && !b.update) {
                s.phase = 'playing';
                jump(b);
            }
        } else if (s.phase === 'resume') {
            if (b && !b.update) {
                s.phase = s.resumeTo;
                if (s.phase === 'playing') jump(b);
                if (s.phase === 'over') s.overMs = 0;
            }
        } else if (s.phase === 'playing') {
            if (b) jump(b);
            play(dt);
        } else if (s.phase === 'over') {
            s.overMs += dms;
            if (s.y + cfg.BIRD.h - cfg.BIRD.hitInset < groundTop) {
                fall(dt);
                if (s.y + cfg.BIRD.h - cfg.BIRD.hitInset >= groundTop) {
                    s.y = groundTop - cfg.BIRD.h + cfg.BIRD.hitInset;
                    s.vy = 0;
                }
            } else {
                s.vy = 0;
            }
            if (b && !b.update && s.overMs >= cfg.RULES.overDelayMs) {
                reset();
                s.phase = 'playing';
                jump(b);
            }
        }
    }

    function tilt() {
        if (s.phase !== 'playing' && s.phase !== 'over') return 0;
        var t = s.vy < 0 ? cfg.BIRD.tiltUp * Math.min(1, -s.vy / cfg.PHYSICS.jumpMin)
            : cfg.BIRD.tiltDown * Math.min(1, s.vy / cfg.PHYSICS.maxFall);
        if (s.phase === 'over' && s.vy === 0) t = cfg.BIRD.tiltDown;
        return Math.round(t / cfg.BIRD.tiltStep) * cfg.BIRD.tiltStep;
    }

    function text(id, str, x, y, size, align, color) {
        return { id: id, kind: 'text', text: str, x: x, y: y, size: size, align: align, color: color };
    }

    function draw() {
        var cx = PLAY.x + PLAY.w / 2;
        var bg = { id: 'bg', kind: 'backdrop', x: 0, y: 0, w: config.CANVAS.w, h: config.CANVAS.h,
            play: { x: PLAY.x, y: PLAY.y, w: PLAY.w, h: PLAY.h }, rpm: s.rpmLevel,
            red: s.rpmLevel >= cfg.RULES.rpmRed, blank: false };
        if (s.phase === 'paused') {
            /* the canvas black, the word alone: nothing of the game */
            bg.blank = true;
            bg.rpm = 0;
            bg.red = false;
            return [bg, text('msg', 'PAUSIERT', cx, PLAY.y + Math.round((PLAY.h - 48) / 2), 48, 'center', C.white)];
        }
        var list = [bg];
        var showPipes = s.phase === 'playing' || s.phase === 'over' ||
            (s.phase === 'resume' && s.resumeTo !== 'ready');
        if (showPipes) {
            for (var i = 0; i < s.pipes.length; i++) {
                var p = s.pipes[i];
                var x0 = Math.round(p.x), x1 = x0 + cfg.PIPES.w;
                var vx0 = Math.max(x0, PLAY.x), vx1 = Math.min(x1, PLAY.x + PLAY.w);
                if (vx1 <= vx0) continue;
                list.push({ id: 'pipe' + i, kind: 'pipe', x: vx0, y: PLAY.y, w: vx1 - vx0, h: groundTop - PLAY.y,
                    gapTop: p.gapTop - PLAY.y, gapBottom: p.gapBottom - PLAY.y,
                    u0: (vx0 - x0) / cfg.PIPES.w, u1: (vx1 - x0) / cfg.PIPES.w });
            }
        }
        list.push({ id: 'ground', kind: 'rect', x: PLAY.x, y: groundTop, w: PLAY.w, h: cfg.GROUND.h,
            color: [0.03, 0.04, 0.07, 1] });
        list.push({ id: 'stripeL', kind: 'rect', x: PLAY.x, y: groundTop, w: PLAY.w, h: 4, color: C.mLight });
        list.push({ id: 'stripeD', kind: 'rect', x: PLAY.x, y: groundTop + 4, w: PLAY.w, h: 4, color: C.mDark });
        list.push({ id: 'stripeR', kind: 'rect', x: PLAY.x, y: groundTop + 8, w: PLAY.w, h: 4, color: C.mRed });
        var dead = s.phase === 'over' || (s.phase === 'resume' && s.resumeTo === 'over');
        list.push({ id: 'bird', kind: 'sprite', x: cfg.BIRD.x, y: Math.round(s.y), w: cfg.BIRD.w, h: cfg.BIRD.h,
            sprite: dead ? 'bird_dead' : 'bird_mid',
            anim: s.phase === 'playing' ? 'flap' : s.phase === 'ready' ? 'flapSlow' : null, rot: tilt() });
        if (s.phase !== 'ready') {
            list.push(text('score', String(s.score), cx, PLAY.y + 14, 48, 'center', C.white));
        }
        list.push(text('best', 'REKORD ' + s.highscore, PLAY.x + PLAY.w - 12, groundTop + 16, 16, 'right', C.grey));
        var mid = PLAY.y + Math.round(PLAY.h * 0.16);
        if (s.phase === 'ready') {
            list.push(text('title', 'REV BIRD', cx, mid, 48, 'center', C.mLight));
            list.push(text('msg', 'GASSTOSS ZUM START', cx, mid + 72, 24, 'center', C.white));
        } else if (s.phase === 'resume') {
            list.push(text('msg', 'GASSTOSS: WEITER', cx, mid + 72, 24, 'center', C.white));
        } else if (s.phase === 'over') {
            list.push(text('title', 'GAME OVER', cx, mid, 48, 'center', C.mRed));
            if (s.newHighscore) list.push(text('note', 'NEUER REKORD!', cx, mid + 64, 24, 'center', C.mLight));
            if (s.overMs >= cfg.RULES.overDelayMs) {
                list.push(text('msg', 'GASSTOSS: NEUSTART', cx, mid + 104, 24, 'center', C.white));
            }
        }
        return list;
    }

    return {
        step: step,
        draw: draw,
        status: function () {
            return { phase: s.phase, score: s.score, highscore: s.highscore, newHighscore: s.newHighscore };
        },
        /* for tests: the figure and the pipes as they are */
        debug: function () {
            return { y: s.y, vy: s.vy, groundTop: groundTop, pipes: s.pipes.map(function (p) {
                return { x: p.x, gapTop: p.gapTop, gapBottom: p.gapBottom, passed: p.passed };
            }), gap: gapSize(), rpmLevel: s.rpmLevel, now: s.now };
        },
        /* for tests: put a pipe somewhere */
        placePipe: function (i, x, gapTop, gapBottom) {
            s.pipes[i].x = x;
            s.pipes[i].gapTop = gapTop;
            s.pipes[i].gapBottom = gapBottom;
        }
    };
}

module.exports = { createGame: createGame };

/* generated by tools/build.js from core/game.js: edit that file, then npm run build */
