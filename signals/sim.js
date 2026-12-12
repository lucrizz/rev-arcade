// SPDX-License-Identifier: MIT
/**
 * A signal source set by hand: rpm and speed as set, the throttle at its
 * resting value, and a blip() that plays a pedal stab on top of it: up to
 * `to` in riseMs, held for holdMs, back down in fallMs. Node 8 and browsers.
 */
'use strict';

function createSimSource(opts) {
    var o = opts || {};
    var v = { rpm: o.rpm === undefined ? 850 : o.rpm, throttle: o.throttle || 0,
        speedKmh: o.speedKmh === undefined ? 0 : o.speedKmh };
    var stab = null;   // { start, to, riseMs, holdMs, fallMs }

    function stabValue(now) {
        if (!stab) return 0;
        var t = now - stab.start;
        if (t < 0) return 0;
        if (t < stab.riseMs) return stab.to * t / stab.riseMs;
        t -= stab.riseMs;
        if (t < stab.holdMs) return stab.to;
        t -= stab.holdMs;
        if (t < stab.fallMs) return stab.to * (1 - t / stab.fallMs);
        stab = null;
        return 0;
    }

    return {
        set: function (values) {
            Object.keys(values).forEach(function (k) { v[k] = values[k]; });
        },
        /* a pedal stab starting at now: to (0..1, default 0.8) */
        blip: function (now, to, timing) {
            var t = timing || {};
            stab = { start: now, to: to === undefined ? 0.8 : to, riseMs: t.riseMs || 60,
                holdMs: t.holdMs === undefined ? 120 : t.holdMs, fallMs: t.fallMs || 200 };
        },
        read: function (now) {
            var th = Math.max(v.throttle, stabValue(now));
            /* the engine answers a stab: a little more rpm while the pedal is down */
            return { rpm: v.rpm + th * 3000, throttle: th, speedKmh: v.speedKmh };
        }
    };
}

module.exports = { createSimSource: createSimSource };
