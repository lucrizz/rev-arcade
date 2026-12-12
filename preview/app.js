// SPDX-License-Identifier: MIT
/**
 * The Mac preview's page: the game (core/) with the sim signal source,
 * drawn by the browser backend, and beside it what the cluster backend
 * would send for the same pictures (backends/cluster/planner.js).
 */
'use strict';

var config = require('../core/config.js');
var gameLib = require('../core/game.js');
var sim = require('../signals/sim.js');
var canvasLib = require('../backends/browser/canvas.js');
var plannerLib = require('../backends/cluster/planner.js');

var HS_KEY = 'revarcade.highscore';
var $ = function (id) { return document.getElementById(id); };

var source = sim.createSimSource({ rpm: 850, speedKmh: 0 });
var renderer = canvasLib.createCanvasRenderer($('screen'));
var game, planner, highscore;
var window1s = [];          // [t, bytes, messages] sent in the last second
var peak = 0, setupBytes = 0, lastPlan = -Infinity;
var frames = [];

function loadHs() {
    var v = parseInt(localStorage.getItem(HS_KEY) || '0', 10);
    return isFinite(v) && v > 0 ? v : 0;
}

function newGame() {
    highscore = loadHs();
    game = gameLib.createGame({ seed: (Date.now() & 0x7fffffff) || 1, highscore: highscore });
    planner = plannerLib.createPlanner();
    var first = planner.plan(game.draw());
    setupBytes = first.reduce(function (n, m) { return n + plannerLib.wireBytes(m); }, 0);
    $('setup').textContent = (setupBytes / 1024).toFixed(1) + ' KB, ' + first.length + ' Nachr. (einmalig)';
    window1s = [];
    peak = 0;
}

/* --- overlay: the visible areas ---------------------------------------- */
var layoutMode = 'm';

function rect(r, attrs) {
    var a = Object.keys(attrs).map(function (k) { return k + '="' + attrs[k] + '"'; }).join(' ');
    return '<rect x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" ' + a + '/>';
}

function drawOverlay() {
    var V = config.VISIBLE, C = config.CANVAS, P = config.PLAY;
    var svg = '';
    var area = layoutMode === 'none' ? null : V[layoutMode];
    if (area && $('dim').checked) {
        svg += '<path fill="rgba(0,0,0,0.6)" fill-rule="evenodd" d="M0 0H' + C.w + 'V' + C.h + 'H0Z M' + area.x + ' ' +
            area.y + 'h' + area.w + 'v' + area.h + 'h-' + area.w + 'Z"/>';
    }
    if (area) {
        svg += rect(area, { fill: 'none', stroke: layoutMode === 'm' ? '#1c87dc' : '#8b93a3', 'stroke-width': 4 });
        svg += '<text x="' + (area.x + 8) + '" y="' + (area.y + area.h - 12) + '" fill="#8b93a3" font-size="26" font-family="sans-serif">' +
            (layoutMode === 'm' ? 'M-Layout' : 'Normales Layout') + ' ' + area.w + '×' + area.h + '</text>';
    }
    svg += '<line x1="900" x2="1340" y1="' + V.notchBottom + '" y2="' + V.notchBottom +
        '" stroke="#e4221a" stroke-width="3" stroke-dasharray="10 8"/>';
    svg += rect(P, { fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.5, 'stroke-width': 2, 'stroke-dasharray': '12 10' });
    $('overlay').innerHTML = svg;
}

Array.prototype.forEach.call(document.querySelectorAll('#layout button'), function (b) {
    b.addEventListener('click', function () {
        layoutMode = b.getAttribute('data-l');
        Array.prototype.forEach.call(document.querySelectorAll('#layout button'), function (x) {
            x.classList.toggle('on', x === b);
        });
        drawOverlay();
    });
});
$('dim').addEventListener('change', drawOverlay);

/* --- signals ------------------------------------------------------------ */
function syncSliders() {
    source.set({ rpm: Number($('rpm').value), speedKmh: Number($('speed').value) });
    $('rpmV').textContent = $('rpm').value + ' U/min';
    $('speedV').textContent = $('speed').value + ' km/h';
    $('stabV').textContent = Math.round(Number($('stab').value) * 100) + ' %';
}
['rpm', 'speed', 'stab'].forEach(function (id) { $(id).addEventListener('input', syncSliders); });

document.addEventListener('keydown', function (e) {
    if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) source.blip(performance.now(), Number($('stab').value));
    } else if (e.code === 'KeyR') {
        newGame();
    }
});
$('stage').addEventListener('pointerdown', function () { source.blip(performance.now(), Number($('stab').value)); });
$('resetHs').addEventListener('click', function () {
    localStorage.removeItem(HS_KEY);
    newGame();
});

/* --- loop ---------------------------------------------------------------- */
var last = performance.now();

function frame(now) {
    var dt = now - last;
    last = now;
    var sig = source.read(now);
    game.step(dt, sig, { hold: !$('shown').checked });
    var list = game.draw();
    renderer.render(list, now);

    var st = game.status();
    if (st.highscore > highscore) {
        highscore = st.highscore;
        localStorage.setItem(HS_KEY, String(highscore));
    }

    /* the cluster backend sends at most 30 times a second */
    if (now - lastPlan >= 1000 / 30) {
        lastPlan = now;
        var msgs = planner.plan(list);
        var bytes = msgs.reduce(function (n, m) { return n + plannerLib.wireBytes(m); }, 0);
        window1s.push([now, bytes, msgs.length]);
    }
    while (window1s.length && window1s[0][0] < now - 1000) window1s.shift();
    var sum = 0, count = 0;
    window1s.forEach(function (w) { sum += w[1]; count += w[2]; });
    if (sum > peak) peak = sum;

    frames.push(now);
    while (frames.length && frames[0] < now - 1000) frames.shift();

    $('fps').textContent = frames.length + ' fps';
    $('rate').textContent = sum >= 1024 ? (sum / 1024).toFixed(1) + ' KB/s' : sum + ' B/s';
    $('peak').textContent = peak >= 1024 ? (peak / 1024).toFixed(1) + ' KB/s' : peak + ' B/s';
    $('msgs').textContent = String(count);
    $('status').textContent = st.phase + ' · ' + st.score + ' · ' + st.highscore;
    $('pedal').style.width = Math.round(sig.throttle * 100) + '%';
    $('pedalV').textContent = Math.round(sig.throttle * 100) + ' %';
    requestAnimationFrame(frame);
}

syncSliders();
drawOverlay();
newGame();
requestAnimationFrame(frame);
