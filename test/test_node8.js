// SPDX-License-Identifier: MIT
/**
 * What runs on the head unit (Node 8.16) must not use syntax or library
 * calls newer than Node 8. This Mac has no Node 8, so the code is checked
 * for the constructs Node 8 lacks; comments and strings are left out first.
 */
'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var DIRS = ['core', 'backends/cluster', 'signals', 'apps/lucrizz_revarcade/src'];

var FORBIDDEN = [
    [/\?\./, 'optional chaining ?.'],
    [/\?\?/, 'nullish coalescing ??'],
    [/catch\s*\{/, 'catch without binding'],
    [/\d_\d/, 'numeric separators'],
    [/\.flat\(|\.flatMap\(/, 'Array flat/flatMap (Node 11)'],
    [/Object\.fromEntries/, 'Object.fromEntries (Node 12)'],
    [/\.matchAll\(/, 'String matchAll (Node 12)'],
    [/globalThis/, 'globalThis (Node 12)'],
    [/\.trimStart\(|\.trimEnd\(/, 'trimStart/trimEnd (Node 10)'],
    [/\basync\s+function|\basync\s*\(|\bawait\s/, 'async/await (Node 8 has it, but not in hot paths: not used here)'],
    [/\bimport\s*\(|^\s*import\s|^\s*export\s/m, 'ES modules'],
    [/\bBigInt\b|\d+n\b/, 'BigInt (Node 10.4)'],
    [/fs\.promises|require\('fs\/promises'\)/, 'fs.promises (Node 10)'],
    [/recursive:\s*true/, 'mkdir recursive (Node 10.12)'],
    [/\bAbortController\b|\bstructuredClone\b|\bqueueMicrotask\b/, 'newer globals']
];

/* the code without comments and string contents */
function code(src) {
    var out = '', i = 0, n = src.length;
    while (i < n) {
        var c = src[i], d = src[i + 1];
        if (c === '/' && d === '*') {
            var e = src.indexOf('*/', i + 2);
            i = e < 0 ? n : e + 2;
            out += ' ';
        } else if (c === '/' && d === '/') {
            var nl = src.indexOf('\n', i);
            i = nl < 0 ? n : nl;
        } else if (c === '\'' || c === '"' || c === '`') {
            var j = i + 1;
            while (j < n && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
            out += c + c;
            i = j + 1;
        } else {
            out += c;
            i++;
        }
    }
    return out;
}

function files() {
    var out = [];
    DIRS.forEach(function (d) {
        fs.readdirSync(path.join(ROOT, d)).forEach(function (f) {
            if (/\.js$/.test(f)) out.push(path.join(d, f));
        });
    });
    return out;
}

module.exports = [
    { name: 'kein Sprachmittel jünger als Node 8 in core, backends/cluster, signals, App', fn: function () {
        var found = [];
        files().forEach(function (f) {
            var c = code(fs.readFileSync(path.join(ROOT, f), 'utf8'));
            FORBIDDEN.forEach(function (rule) {
                if (rule[1] && rule[0].test(c)) found.push(f + ': ' + rule[1]);
            });
            /* object spread / rest in literals: {...x} (Node 8.3+ has it behind
             * no flag, but 8.0-8.2 lack it: avoided) */
            if (/\{\s*\.\.\./.test(c)) found.push(f + ': object spread');
            /* class fields: an assignment directly in a class body */
            var re = /class\s+\w+(\s+extends\s+[\w.]+)?\s*\{/g, m;
            while ((m = re.exec(c)) !== null) {
                var depth = 1, k = re.lastIndex, line = '';
                for (; k < c.length && depth > 0; k++) {
                    var ch = c[k];
                    if (ch === '{') depth++;
                    else if (ch === '}') depth--;
                    if (depth === 1 && ch === '\n') {
                        if (/^\s*(static\s+)?#?[A-Za-z_$][\w$]*\s*=[^=>]/.test(line)) found.push(f + ': class field ' + line.trim());
                        line = '';
                    } else if (depth === 1) line += ch;
                }
            }
        });
        assert.deepStrictEqual(found, []);
    } },
    { name: 'die Laufzeit-Module verlangen nur net, events, fs, path, das oap-sdk und einander', fn: function () {
        var allowed = ['net', 'events', 'fs', 'path', 'oap-sdk/src/core/OnlineApp.js', 'oap-sdk/src/logging/logging'];
        files().forEach(function (f) {
            var src = fs.readFileSync(path.join(ROOT, f), 'utf8');
            var re = /require\('([^']+)'\)/g, m;
            while ((m = re.exec(src)) !== null) {
                var n = m[1];
                assert.ok(n.charAt(0) === '.' || allowed.indexOf(n) >= 0, f + ' verlangt ' + n);
            }
        });
    } },
    { name: 'core/ hat keine Ein- und Ausgabe', fn: function () {
        fs.readdirSync(path.join(ROOT, 'core')).forEach(function (f) {
            var c = code(fs.readFileSync(path.join(ROOT, 'core', f), 'utf8'));
            var src = fs.readFileSync(path.join(ROOT, 'core', f), 'utf8');
            var re = /require\('([^']+)'\)/g, m;
            while ((m = re.exec(src)) !== null) assert.ok(/^\.\/[\w]+\.js$/.test(m[1]), f + ' verlangt ' + m[1]);
            assert.ok(!/\bDate\.now\(|Math\.random\(|setTimeout|setInterval|console\.|process\./.test(c), f + ': Uhr, Zufall oder Ein-/Ausgabe');
        });
    } }
];
