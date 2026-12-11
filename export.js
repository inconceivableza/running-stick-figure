/*
 * Saving a figure as a file: a still or one looped stride, as SVG or PNG / APNG.
 * Everything drawn comes from StickFigure (figure.js); this file only writes the files.
 */
(function (global) {
  'use strict';

  var F = global.StickFigure;

  function esc(n) { return String(Math.round(n * 1000) / 1000); }

  // The figure's markup with its colours written in, since a file has no page CSS to take them from.
  function coloured(points, styleId, px, colours) {
    return F.markup(points, styleId, px)
      .split('var(--fig-accent, currentColor)').join(colours.accent)
      .split('currentColor').join(colours.main);
  }

  function ground(gradient, px, colours) {
    var V = F.VIEW, x0 = V.x, x1 = V.x + V.w;
    return '<path d="M' + esc(x0) + ' ' + esc(-gradient * x0) + 'L' + esc(x1) + ' ' + esc(-gradient * x1) +
      '" fill="none" stroke="' + colours.main + '" stroke-opacity="0.5" stroke-width="' + esc(Math.max(0.008, 1 / px)) + '"/>';
  }

  // The outside of an SVG file: size in pixels, the figure's box, and the background if there is one.
  function svgFile(heightPx, colours, inner) {
    var V = F.VIEW, width = Math.round(heightPx * V.w / V.h);
    var back = colours.background
      ? '<rect x="' + esc(V.x) + '" y="' + esc(V.y) + '" width="' + esc(V.w) + '" height="' + esc(V.h) + '" fill="' + colours.background + '"/>'
      : '';
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + heightPx + '" viewBox="' + F.viewBox() + '">' +
      back + inner + '</svg>\n';
  }

  function pxPerHeight(heightPx) { return heightPx / F.VIEW.h; }

  // One still: points from StickFigure.skeleton. options: { heightPx, colours: { main, accent, background? },
  // gradient, groundLine }.
  function stillSvg(points, styleId, options) {
    var px = pxPerHeight(options.heightPx);
    var inner = (options.groundLine ? ground(options.gradient || 0, px, options.colours) : '') +
      coloured(points, styleId, px, options.colours);
    return svgFile(options.heightPx, options.colours, inner);
  }

  // A looped stride: frames are points evenly spaced through it, shown one at a time over durationS.
  function animatedSvg(frames, styleId, options, durationS) {
    var px = pxPerHeight(options.heightPx), n = frames.length;
    var keyTimes = frames.map(function (f, i) { return esc(i / n); }).join(';');
    var inner = options.groundLine ? ground(options.gradient || 0, px, options.colours) : '';
    frames.forEach(function (points, i) {
      var values = frames.map(function (f, j) { return j === i ? 'inline' : 'none'; }).join(';');
      // The first frame is shown where the animation does not run.
      inner += '<g' + (i === 0 ? '' : ' display="none"') + '>' +
        '<animate attributeName="display" values="' + values + '" keyTimes="' + keyTimes + '" dur="' + esc(durationS) +
        's" calcMode="discrete" repeatCount="indefinite"/>' + coloured(points, styleId, px, options.colours) + '</g>';
    });
    return svgFile(options.heightPx, options.colours, inner);
  }

  // An SVG document drawn to a PNG of its own size, as bytes.
  function pngFromSvg(svg) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var canvas = global.document.createElement('canvas');
        canvas.width = img.width; canvas.height = img.height;
        canvas.getContext('2d').drawImage(img, 0, 0, img.width, img.height);
        canvas.toBlob(function (blob) {
          if (!blob) { reject(new Error('The browser made no PNG.')); return; }
          blob.arrayBuffer().then(function (b) { resolve(new Uint8Array(b)); }, reject);
        }, 'image/png');
      };
      img.onerror = function () { reject(new Error('The browser could not draw the SVG.')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }

  // ---- APNG: PNG frames joined into one animated PNG ----

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) { c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; }
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) { c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
  function u16(n) { return [(n >>> 8) & 255, n & 255]; }

  function chunk(type, data) {
    var body = new Uint8Array(4 + data.length);
    for (var i = 0; i < 4; i++) { body[i] = type.charCodeAt(i); }
    body.set(data, 4);
    var out = new Uint8Array(12 + data.length);
    out.set(u32(data.length), 0);
    out.set(body, 4);
    out.set(u32(crc32(body)), 8 + data.length);
    return out;
  }

  // The chunks of a PNG file: [{ type, data }].
  function chunksOf(png) {
    var out = [], at = 8;
    var view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    while (at + 8 <= png.length) {
      var length = view.getUint32(at);
      var type = String.fromCharCode(png[at + 4], png[at + 5], png[at + 6], png[at + 7]);
      out.push({ type: type, data: png.subarray(at + 8, at + 8 + length) });
      at += 12 + length;
    }
    return out;
  }

  // PNG frames of one size, each shown for delayMs, looped for ever.
  function apng(pngs, delayMs) {
    var parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
    var first = chunksOf(pngs[0]);
    var ihdr = first.filter(function (c) { return c.type === 'IHDR'; })[0].data;
    var width = new DataView(ihdr.buffer, ihdr.byteOffset).getUint32(0);
    var height = new DataView(ihdr.buffer, ihdr.byteOffset).getUint32(4);
    parts.push(chunk('IHDR', ihdr));
    parts.push(chunk('acTL', new Uint8Array(u32(pngs.length).concat(u32(0)))));
    var sequence = 0, delay = Math.max(1, Math.round(delayMs));
    pngs.forEach(function (png, i) {
      parts.push(chunk('fcTL', new Uint8Array([].concat(u32(sequence++), u32(width), u32(height), u32(0), u32(0),
        u16(delay), u16(1000), [0, 0]))));
      chunksOf(png).forEach(function (c) {
        if (c.type !== 'IDAT') { return; }
        if (i === 0) {
          parts.push(chunk('IDAT', c.data));
        } else {
          var data = new Uint8Array(4 + c.data.length);
          data.set(u32(sequence++), 0);
          data.set(c.data, 4);
          parts.push(chunk('fdAT', data));
        }
      });
    });
    parts.push(chunk('IEND', new Uint8Array(0)));
    var total = parts.reduce(function (s, p) { return s + p.length; }, 0);
    var out = new Uint8Array(total), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  function download(bytesOrText, type, filename) {
    var url = URL.createObjectURL(new Blob([bytesOrText], { type: type }));
    var a = global.document.createElement('a');
    a.href = url; a.download = filename;
    global.document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  global.StickFigureExport = {
    stillSvg: stillSvg, animatedSvg: animatedSvg, pngFromSvg: pngFromSvg, apng: apng, download: download,
    chunksOf: chunksOf, crc32: crc32
  };
})(typeof window !== 'undefined' ? window : globalThis);
