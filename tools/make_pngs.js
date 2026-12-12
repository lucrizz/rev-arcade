#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Writes Rev Arcade's own artwork as PNGs, from core/sprites.js:
 *   assets/sprites/atlas.png         the atlas as the cluster gets it (128x64)
 *   assets/sprites/<cell>.png        each sprite, 4x
 *   apps/lucrizz_revarcade/.../images/revarcade_icon.png   the app's tile, 140x140
 *   tools/revarcade-widget/preview.png   a picture for the widget menu
 *                                        (not named in the drop-in yet:
 *                                        its size is open, OFFEN.md)
 * test/test_assets.js checks the committed files are what this writes.
 */
'use strict';

var fs = require('fs');
var path = require('path');
var png = require('./png.js');
var sprites = require('../core/sprites.js');

var ROOT = path.join(__dirname, '..');

function outputs() {
    var A = sprites.ATLAS;
    var atlas = Buffer.from(sprites.buildAtlas());
    var files = {};
    files['assets/sprites/atlas.png'] = png.encode(A.w, A.h, atlas);
    Object.keys(sprites.CELLS).forEach(function (name) {
        var c = sprites.CELLS[name];
        files['assets/sprites/' + name + '.png'] = png.encode(c.w * 4, c.h * 4, png.crop(atlas, A.w, c.x, c.y, c.w, c.h, 4));
    });
    files['tools/revarcade-widget/preview.png'] = preview(atlas);
    files['apps/lucrizz_revarcade/package/rhmiData/variantGroups/Common/images/revarcade_icon.png'] = icon(atlas);
    return files;
}

/* 140x140, the size the car's app list shows (PUBLISHING.md "Icons"):
 * the bird on black over the M stripes. */
function icon(atlas) {
    var W = 140, H = 140, A = sprites.ATLAS;
    var px = Buffer.alloc(W * H * 4);
    function fill(x, y, w, h, c) {
        for (var yy = y; yy < y + h; yy++) for (var xx = x; xx < x + w; xx++) {
            var i = (yy * W + xx) * 4;
            px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
        }
    }
    fill(0, 0, W, H, [0, 0, 0]);
    fill(10, 104, 120, 6, sprites.PALETTE.L);
    fill(10, 110, 120, 6, sprites.PALETTE.D);
    fill(10, 116, 120, 6, sprites.PALETTE.R);
    var c = sprites.CELLS.bird_mid, s = 6;
    var src = png.crop(atlas, A.w, c.x, c.y, c.w, c.h, s);
    var ox = Math.round((W - c.w * s) / 2), oy = 22;
    for (var yy = 0; yy < c.h * s; yy++) for (var xx = 0; xx < c.w * s; xx++) {
        var si = (yy * c.w * s + xx) * 4;
        if (src[si + 3] === 0) continue;
        var di = ((oy + yy) * W + ox + xx) * 4;
        px[di] = src[si]; px[di + 1] = src[si + 1]; px[di + 2] = src[si + 2]; px[di + 3] = 255;
    }
    return png.encode(W, H, px);
}

/* 240x120: black, the M stripes, the bird and a pipe. */
function preview(atlas) {
    var W = 240, H = 120, A = sprites.ATLAS;
    var px = Buffer.alloc(W * H * 4);
    function fill(x, y, w, h, c) {
        for (var yy = y; yy < y + h; yy++) for (var xx = x; xx < x + w; xx++) {
            var i = (yy * W + xx) * 4;
            px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
        }
    }
    function blit(cell, x, y, s) {
        var src = png.crop(atlas, A.w, cell.x, cell.y, cell.w, cell.h, s);
        for (var yy = 0; yy < cell.h * s; yy++) for (var xx = 0; xx < cell.w * s; xx++) {
            var si = (yy * cell.w * s + xx) * 4;
            if (src[si + 3] === 0) continue;
            var di = ((y + yy) * W + x + xx) * 4;
            px[di] = src[si]; px[di + 1] = src[si + 1]; px[di + 2] = src[si + 2]; px[di + 3] = 255;
        }
    }
    fill(0, 0, W, H, [0, 0, 0]);
    fill(0, 102, W, 4, sprites.PALETTE.L);
    fill(0, 106, W, 4, sprites.PALETTE.D);
    fill(0, 110, W, 4, sprites.PALETTE.R);
    var body = sprites.CELLS.pipe_body, cap = sprites.CELLS.pipe_cap;
    for (var y = 0; y < 30; y += 4) blit(body, 160, y, 1);
    blit(cap, 160, 30, 1);
    blit(cap, 160, 70, 1);
    for (var y2 = 78; y2 < 102; y2 += 4) blit(body, 160, y2, 1);
    blit(sprites.CELLS.bird_mid, 60, 40, 3);
    return png.encode(W, H, px);
}

function mkdirs(dir) {
    if (fs.existsSync(dir)) return;
    mkdirs(path.dirname(dir));
    fs.mkdirSync(dir);
}

if (require.main === module) {
    var files = outputs();
    Object.keys(files).forEach(function (rel) {
        var p = path.join(ROOT, rel);
        mkdirs(path.dirname(p));
        fs.writeFileSync(p, files[rel]);
        console.log(rel + ' (' + files[rel].length + ' bytes)');
    });
}

module.exports = { outputs: outputs };
