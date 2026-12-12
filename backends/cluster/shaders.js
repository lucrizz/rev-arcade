// SPDX-License-Identifier: MIT
/**
 * The fragment shaders Rev Arcade's effect layers draw with (GLSL ES 1.00,
 * with the service's vertex shader: v_uv 0,0 at the top-left; PROTOCOL.md
 * "Kind fields", effect). Five shaders in all, well under the iDrive 7
 * pacing burst of 16 (README.md "Shader pacing"). Node 8.
 */
'use strict';

var HIGHP = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';

/* One cell of the atlas: u_cell is its top-left and size in texture
 * coordinates. */
var SPRITE_FS = 'precision mediump float;\n' +
    'uniform sampler2D u_atlas;\n' +
    'uniform vec4 u_cell;\n' +
    'varying vec2 v_uv;\n' +
    'void main() {\n' +
    '    gl_FragColor = texture2D(u_atlas, u_cell.xy + v_uv * u_cell.zw);\n' +
    '}\n';

/* A plain colour. */
var RECT_FS = 'precision mediump float;\n' +
    'uniform vec4 u_color;\n' +
    'void main() {\n' +
    '    gl_FragColor = u_color;\n' +
    '}\n';

/* A pipe pair: body above u_gap.x and below u_gap.y, a cap of u_caph at
 * each end, nothing in the gap; u_span the part of the pipe's width the
 * layer's rect shows (a pipe entering or leaving the play area). */
var PIPE_FS = 'precision mediump float;\n' +
    'uniform sampler2D u_atlas;\n' +
    'uniform vec4 u_body;\n' +
    'uniform vec4 u_cap;\n' +
    'uniform vec2 u_gap;\n' +
    'uniform float u_caph;\n' +
    'uniform vec2 u_span;\n' +
    'varying vec2 v_uv;\n' +
    'void main() {\n' +
    '    float y = v_uv.y;\n' +
    '    float u = mix(u_span.x, u_span.y, v_uv.x);\n' +
    '    if (y > u_gap.x && y < u_gap.y) discard;\n' +
    '    vec4 c;\n' +
    '    if (y <= u_gap.x && y > u_gap.x - u_caph) {\n' +
    '        c = texture2D(u_atlas, u_cap.xy + vec2(u, (y - (u_gap.x - u_caph)) / u_caph) * u_cap.zw);\n' +
    '    } else if (y >= u_gap.y && y < u_gap.y + u_caph) {\n' +
    '        c = texture2D(u_atlas, u_cap.xy + vec2(u, (y - u_gap.y) / u_caph) * u_cap.zw);\n' +
    '    } else {\n' +
    '        c = texture2D(u_atlas, u_body.xy + vec2(u, 0.5) * u_body.zw);\n' +
    '    }\n' +
    '    gl_FragColor = c;\n' +
    '}\n';

/* Up to 32 glyphs of the atlas's font, codes in u_text (4 to a vec4),
 * u_len of them across the rect, in u_color. */
var TEXT_FS = 'precision mediump float;\n' +
    'uniform sampler2D u_atlas;\n' +
    'uniform vec4 u_text[8];\n' +
    'uniform float u_len;\n' +
    'uniform vec4 u_font;\n' +
    'uniform vec4 u_color;\n' +
    'varying vec2 v_uv;\n' +
    'float code(float cell) {\n' +
    '    float slot = floor(cell / 4.0);\n' +
    '    float lane = cell - slot * 4.0;\n' +
    '    vec4 v = u_text[0];\n' +
    '    for (int i = 1; i < 8; i++) {\n' +
    '        if (float(i) == slot) v = u_text[i];\n' +
    '    }\n' +
    '    return lane < 0.5 ? v.x : lane < 1.5 ? v.y : lane < 2.5 ? v.z : v.w;\n' +
    '}\n' +
    'void main() {\n' +
    '    float x = v_uv.x * u_len;\n' +
    '    float c = code(floor(x));\n' +
    '    float col = mod(c, 16.0);\n' +
    '    float row = floor(c / 16.0);\n' +
    '    vec2 uv = u_font.xy + vec2((col + fract(x)) * u_font.z, (row + v_uv.y) * u_font.w);\n' +
    '    float a = texture2D(u_atlas, uv).a;\n' +
    '    gl_FragColor = vec4(u_color.rgb, u_color.a * a);\n' +
    '}\n';

/* The whole canvas black, and in the play area (u_play, texture
 * coordinates; u_px its size in pixels) a dark sky that glows at the
 * bottom in a colour following the engine speed: M dark blue at idle,
 * M light blue towards the top, M red at u_red 1; u_blank 1: all black. */
var BACKDROP_FS = HIGHP +
    'uniform vec4 u_play;\n' +
    'uniform vec2 u_px;\n' +
    'uniform float u_heat;\n' +
    'uniform float u_red;\n' +
    'uniform float u_blank;\n' +
    'varying vec2 v_uv;\n' +
    'void main() {\n' +
    '    vec2 p = (v_uv - u_play.xy) / u_play.zw;\n' +
    '    if (u_blank > 0.5 || p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) {\n' +
    '        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);\n' +
    '        return;\n' +
    '    }\n' +
    '    vec3 glow = mix(vec3(0.08, 0.16, 0.45), vec3(0.11, 0.53, 0.86), u_heat);\n' +
    '    glow = mix(glow, vec3(0.89, 0.13, 0.1), u_red);\n' +
    '    vec3 c = mix(vec3(0.01, 0.015, 0.04), glow * 0.55, smoothstep(0.35, 1.0, p.y));\n' +
    '    c += glow * step(0.92, fract(p.y * 24.0)) * (0.04 + 0.08 * u_heat);\n' +
    '    vec2 d = min(p, 1.0 - p) * u_px;\n' +
    '    c = mix(c, vec3(0.08, 0.16, 0.45), step(min(d.x, d.y), 2.0));\n' +
    '    gl_FragColor = vec4(c, 1.0);\n' +
    '}\n';

module.exports = { SPRITE_FS: SPRITE_FS, RECT_FS: RECT_FS, PIPE_FS: PIPE_FS, TEXT_FS: TEXT_FS,
    BACKDROP_FS: BACKDROP_FS };
