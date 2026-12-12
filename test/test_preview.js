// SPDX-License-Identifier: MIT
'use strict';

var assert = require('assert');
var vm = require('vm');
var http = require('http');
var server = require('../preview/server.js');

function get(port, p) {
    return new Promise(function (res, rej) {
        http.get({ host: '127.0.0.1', port: port, path: p }, function (r) {
            var chunks = [];
            r.on('data', function (c) { chunks.push(c); });
            r.on('end', function () { res({ status: r.statusCode, body: Buffer.concat(chunks).toString('utf8') }); });
        }).on('error', rej);
    });
}

module.exports = [
    { name: 'das Bundle der Vorschau übersetzt sich', fn: function () {
        var src = server.bundle();
        new vm.Script(src, { filename: 'bundle.js' });
        server.MODULES.forEach(function (m) { assert.ok(src.indexOf(JSON.stringify(m)) >= 0, m); });
    } },
    { name: 'der Server liefert Seite und Bundle, nur auf 127.0.0.1, nichts außerhalb', fn: function () {
        var s = http.createServer(server.handler);
        return new Promise(function (r) { s.listen(0, '127.0.0.1', r); }).then(function () {
            var port = s.address().port;
            return get(port, '/').then(function (r) {
                assert.strictEqual(r.status, 200);
                assert.ok(r.body.indexOf('bundle.js') >= 0);
                return get(port, '/bundle.js');
            }).then(function (r) {
                assert.strictEqual(r.status, 200);
                return get(port, '/../package.json');
            }).then(function (r) {
                assert.strictEqual(r.status, 404);
                return get(port, '/core/game.js');
            }).then(function (r) {
                assert.strictEqual(r.status, 404);
            });
        }).then(function () {
            return new Promise(function (r) { s.close(r); });
        });
    } }
];
