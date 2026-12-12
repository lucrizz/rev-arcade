// SPDX-License-Identifier: MIT
/**
 * Rev Arcade's own artwork, drawn here from character maps into one RGBA
 * atlas (128x64), the same bytes in the browser and on the head unit:
 *
 *   bird_up, bird_mid, bird_down   17x12, the three wing positions
 *   bird_dead                      17x12, greyed, wing down
 *   pipe_body                      26x4, stretched along the pipe
 *   pipe_cap                       26x8, the pipe's end at the gap
 *   font                           6x8 cells (5x7 glyphs), 16 a row, FONT.chars
 *
 * Colours: M light blue, M dark blue and M red as accents on black.
 * Node 8 and browsers; no requires.
 */
'use strict';

var ATLAS = { w: 128, h: 64 };

var PALETTE = {
    B: [10, 12, 20, 255],     // outline
    L: [28, 135, 220, 255],   // M light blue
    D: [20, 40, 115, 255],    // M dark blue
    R: [228, 34, 26, 255],    // M red
    W: [255, 255, 255, 255],
    G: [140, 150, 165, 255],  // grey (game over)
    H: [120, 190, 245, 255]   // highlight
};

/* The bird without its wing (a round body, a pointed red beak, the three
 * M colours as a stripe along its side); the wing is painted over the body
 * per frame. */
var BIRD_BODY = [
    '.....BBBBBB......',
    '...BBLLLLLLBB....',
    '..BLLLLLLLWWWB...',
    '.BLLLLLLLWWBBWB..',
    '.BLLLLLLLWWBBWB..',
    'BLLLLLLLLLWWWBB..',
    'BLLLLLLLLLLLBRRB.',
    'BLLLLLLLLLLLBRRRB',
    '.BLLLLLLLLLLBRRB.',
    '.BLHHDDRRLLLLBB..',
    '..BBLLLLLLLBB....',
    '....BBBBBBB......'
];
var WING = ['DDDDD.', 'DDDDDD', '.DDDD.'];
var WING_ROW = { bird_up: 2, bird_mid: 4, bird_down: 6, bird_dead: 6 };

/* One row of the pipe across its 26 pixels; the cap is brighter. */
var PIPE_ROW = 'BDDHLLDDDDDDDDDDDDDDRRDDDB';
var CAP_ROWS = [
    'BBBBBBBBBBBBBBBBBBBBBBBBBB',
    'BDHHLLLLLLLLLLLLLLLLRRLLDB',
    'BDHLLLLLLLLLLLLLLLLLRRLLDB',
    'BDHLLLLLLLLLLLLLLLLLRRLLDB',
    'BDHLLLLLLLLLLLLLLLLLRRLLDB',
    'BDDLLLLLLLLLLLLLLLLLRRLDDB',
    'BDDDDDDDDDDDDDDDDDDDDDDDDB',
    'BBBBBBBBBBBBBBBBBBBBBBBBBB'
];

var CELLS = {
    bird_up: { x: 0, y: 0, w: 17, h: 12 },
    bird_mid: { x: 18, y: 0, w: 17, h: 12 },
    bird_down: { x: 36, y: 0, w: 17, h: 12 },
    bird_dead: { x: 54, y: 0, w: 17, h: 12 },
    pipe_body: { x: 0, y: 14, w: 26, h: 4 },
    pipe_cap: { x: 28, y: 14, w: 26, h: 8 }
};

/* Looping sprite animations: the cells in turn, each for ms. */
var ANIMS = {
    flap: { cells: ['bird_up', 'bird_mid', 'bird_down', 'bird_mid'], ms: 80 },
    flapSlow: { cells: ['bird_up', 'bird_mid', 'bird_down', 'bird_mid'], ms: 160 }
};

var FONT = {
    x: 0, y: 24, cw: 6, ch: 8, cols: 16,
    chars: ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ:!.-/'
};

/* 5x7 glyphs, rows separated by spaces, '#' ink. */
var GLYPHS = {
    '0': '.###. #...# #..## #.#.# ##..# #...# .###.',
    '1': '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
    '2': '.###. #...# ....# ..##. .#... #.... #####',
    '3': '####. ....# ....# .###. ....# ....# ####.',
    '4': '#...# #...# #...# ##### ....# ....# ....#',
    '5': '##### #.... ####. ....# ....# #...# .###.',
    '6': '.###. #.... #.... ####. #...# #...# .###.',
    '7': '##### ....# ...#. ..#.. ..#.. ..#.. ..#..',
    '8': '.###. #...# #...# .###. #...# #...# .###.',
    '9': '.###. #...# #...# .#### ....# ....# .###.',
    'A': '.###. #...# #...# ##### #...# #...# #...#',
    'B': '####. #...# #...# ####. #...# #...# ####.',
    'C': '.###. #...# #.... #.... #.... #...# .###.',
    'D': '####. #...# #...# #...# #...# #...# ####.',
    'E': '##### #.... #.... ####. #.... #.... #####',
    'F': '##### #.... #.... ####. #.... #.... #....',
    'G': '.###. #...# #.... #.### #...# #...# .####',
    'H': '#...# #...# #...# ##### #...# #...# #...#',
    'I': '.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
    'J': '..### ...#. ...#. ...#. ...#. #..#. .##..',
    'K': '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
    'L': '#.... #.... #.... #.... #.... #.... #####',
    'M': '#...# ##.## #.#.# #.#.# #...# #...# #...#',
    'N': '#...# ##..# #.#.# #..## #...# #...# #...#',
    'O': '.###. #...# #...# #...# #...# #...# .###.',
    'P': '####. #...# #...# ####. #.... #.... #....',
    'Q': '.###. #...# #...# #...# #.#.# #..#. .##.#',
    'R': '####. #...# #...# ####. #.#.. #..#. #...#',
    'S': '.#### #.... #.... .###. ....# ....# ####.',
    'T': '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
    'U': '#...# #...# #...# #...# #...# #...# .###.',
    'V': '#...# #...# #...# #...# #...# .#.#. ..#..',
    'W': '#...# #...# #...# #.#.# #.#.# ##.## #...#',
    'X': '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
    'Y': '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
    'Z': '##### ....# ...#. ..#.. .#... #.... #####',
    ':': '..... ..#.. ..#.. ..... ..#.. ..#.. .....',
    '!': '..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..',
    '.': '..... ..... ..... ..... ..... ..#.. ..#..',
    '-': '..... ..... ..... .###. ..... ..... .....',
    '/': '....# ...#. ...#. ..#.. .#... .#... #....',
    ' ': '..... ..... ..... ..... ..... ..... .....'
};

/* The glyph code of a character (its index in FONT.chars); a character
 * the font lacks is a space. */
function glyphCode(ch) {
    var i = FONT.chars.indexOf(String(ch).toUpperCase());
    return i < 0 ? 0 : i;
}

/* The atlas cell of a glyph code. */
function glyphCell(code) {
    return { x: FONT.x + (code % FONT.cols) * FONT.cw, y: FONT.y + Math.floor(code / FONT.cols) * FONT.ch,
        w: FONT.cw, h: FONT.ch };
}

function put(px, x, y, rgba) {
    var o = (y * ATLAS.w + x) * 4;
    px[o] = rgba[0];
    px[o + 1] = rgba[1];
    px[o + 2] = rgba[2];
    px[o + 3] = rgba[3];
}

function paintRows(px, x0, y0, rows, map) {
    for (var y = 0; y < rows.length; y++) {
        for (var x = 0; x < rows[y].length; x++) {
            var c = rows[y].charAt(x);
            var rgba = map ? map(c) : PALETTE[c];
            if (rgba) put(px, x0 + x, y0 + y, rgba);
        }
    }
}

function birdRows(name) {
    var rows = BIRD_BODY.map(function (r) { return r.split(''); });
    var wy = WING_ROW[name];
    for (var y = 0; y < WING.length; y++) {
        for (var x = 0; x < WING[y].length; x++) {
            if (WING[y].charAt(x) === 'D' && rows[wy + y][1 + x] === 'L') rows[wy + y][1 + x] = 'D';
        }
    }
    return rows.map(function (r) { return r.join(''); });
}

/* The atlas: ATLAS.w x ATLAS.h RGBA, straight alpha, transparent where
 * nothing is drawn. */
function buildAtlas() {
    var px = new Uint8Array(ATLAS.w * ATLAS.h * 4);
    ['bird_up', 'bird_mid', 'bird_down', 'bird_dead'].forEach(function (name) {
        var c = CELLS[name];
        var grey = name === 'bird_dead';
        paintRows(px, c.x, c.y, birdRows(name), function (ch) {
            if (grey && (ch === 'L' || ch === 'D' || ch === 'R' || ch === 'H')) return ch === 'D' ? PALETTE.B : PALETTE.G;
            return PALETTE[ch];
        });
    });
    var body = CELLS.pipe_body;
    paintRows(px, body.x, body.y, [PIPE_ROW, PIPE_ROW, PIPE_ROW, PIPE_ROW]);
    paintRows(px, CELLS.pipe_cap.x, CELLS.pipe_cap.y, CAP_ROWS);
    for (var code = 0; code < FONT.chars.length; code++) {
        var cell = glyphCell(code);
        var rows = GLYPHS[FONT.chars.charAt(code)].split(' ');
        paintRows(px, cell.x, cell.y, rows, function (ch) { return ch === '#' ? PALETTE.W : null; });
    }
    return px;
}

module.exports = { ATLAS: ATLAS, CELLS: CELLS, ANIMS: ANIMS, FONT: FONT, GLYPHS: GLYPHS, PALETTE: PALETTE,
    BIRD_BODY: BIRD_BODY, PIPE_ROW: PIPE_ROW, CAP_ROWS: CAP_ROWS, glyphCode: glyphCode, glyphCell: glyphCell,
    buildAtlas: buildAtlas };

/* generated by tools/build.js from core/sprites.js: edit that file, then npm run build */
