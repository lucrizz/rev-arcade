#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * npm run preview: a local server (127.0.0.1 only, no dependencies) for the
 * Mac preview. /bundle.js is the modules the page needs, wrapped with a
 * small require, built at every request so an edit shows on reload.
 *
 *   node preview/server.js [--port 8740] [--open]
 */
'use strict';

var http = require('http');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var MODULES = [
    'core/config.js', 'core/rng.js', 'core/blip.js', 'core/sprites.js', 'core/game.js',
    'signals/sim.js', 'signals/script.js', 'signals/car.js', 'signals/index.js',
    'backends/cluster/shaders.js', 'backends/cluster/planner.js', 'backends/browser/canvas.js',
    'preview/app.js'
];

/* The modules as one script: each a function under its path; require
 * resolves './x.js' and '../y/x.js' against the requiring module. */
function bundle() {
    var parts = MODULES.map(function (rel) {
        var src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        return JSON.stringify(rel) + ': function (require, module, exports) {\n' + src + '\n}';
    });
    return '(function () {\n' +
        'var defs = {\n' + parts.join(',\n') + '\n};\n' +
        'var cache = {};\n' +
        'function resolve(from, rel) {\n' +
        '    var out = from.split("/").slice(0, -1);\n' +
        '    rel.split("/").forEach(function (p) { if (p === "..") out.pop(); else if (p !== ".") out.push(p); });\n' +
        '    return out.join("/");\n' +
        '}\n' +
        'function load(id) {\n' +
        '    if (cache[id]) return cache[id].exports;\n' +
        '    if (!defs[id]) throw new Error("no module " + id);\n' +
        '    var m = cache[id] = { exports: {} };\n' +
        '    defs[id](function (rel) { return load(resolve(id, rel)); }, m, m.exports);\n' +
        '    return m.exports;\n' +
        '}\n' +
        'load("preview/app.js");\n' +
        '}());\n';
}

var TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png',
    '.js': 'text/javascript; charset=utf-8' };

function handler(req, res) {
    var url = req.url.split('?')[0];
    if (url === '/bundle.js') {
        var body;
        try {
            body = bundle();
        } catch (e) {
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            res.end(String(e));
            return;
        }
        res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Cache-Control': 'no-store' });
        res.end(body);
        return;
    }
    var rel = url === '/' ? 'preview/index.html' : url.slice(1);
    var file = path.normalize(path.join(ROOT, rel));
    var allowed = [path.join(ROOT, 'preview') + path.sep, path.join(ROOT, 'assets') + path.sep];
    if (!allowed.some(function (a) { return file.indexOf(a) === 0; }) || !fs.existsSync(file)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('not found');
        return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
}

function main(argv) {
    var port = 8740;
    var i = argv.indexOf('--port');
    if (i >= 0) port = parseInt(argv[i + 1], 10);
    var server = http.createServer(handler);
    server.listen(port, '127.0.0.1', function () {
        var url = 'http://127.0.0.1:' + server.address().port + '/';
        console.log('Rev Arcade Vorschau: ' + url + '  (Strg+C beendet)');
        if (argv.indexOf('--open') >= 0 && process.platform === 'darwin') {
            require('child_process').spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
        }
    });
    return server;
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { bundle: bundle, handler: handler, main: main, MODULES: MODULES };
