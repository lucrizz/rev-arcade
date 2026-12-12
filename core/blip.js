// SPDX-License-Identifier: MIT
/**
 * Throttle-blip detection: a blip is the throttle (0..1) rising by at
 * least BLIP.minRise within BLIP.windowMs. Its strength (0..1) grows with
 * the rise up to BLIP.fullRise and is capped there. After a blip the
 * detector waits until the throttle stops rising (the rise in the window
 * falls below minRise * rearmFraction), so holding the pedal down is one
 * blip, not many. Node 8 and browsers.
 */
'use strict';

var config = require('./config.js');

function createBlipDetector(opts) {
    var o = opts || config.BLIP;
    var samples = [];   // [t, throttle], oldest first, covering the window
    var armed = true;

    function clamp01(v) {
        return v < 0 ? 0 : v > 1 ? 1 : v;
    }

    return {
        /* Feeds one sample (t in ms, ascending). Returns null, or
         * { rise, strength } when this sample completes a blip. */
        sample: function (t, throttle) {
            var v = typeof throttle === 'number' && isFinite(throttle) ? clamp01(throttle) : 0;
            samples.push([t, v]);
            while (samples.length > 1 && samples[0][0] < t - o.windowMs) samples.shift();
            var lowest = v;
            for (var i = 0; i < samples.length; i++) if (samples[i][1] < lowest) lowest = samples[i][1];
            var rise = v - lowest;
            if (!armed) {
                if (rise < o.minRise * o.rearmFraction) armed = true;
                return null;
            }
            if (rise >= o.minRise) {
                armed = false;
                var strength = (rise - o.minRise) / (o.fullRise - o.minRise);
                return { rise: rise, strength: strength > 1 ? 1 : strength };
            }
            return null;
        },
        /* forgets every sample: a blip must start afresh */
        reset: function () {
            samples = [];
            armed = true;
        }
    };
}

module.exports = { createBlipDetector: createBlipDetector };
