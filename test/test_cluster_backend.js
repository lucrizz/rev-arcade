// SPDX-License-Identifier: MIT
/**
 * The cluster backend against a fake cluster-render (test/fake_service.js)
 * on a real Unix socket: only valid messages go out, nothing while idle.
 */
'use strict';

var assert = require('assert');
var os = require('os');
var path = require('path');
var fs = require('fs');
var fake = require('./fake_service.js');
var backendLib = require('../backends/cluster/cluster_backend.js');
var gameLib = require('../core/game.js');
var sim = require('../signals/sim.js');

function wait(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
}

function until(cond, ms) {
    var end = Date.now() + (ms || 2000);
    return new Promise(function (res, rej) {
        (function poll() {
            if (cond()) return res();
            if (Date.now() > end) return rej(new Error('timed out'));
            setTimeout(poll, 5);
        }());
    });
}

function sockPath(name) {
    var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'revarcade-'));
    return path.join(dir, name + '.sock');
}

/* A game driven by the sim source and the backend, as the app drives them,
 * at 30 Hz. */
function harness(svc, opts) {
    var be = backendLib.createClusterBackend(Object.assign({ app: 'lucrizz_revarcade_test', socketPath: svc.path }, opts));
    var g = gameLib.createGame({ seed: 4 });
    var s = sim.createSimSource();
    var t0 = Date.now(), last = t0;
    var timer = null;
    return {
        be: be, g: g, s: s,
        start: function () {
            be.start();
            timer = setInterval(function () {
                var now = Date.now();
                g.step(now - last, s.read(now - t0), { hold: be.held() });
                last = now;
                be.draw(g.draw());
            }, 33);
        },
        now: function () { return Date.now() - t0; },
        stop: function () {
            clearInterval(timer);
            be.stop();
        }
    };
}

function bytesSince(svc, t) {
    return svc.svc.messages.filter(function (m) { return m.t >= t; }).reduce(function (n, m) { return n + m.bytes; }, 0);
}

function withService(opts, fn) {
    var p = sockPath('render');
    var svc = fake.createFakeService(p, opts);
    var box = { svc: svc, path: p };
    return svc.listen().then(function () { return fn(box); }).then(function (v) {
        return svc.close().then(function () { return v; });
    }, function (e) {
        return svc.close().then(function () { throw e; });
    });
}

module.exports = [
    { name: 'nur gültige Nachrichten nach PROTOCOL.md, ein Spiel lang', fn: function () {
        return withService({}, function (box) {
            var h = harness(box);
            h.start();
            return until(function () { return h.be.state().ready && box.svc.state() && box.svc.state().layers > 0; })
                .then(function () {
                    assert.strictEqual(h.be.state().target, 'widget');
                    box.svc.layerEvent(h.be.bgRef(), 'shown');
                    return until(function () { return !h.be.held(); });
                })
                .then(function () {
                    /* play: blips every 400 ms for 3 s */
                    var n = 0;
                    var iv = setInterval(function () { h.s.blip(h.now(), 0.6 + (n++ % 3) / 10); }, 400);
                    return wait(3000).then(function () { clearInterval(iv); });
                })
                .then(function () {
                    var js = box.svc.messages.filter(function (m) { return m.json; }).map(function (m) { return m.json.op; });
                    ['hello', 'asset', 'layer', 'bind', 'uniform', 'set', 'animate'].forEach(function (op) {
                        assert.ok(js.indexOf(op) >= 0, op + ' gesendet');
                    });
                    assert.ok(box.svc.messages.some(function (m) { return m.type === 'F'; }), 'Atlas gesendet');
                    h.stop();
                    return wait(100);
                })
                .then(function () {
                    assert.deepStrictEqual(box.svc.errors, []);
                    assert.strictEqual(box.svc.state().layers, 0, 'stop nimmt alle Layer weg');
                    assert.strictEqual(box.svc.state().assets, 0, 'und den Atlas');
                });
        });
    } },
    { name: 'im Leerlauf geht nichts über den Socket', fn: function () {
        return withService({}, function (box) {
            var h = harness(box);
            h.start();
            return until(function () { return h.be.state().ready && box.svc.state() && box.svc.state().layers > 0; })
                .then(function () { return wait(300); })
                .then(function () {
                    /* Startbildschirm, Widget nicht angezeigt */
                    var t = Date.now();
                    return wait(1500).then(function () { assert.strictEqual(bytesSince(box, t), 0, 'Start, versteckt'); });
                })
                .then(function () {
                    box.svc.layerEvent(h.be.bgRef(), 'shown');
                    return wait(300);
                })
                .then(function () {
                    var t = Date.now();
                    return wait(1500).then(function () { assert.strictEqual(bytesSince(box, t), 0, 'Start, angezeigt'); });
                })
                .then(function () {
                    h.s.set({ speedKmh: 10 });
                    return wait(300);
                })
                .then(function () {
                    var t = Date.now();
                    return wait(1500).then(function () { assert.strictEqual(bytesSince(box, t), 0, 'pausiert'); });
                })
                .then(function () {
                    h.stop();
                    assert.deepStrictEqual(box.svc.errors, []);
                });
        });
    } },
    { name: 'held() bis das Widget angezeigt ist; das Spiel steht solange', fn: function () {
        return withService({}, function (box) {
            var h = harness(box);
            h.start();
            return until(function () { return h.be.state().ready && box.svc.state() && box.svc.state().layers > 0; })
                .then(function () {
                    assert.ok(h.be.held());
                    h.s.blip(h.now(), 0.8);
                    return wait(400);
                })
                .then(function () {
                    assert.strictEqual(h.g.status().phase, 'ready', 'ein Gasstoß bei verstecktem Widget startet nichts');
                    box.svc.layerEvent(h.be.bgRef(), 'shown');
                    return until(function () { return !h.be.held(); });
                })
                .then(function () {
                    box.svc.layerEvent(h.be.bgRef(), 'suspended');
                    return until(function () { return h.be.held(); });
                })
                .then(function () { h.stop(); });
        });
    } },
    { name: '"Spiel aktiv" aus: alles wird gedroppt; an: neu gemacht', fn: function () {
        return withService({}, function (box) {
            var h = harness(box);
            h.start();
            return until(function () { return box.svc.state() && box.svc.state().layers > 0; })
                .then(function () {
                    h.be.setActive(false);
                    return wait(200);
                })
                .then(function () {
                    assert.strictEqual(box.svc.state().layers, 0);
                    assert.strictEqual(box.svc.state().assets, 0);
                    var t = Date.now();
                    return wait(1000).then(function () { assert.strictEqual(bytesSince(box, t), 0, 'aus: still'); });
                })
                .then(function () {
                    h.be.setActive(true);
                    return until(function () { return box.svc.state().layers > 0; });
                })
                .then(function () {
                    h.stop();
                    assert.deepStrictEqual(box.svc.errors, []);
                });
        });
    } },
    { name: 'mit dem Tool nennt das hello "revarcade": dorthin wird gezeichnet', fn: function () {
        return withService({ targets: fake.HELLO_TARGETS + ',revarcade:2240x896' }, function (box) {
            var h = harness(box);
            h.start();
            return until(function () { return box.svc.state() && box.svc.state().layers > 0; })
                .then(function () {
                    var made = box.svc.messages.filter(function (m) { return m.json && (m.json.op === 'layer' || m.json.op === 'asset'); });
                    assert.ok(made.every(function (m) { return m.json.target === 'revarcade'; }));
                    h.stop();
                    assert.deepStrictEqual(box.svc.errors, []);
                });
        });
    } },
    { name: 'pickTarget', fn: function () {
        assert.strictEqual(backendLib.pickTarget('map:874x749,widget:2240x896'), 'widget');
        assert.strictEqual(backendLib.pickTarget('widget:2240x896,revarcade:2240x896'), 'revarcade');
        assert.strictEqual(backendLib.pickTarget(''), 'widget');
    } },
    { name: 'nichts im Backend stoppt oder startet cluster-render', fn: function () {
        var root = path.join(__dirname, '..');
        var files = ['backends/cluster/cluster_backend.js', 'backends/cluster/planner.js',
            'apps/lucrizz_revarcade/src/lucrizz_revarcade.js'];
        files.forEach(function (f) {
            var s = fs.readFileSync(path.join(root, f), 'utf8');
            assert.ok(!/systemctl|child_process|\.service|kill\(/.test(s), f);
        });
    } }
];
