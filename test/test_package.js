// SPDX-License-Identifier: MIT
/**
 * The store package and the repo tree: mgu-repo.json, the app folder, the
 * optional tool and its drop-in, by the rules of mgu-store
 * docs/PUBLISHING.md and cluster-render's README.md "iDrive 8".
 */
'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var png = require('../tools/png.js');
var build = require('../tools/build.js');
var makePngs = require('../tools/make_pngs.js');
var sprites = require('../core/sprites.js');

var ROOT = path.join(__dirname, '..');
var APP = path.join(ROOT, 'apps', 'lucrizz_revarcade');
var TOOL = path.join(ROOT, 'tools', 'revarcade-widget');
var OAP_LINK = path.join(process.env.HOME || '', 'Documents', 'mgu-store', 'tools', 'oap_link.js');

function json(p) {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function walk(dir) {
    var out = [];
    fs.readdirSync(dir).forEach(function (f) {
        var p = path.join(dir, f);
        if (fs.statSync(p).isDirectory()) out = out.concat(walk(p));
        else out.push(p);
    });
    return out;
}

function dropIn() {
    var conf = {};
    fs.readFileSync(path.join(TOOL, 'cluster-render.d', 'revarcade.conf'), 'utf8').split('\n').forEach(function (line) {
        var l = line.trim();
        if (!l || l.charAt(0) === '#') return;
        var m = /^([a-z0-9_]+)\s*(\+?=)\s*(.*)$/.exec(l);
        assert.ok(m, 'Zeile ' + l);
        conf[m[1]] = { op: m[2], v: m[3] };
    });
    return conf;
}

module.exports = [
    { name: 'mgu-repo.json: Schema 1, App als Source-Package, Tool, nur ID8, requires cluster-render', fn: function () {
        var r = json(path.join(ROOT, 'mgu-repo.json'));
        assert.strictEqual(r.schema, 1);
        var app = r.components.filter(function (c) { return c.id === 'lucrizz_revarcade'; })[0];
        var tool = r.components.filter(function (c) { return c.id === 'revarcade-widget'; })[0];
        assert.ok(app && tool);
        assert.strictEqual(app.kind, 'app');
        assert.strictEqual(app.build, 'unit');
        assert.strictEqual(app.path, 'apps/lucrizz_revarcade');
        assert.deepStrictEqual(app.mguHmi, ['ID8']);
        assert.ok(app.requires['cluster-render']);
        assert.strictEqual(tool.kind, 'tool');
        assert.strictEqual(tool.optional, true);
        assert.deepStrictEqual(tool.mguHmi, ['ID8']);
        r.components.forEach(function (c) { assert.ok(fs.existsSync(path.join(ROOT, c.path)), c.path); });
    } },
    { name: 'App-Ordner: eigene ID mit Präfix, Version überall gleich, kein SDK im Paket', fn: function () {
        var m = json(path.join(APP, 'mgu-app.json'));
        var pkg = json(path.join(APP, 'package', 'package.json'));
        var desc = json(path.join(APP, 'package', 'rhmiData', 'application.json'));
        assert.strictEqual(m.id, 'lucrizz_revarcade');
        assert.strictEqual(pkg.name, m.id);
        assert.strictEqual(pkg.version, m.version);
        assert.strictEqual(desc.application.version, m.version);
        assert.strictEqual(m.version, json(path.join(ROOT, 'package.json')).version);
        assert.deepStrictEqual(pkg.mguHmi, ['ID8']);
        assert.ok(m.modules[0] === 'src/lucrizz_revarcade.js', 'der Einstieg zuerst');
        walk(APP).forEach(function (f) {
            var rel = path.relative(APP, f);
            assert.ok(!/oap-sdk|node_modules/.test(rel), 'kein SDK: ' + rel);
            assert.ok(rel !== path.join('package', 'javascript', 'app.js'), 'kein gebautes app.js');
        });
        walk(APP).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) {
            assert.ok(!/OAP SDK|Copyright.*BMW/i.test(fs.readFileSync(f, 'utf8')), 'kein BMW-Code: ' + f);
        });
    } },
    { name: 'App-Ordner ist aktuell (npm run build --check)', fn: function () {
        var files = build.outputs();
        var stale = Object.keys(files).filter(function (rel) {
            var p = path.join(APP, rel);
            return !fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== files[rel];
        });
        assert.deepStrictEqual(stale, []);
    } },
    { name: 'Module flach: nur ./name.js, SDK-Namen aus mgu-app.json und Builtins', fn: function () {
        var m = json(path.join(APP, 'mgu-app.json'));
        var names = m.modules.map(function (f) { return './' + path.basename(f); });
        var builtins = require('module').builtinModules;
        m.modules.forEach(function (f) {
            var src = fs.readFileSync(path.join(APP, f), 'utf8');
            new vm.Script(require('module').wrap(src), { filename: f });   // compiles, as node --check
            var re = /require\('([^']+)'\)/g, x;
            while ((x = re.exec(src)) !== null) {
                assert.ok(names.indexOf(x[1]) >= 0 || m.sdk.indexOf(x[1]) >= 0 || builtins.indexOf(x[1]) >= 0, f + ': ' + x[1]);
            }
        });
    } },
    { name: 'mgu-store oap_link.readManifest nimmt das App-Ordner an (nur lesend)', fn: function () {
        if (!fs.existsSync(OAP_LINK)) skip('~/Documents/mgu-store fehlt');
        var link = require(OAP_LINK);
        var m = link.readManifest(APP);
        assert.strictEqual(m.id, 'lucrizz_revarcade');
    } },
    { name: 'ID8-Seite: ein Zustand ohne ParentState, Namen, die die App sucht', fn: function () {
        var ui = json(path.join(APP, 'package', 'rhmiData', 'uiDescriptions', 'ID8', 'uiDescription.json'));
        var xml = fs.readFileSync(path.join(APP, 'package', 'rhmiData', 'uiDescriptions', 'ID8', 'application.xml'), 'utf8');
        var names = [];
        Object.keys(ui.containers).forEach(function (id) {
            var c = ui.containers[id];
            assert.ok(!('ParentState' in c) && !/ParentState/.test(JSON.stringify(c)));
            names.push(c.name);
            Object.keys(c.components).forEach(function (cid) {
                names.push(c.components[cid].name);
                assert.ok(xml.indexOf('component id="' + cid + '"') >= 0, 'XML hat ' + cid);
            });
        });
        var src = fs.readFileSync(path.join(APP, 'src', 'lucrizz_revarcade.js'), 'utf8');
        ['ST_OnlineApps_RevArcade', 'revStatus', 'revSignals', 'revHighscore', 'revActive', 'revHelp1'].forEach(function (n) {
            assert.ok(names.indexOf(n) >= 0, n);
            assert.ok(src.indexOf("'" + n + "'") >= 0, 'App nutzt ' + n);
        });
        var texts = path.join(APP, 'package', 'rhmiData', 'variantGroups', 'Common', 'texts');
        ['de_DE.json', 'en_GB.json'].forEach(function (f) {
            var t = json(path.join(texts, f));
            JSON.stringify(ui).replace(/"(SID_[A-Z0-9_]+)"/g, function (m, id) {
                assert.ok(id in t, f + ' hat ' + id);
                return m;
            });
        });
    } },
    { name: 'Tool: nur eigene Dateien, startet und startet nichts neu', fn: function () {
        var c = json(path.join(TOOL, 'component.json'));
        assert.strictEqual(c.id, 'revarcade-widget');
        assert.strictEqual(c.kind, 'tool');
        assert.deepStrictEqual(c.restart, [], 'restart: [] startet nichts');
        assert.ok(!c.units && !c.enable && !c.dropins && !c.activate && !c.postInstall, 'keine Units, Hooks oder Skripte');
        assert.ok(!/cluster-render\.service|oapcontroller/.test(JSON.stringify(c)));
        assert.ok(c.requires['cluster-render']);
        c.files.forEach(function (f) {
            assert.ok(fs.existsSync(path.join(TOOL, f.from)), f.from);
            assert.ok(!/[0-7]*[2367]$/.test(f.mode), f.path + ' für niemanden sonst schreibbar');
        });
        assert.ok(c.files.some(function (f) { return /^cluster-render\.d\/[a-z0-9]+\.conf$/.test(f.path); }));
    } },
    { name: 'Drop-in: freier dynamischer Content, eigene Scene, keine BMW-IDs, nur eigene Schlüssel', fn: function () {
        var conf = dropIn();
        assert.strictEqual(conf.id8_targets.op, '+=');
        assert.strictEqual(conf.id8_targets.v, 'revarcade');
        assert.strictEqual(conf.id8_scene_ids_allowed.op, '+=');
        Object.keys(conf).forEach(function (k) {
            if (k === 'id8_targets' || k === 'id8_scene_ids_allowed') return;
            assert.ok(/^id8_revarcade_(category|content|scene_id|size|linger_ms|description|order|preview|background_id|layouts|focus)$/.test(k), k);
            assert.strictEqual(conf[k].op, '=');
        });
        assert.strictEqual(conf.id8_revarcade_category.v, '43100301');
        var content = Number(conf.id8_revarcade_content.v);
        assert.ok(content >= 43202001 && content <= 43205000, 'dynamischer Bereich');
        assert.ok(!(content >= 43202020 && content <= 43202120), 'nicht die der Head-Unit');
        assert.ok([43204001, 43204003, 43204020].indexOf(content) < 0, 'kein Content eines Targets aus cluster-render.conf');
        assert.ok(/^0x4d4755[0-9a-f]{6}$/i.test(conf.id8_revarcade_scene_id.v));
        assert.strictEqual(conf.id8_scene_ids_allowed.v, conf.id8_revarcade_scene_id.v);
        ['0x4d4755000001', '0x4d4755000002', '0x4d4755000020', '0x4d4755000108', '0x4d4755000110', '0x4d4755000118']
            .forEach(function (s) { assert.notStrictEqual(conf.id8_revarcade_scene_id.v.toLowerCase(), s); });
        assert.ok(['43400001', '43400004', '43400005', '43400006'].indexOf(conf.id8_revarcade_background_id.v) >= 0);
        assert.strictEqual(conf.id8_revarcade_size.v, '2240x896');
        assert.ok(fs.statSync(path.join(TOOL, 'cluster-render.d', 'revarcade.conf')).size <= 64 * 1024);
    } },
    { name: 'nirgends werden BMW-Content-IDs angeboten', fn: function () {
        var files = walk(path.join(ROOT, 'apps')).concat(walk(TOOL), walk(path.join(ROOT, 'backends')), walk(path.join(ROOT, 'core')));
        files.filter(function (f) { return /\.(js|json|conf)$/.test(f); }).forEach(function (f) {
            var s = fs.readFileSync(f, 'utf8');
            /* what is offered, not what a comment names */
            if (/\.conf$/.test(f)) s = s.split('\n').filter(function (l) { return l.trim().charAt(0) !== '#'; }).join('\n');
            else if (/\.js$/.test(f)) s = s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
            (s.match(/\b43\d{6}\b/g) || []).forEach(function (id) {
                var n = Number(id);
                var ok = n === 43100301 || [43400001, 43400004, 43400005, 43400006].indexOf(n) >= 0 ||
                    (n >= 43202001 && n <= 43205000 && !(n >= 43202020 && n <= 43202120));
                assert.ok(ok, f + ': ' + id);
            });
        });
    } },
    { name: 'PNGs sind aktuell und der Atlas ist der, den das Cluster bekommt', fn: function () {
        var files = makePngs.outputs();
        Object.keys(files).forEach(function (rel) {
            var p = path.join(ROOT, rel);
            assert.ok(fs.existsSync(p), rel);
            assert.ok(fs.readFileSync(p).equals(files[rel]), rel + ' (npm run pngs)');
        });
        var d = png.decode(fs.readFileSync(path.join(ROOT, 'assets', 'sprites', 'atlas.png')));
        assert.strictEqual(d.w, sprites.ATLAS.w);
        assert.ok(Buffer.from(sprites.buildAtlas()).equals(d.px));
        var icon = png.decode(fs.readFileSync(path.join(APP, 'package', 'rhmiData', 'variantGroups', 'Common', 'images', 'revarcade_icon.png')));
        assert.strictEqual(icon.w, 140);
        assert.ok(fs.statSync(path.join(TOOL, 'preview.png')).size <= 1024 * 1024);
    } },
    { name: 'jedes Zeichen, das das Spiel schreibt, hat ein Glyph', fn: function () {
        var gameLib = require('../core/game.js');
        var g = gameLib.createGame({ seed: 1, highscore: 1234567890 });
        var words = ['PAUSIERT', 'REV BIRD', 'GASSTOSS ZUM START', 'GASSTOSS: WEITER', 'GAME OVER', 'NEUER REKORD!',
            'GASSTOSS: NEUSTART', 'REKORD 1234567890'];
        g.draw().forEach(function (o) { if (o.kind === 'text') words.push(o.text); });
        words.join('').split('').forEach(function (ch) {
            assert.ok(sprites.FONT.chars.indexOf(ch) >= 0, 'Glyph für "' + ch + '"');
        });
    } }
];
