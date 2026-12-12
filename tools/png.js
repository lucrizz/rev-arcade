// SPDX-License-Identifier: MIT
/**
 * A minimal PNG writer and reader for RGBA8 pictures (development only:
 * tools/make_pngs.js, the tests). Node; zlib from Node itself.
 */
'use strict';

var zlib = require('zlib');

var CRC = (function () {
    var t = new Int32Array(256);
    for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c;
    }
    return t;
}());

function crc32(buf) {
    var c = -1;
    for (var i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
}

function chunk(type, data) {
    var len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    var td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    var crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td), 0);
    return Buffer.concat([len, td, crc]);
}

/* rgba: w*h*4 bytes, straight alpha. */
function encode(w, h, rgba) {
    var ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(h, 4);
    ihdr[8] = 8;    // bit depth
    ihdr[9] = 6;    // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;
    var raw = Buffer.alloc((w * 4 + 1) * h);
    for (var y = 0; y < h; y++) {
        raw[y * (w * 4 + 1)] = 0;
        Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
    }
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
        chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/* Reads back what encode() writes (RGBA8, filter 0 only). */
function decode(buf) {
    var off = 8, w = 0, h = 0, idat = [];
    while (off < buf.length) {
        var len = buf.readUInt32BE(off);
        var type = buf.toString('ascii', off + 4, off + 8);
        var data = buf.slice(off + 8, off + 8 + len);
        if (type === 'IHDR') {
            w = data.readUInt32BE(0);
            h = data.readUInt32BE(4);
            if (data[8] !== 8 || data[9] !== 6) throw new Error('not RGBA8');
        } else if (type === 'IDAT') idat.push(data);
        off += 12 + len;
    }
    var raw = zlib.inflateSync(Buffer.concat(idat));
    var px = Buffer.alloc(w * h * 4);
    for (var y = 0; y < h; y++) {
        if (raw[y * (w * 4 + 1)] !== 0) throw new Error('filter not 0');
        raw.copy(px, y * w * 4, y * (w * 4 + 1) + 1, (y + 1) * (w * 4 + 1));
    }
    return { w: w, h: h, px: px };
}

/* A part of an RGBA picture, scaled up by an integer factor. */
function crop(src, sw, x, y, w, h, scale) {
    var s = scale || 1;
    var out = Buffer.alloc(w * s * h * s * 4);
    for (var yy = 0; yy < h * s; yy++) {
        for (var xx = 0; xx < w * s; xx++) {
            var si = ((y + Math.floor(yy / s)) * sw + x + Math.floor(xx / s)) * 4;
            var di = (yy * w * s + xx) * 4;
            out[di] = src[si];
            out[di + 1] = src[si + 1];
            out[di + 2] = src[si + 2];
            out[di + 3] = src[si + 3];
        }
    }
    return out;
}

module.exports = { encode: encode, decode: decode, crop: crop, crc32: crc32 };
