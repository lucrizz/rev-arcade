// SPDX-License-Identifier: MIT
/**
 * A signal source that plays a timeline: opts.points is a list of
 * { t, rpm, throttle, speedKmh } in ascending t (ms); between two points
 * each value is interpolated linearly, before the first and after the last
 * it holds. A value a point leaves out keeps the previous point's.
 * Node 8 and browsers.
 */
'use strict';

var KEYS = ['rpm', 'throttle', 'speedKmh'];

function createScriptSource(opts) {
    var pts = [];
    var last = { rpm: 850, throttle: 0, speedKmh: 0 };
    ((opts && opts.points) || []).forEach(function (p) {
        var full = { t: p.t };
        KEYS.forEach(function (k) { full[k] = p[k] === undefined ? last[k] : p[k]; last[k] = full[k]; });
        pts.push(full);
    });
    return {
        read: function (now) {
            if (!pts.length) return { rpm: 850, throttle: 0, speedKmh: 0 };
            if (now <= pts[0].t) return { rpm: pts[0].rpm, throttle: pts[0].throttle, speedKmh: pts[0].speedKmh };
            for (var i = 1; i < pts.length; i++) {
                if (now <= pts[i].t) {
                    var a = pts[i - 1], b = pts[i];
                    var k = b.t === a.t ? 1 : (now - a.t) / (b.t - a.t);
                    var out = {};
                    KEYS.forEach(function (key) { out[key] = a[key] + (b[key] - a[key]) * k; });
                    return out;
                }
            }
            var z = pts[pts.length - 1];
            return { rpm: z.rpm, throttle: z.throttle, speedKmh: z.speedKmh };
        }
    };
}

module.exports = { createScriptSource: createScriptSource };
