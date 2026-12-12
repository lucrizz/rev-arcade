// SPDX-License-Identifier: MIT
/**
 * Where the game's signals come from. Every source has one method:
 *
 *   source.read(nowMs) -> { rpm, throttle (0..1), speedKmh }
 *
 * and an optional stop(). Sources:
 *   sim     set by hand: the preview's keyboard and sliders, tests
 *           (signals/sim.js)
 *   script  a timeline of values, for tests (signals/script.js)
 *   car     the car's own signals; a stub until they are found on the car
 *           (signals/car.js, AM-AUTO.md)
 *
 * Node 8 and browsers.
 */
'use strict';

var sim = require('./sim.js');
var script = require('./script.js');
var car = require('./car.js');

function createSource(kind, opts) {
    if (kind === 'sim') return sim.createSimSource(opts);
    if (kind === 'script') return script.createScriptSource(opts);
    if (kind === 'car') return car.createCarSource(opts);
    throw new Error('unknown signal source ' + kind);
}

module.exports = { createSource: createSource };
