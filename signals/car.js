// SPDX-License-Identifier: MIT
/**
 * The car's own signals. A stub: neither repository names where an OAP app
 * reads engine speed, accelerator pedal position or vehicle speed
 * (docs/SCHRITT1.md, question 5). Until they are found on the car
 * (AM-AUTO.md), read() reports no valid speed, so the game stays paused
 * (core/game.js: an invalid speed counts as rolling).
 *
 * TODO(am Auto): find the SOME/IP interface and attributes (or another
 * source) for rpm, pedal and speed, as AM-AUTO.md describes; then subscribe
 * here the way the Store reads the cluster's clock
 * (mgu-store apps/robertn_store/src/store.js, _setupClusterClock:
 * someipBuilders.buildTypedProxy(iface, instance), init(),
 * waitUntilAvailable(), <attribute>.subscribe(fn)), and map each value to
 * rpm, throttle 0..1 and speedKmh. A value older than staleMs counts as
 * missing, which pauses the game.
 *
 * Node 8.
 */
'use strict';

function createCarSource(opts) {
    var o = opts || {};
    var staleMs = o.staleMs || 500;
    var last = { rpm: NaN, throttle: 0, speedKmh: NaN, at: -Infinity };
    return {
        /* what a subscription would call: partial values, at nowMs */
        feed: function (values, now) {
            Object.keys(values).forEach(function (k) { last[k] = values[k]; });
            last.at = now;
        },
        read: function (now) {
            if (now - last.at > staleMs) return { rpm: NaN, throttle: 0, speedKmh: NaN };
            return { rpm: last.rpm, throttle: last.throttle, speedKmh: last.speedKmh };
        },
        valid: function (now) {
            return now - last.at <= staleMs && typeof last.speedKmh === 'number' && isFinite(last.speedKmh);
        },
        stop: function () {}
    };
}

module.exports = { createCarSource: createCarSource };
