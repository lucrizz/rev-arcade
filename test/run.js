#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * npm test: runs every test/test_*.js (no dependencies). A test file
 * exports [{ name, fn }]; fn may return a promise. `skip(why)` inside a
 * test marks it skipped. Exit code 1 when any test fails.
 */
'use strict';

var fs = require('fs');
var path = require('path');

function SkipError(why) {
    this.message = why;
}

global.skip = function (why) {
    throw new SkipError(why);
};

var files = fs.readdirSync(__dirname).filter(function (f) { return /^test_.*\.js$/.test(f); }).sort();
var only = process.argv[2];
var passed = 0, failed = 0, skipped = 0;

function runOne(file, t) {
    var started = Date.now();
    return Promise.resolve().then(function () { return t.fn(); }).then(function () {
        passed++;
        console.log('  ok    ' + t.name + ' (' + (Date.now() - started) + ' ms)');
    }, function (e) {
        if (e instanceof SkipError) {
            skipped++;
            console.log('  skip  ' + t.name + ': ' + e.message);
            return;
        }
        failed++;
        console.log('  FAIL  ' + t.name + '\n        ' + String((e && e.stack) || e).split('\n').slice(0, 6).join('\n        '));
    });
}

files.filter(function (f) { return !only || f.indexOf(only) >= 0; }).reduce(function (p, f) {
    return p.then(function () {
        console.log(f);
        var tests = require(path.join(__dirname, f));
        return tests.reduce(function (q, t) { return q.then(function () { return runOne(f, t); }); }, Promise.resolve());
    });
}, Promise.resolve()).then(function () {
    console.log('\n' + passed + ' bestanden, ' + failed + ' fehlgeschlagen, ' + skipped + ' übersprungen');
    process.exitCode = failed ? 1 : 0;
});
