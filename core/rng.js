// SPDX-License-Identifier: MIT
/**
 * A seeded random source (mulberry32): the same seed gives the same
 * numbers on every engine. Node 8 and browsers.
 */
'use strict';

function createRng(seed) {
    var s = (seed >>> 0) || 1;
    return {
        /* a float in [0, 1) */
        next: function () {
            s = (s + 0x6D2B79F5) >>> 0;
            var t = s;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        },
        /* a float in [lo, hi) */
        range: function (lo, hi) {
            return lo + (hi - lo) * this.next();
        }
    };
}

module.exports = { createRng: createRng };
