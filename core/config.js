// SPDX-License-Identifier: MIT
/**
 * Rev Arcade: every number the game, the layout and the throttle-blip
 * detection use. Node 8 and browsers; no requires.
 *
 * Coordinates are the cluster's widget canvas (2240x896, top-left origin,
 * idrive-apps native/cluster-render/README.md "iDrive 8").
 */
'use strict';

var CANVAS = { w: 2240, h: 896 };

/* What the cluster shows of the widget canvas (cluster-render README.md
 * "iDrive 8", "The widget's canvas"). Which layout number the M layout is
 * is not documented (OFFEN.md). */
var VISIBLE = {
    normal: { x: 400, y: 143, w: 1320, h: 622 },
    m: { x: 690, y: 185, w: 840, h: 515 },
    /* the black notch at the top middle reaches down to about this y; its
     * width is not documented */
    notchBottom: 167,
    safeLayout4: { x: 805, y: 125, w: 630, h: 570 },
    safeLayout5: { x: 814, y: 170, w: 612, h: 527 }
};

/* Everything the game needs to be seen: inside the M layout and inside
 * both measured safe rects, below the notch. */
var PLAY = { x: 814, y: 185, w: 612, h: 510 };

var BLIP = {
    windowMs: 150,       // the rise is measured over this window
    minRise: 0.25,       // throttle must rise at least this much within the window
    fullRise: 0.65,      // a rise of this much or more is a jump of full strength
    rearmFraction: 0.5   // re-armed once the rise in the window falls below minRise * this
};

var PHYSICS = {
    gravity: 1900,       // px/s², downwards
    maxFall: 900,        // px/s
    jumpMin: 430,        // px/s upwards for a blip of minRise
    jumpMax: 700,        // px/s upwards, the cap, for a blip of fullRise or more
    maxStepMs: 50        // a longer step is cut to this (a stalled loop never tunnels)
};

var BIRD = {
    x: PLAY.x + 150,     // left edge, fixed
    w: 51, h: 36,        // drawn size (17x12 sprite at 3x)
    hitInset: 6,         // the hit box is this much smaller on every side
    tiltUp: -25, tiltDown: 70, tiltStep: 5   // degrees; quantised to tiltStep
};

var PIPES = {
    count: 3,            // pool size; ids pipe0..pipe2
    w: 78,
    spacing: 300,        // px between pipe pairs
    firstAt: 420,        // px from the play area's left edge to the first pipe
    speed: 210,          // px/s
    gapStart: 230,       // px
    gapMin: 140,
    gapShrinkPerPoint: 4,
    margin: 50           // a gap keeps this far from the top and the ground
};

var GROUND = { h: 34 };

var RULES = {
    overDelayMs: 700,    // a blip restarts only this long after game over
    rpmStep: 150,        // the backdrop follows rpm only once it moved this far (no traffic from idle jitter)
    rpmRed: 6500         // from here the backdrop turns red
};

var COLORS = {
    black: [0, 0, 0, 1],
    mLight: [0.11, 0.53, 0.86, 1],   // M light blue
    mDark: [0.08, 0.16, 0.45, 1],    // M dark blue
    mRed: [0.89, 0.13, 0.1, 1],      // M red
    white: [1, 1, 1, 1],
    grey: [0.6, 0.64, 0.7, 1]
};

module.exports = { CANVAS: CANVAS, VISIBLE: VISIBLE, PLAY: PLAY, BLIP: BLIP, PHYSICS: PHYSICS, BIRD: BIRD,
    PIPES: PIPES, GROUND: GROUND, RULES: RULES, COLORS: COLORS };
