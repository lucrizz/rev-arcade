// SPDX-License-Identifier: MIT
/**
 * The browser backend: draw lists (core/game.js) into a 2D canvas of the
 * cluster's widget size, with the same atlas and the same look as the
 * cluster's shaders (backends/cluster/shaders.js), as near as a 2D canvas
 * gets. Browsers only.
 *
 *   var r = createCanvasRenderer(canvasElement);
 *   r.render(list, nowMs);
 */
'use strict';

var sprites = require('../../core/sprites.js');
var planner = require('../cluster/planner.js');

function css(c) {
    return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + c[3] + ')';
}

function mix(a, b, k) {
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function createCanvasRenderer(canvas) {
    var ctx = canvas.getContext('2d');
    var A = sprites.ATLAS;
    var atlas = document.createElement('canvas');
    atlas.width = A.w;
    atlas.height = A.h;
    var actx = atlas.getContext('2d');
    var img = actx.createImageData(A.w, A.h);
    img.data.set(sprites.buildAtlas());
    actx.putImageData(img, 0, 0);
    var tinted = {};   // css colour -> the atlas tinted (the font is white)

    function tint(color) {
        var key = css(color);
        if (tinted[key]) return tinted[key];
        var c = document.createElement('canvas');
        c.width = A.w;
        c.height = A.h;
        var t = c.getContext('2d');
        t.drawImage(atlas, 0, 0);
        t.globalCompositeOperation = 'source-in';
        t.fillStyle = key;
        t.fillRect(0, 0, A.w, A.h);
        tinted[key] = c;
        return c;
    }

    function cellAt(c, x, y, w, h, src) {
        ctx.drawImage(src || atlas, c.x, c.y, c.w, c.h, x, y, w, h);
    }

    function backdrop(o) {
        ctx.fillStyle = '#000';
        ctx.fillRect(o.x, o.y, o.w, o.h);
        if (o.blank) return;
        var p = o.play;
        var heat = Math.max(0, Math.min(1, (o.rpm || 0) / 7000));
        var glow = mix([0.08, 0.16, 0.45], [0.11, 0.53, 0.86], heat);
        if (o.red) glow = [0.89, 0.13, 0.1];
        var g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        g.addColorStop(0, 'rgb(3,4,10)');
        g.addColorStop(0.35, 'rgb(3,4,10)');
        g.addColorStop(1, css([glow[0] * 0.55, glow[1] * 0.55, glow[2] * 0.55, 1]));
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = css([glow[0], glow[1], glow[2], 0.04 + 0.08 * heat]);
        var step = p.h / 24;
        for (var i = 1; i <= 24; i++) ctx.fillRect(p.x, Math.round(p.y + i * step - step * 0.08), p.w, Math.max(1, Math.round(step * 0.08)));
        ctx.strokeStyle = css([0.08, 0.16, 0.45, 1]);
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
    }

    function pipe(o) {
        var body = sprites.CELLS.pipe_body, cap = sprites.CELLS.pipe_cap;
        var capH = cap.h * planner.CAP_SCALE;
        /* the part of the pipe's width this rect shows */
        var sx = body.w * o.u0, sw = body.w * (o.u1 - o.u0);
        var cx = cap.w * o.u0, cw = cap.w * (o.u1 - o.u0);
        var topBody = o.gapTop - capH;
        if (topBody > 0) ctx.drawImage(atlas, body.x + sx, body.y, sw, body.h, o.x, o.y, o.w, topBody);
        ctx.drawImage(atlas, cap.x + cx, cap.y, cw, cap.h, o.x, o.y + o.gapTop - capH, o.w, capH);
        ctx.drawImage(atlas, cap.x + cx, cap.y, cw, cap.h, o.x, o.y + o.gapBottom, o.w, capH);
        var botY = o.gapBottom + capH;
        if (botY < o.h) ctx.drawImage(atlas, body.x + sx, body.y, sw, body.h, o.x, o.y + botY, o.w, o.h - botY);
    }

    function sprite(o, now) {
        var name = o.sprite;
        if (o.anim) {
            var a = sprites.ANIMS[o.anim];
            name = a.cells[Math.floor(now / a.ms) % a.cells.length];
        }
        ctx.save();
        ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
        ctx.rotate((o.rot || 0) * Math.PI / 180);
        cellAt(sprites.CELLS[name], -o.w / 2, -o.h / 2, o.w, o.h);
        ctx.restore();
    }

    function text(o) {
        var b = planner.textBox(o);
        var src = tint(o.color);
        var cw = b.w / b.len;
        for (var i = 0; i < b.len; i++) {
            cellAt(sprites.glyphCell(b.codes[i]), b.x + i * cw, b.y, cw, b.h, src);
        }
    }

    return {
        render: function (list, now) {
            ctx.imageSmoothingEnabled = false;
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            /* the cluster's stacking: by kind (planner's z), then list order */
            var z = { backdrop: 0, pipe: 1, rect: 2, sprite: 3, text: 4 };
            list.map(function (o, i) { return { o: o, i: i }; })
                .sort(function (a, b) { return (z[a.o.kind] - z[b.o.kind]) || (a.i - b.i); })
                .forEach(function (e) {
                    var o = e.o;
                    if (o.kind === 'backdrop') backdrop(o);
                    else if (o.kind === 'rect') { ctx.fillStyle = css(o.color); ctx.fillRect(o.x, o.y, o.w, o.h); }
                    else if (o.kind === 'pipe') pipe(o);
                    else if (o.kind === 'sprite') sprite(o, now || 0);
                    else if (o.kind === 'text') text(o);
                });
        }
    };
}

module.exports = { createCanvasRenderer: createCanvasRenderer };
