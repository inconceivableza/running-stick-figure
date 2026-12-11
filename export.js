/*
 * The browser's part of saving a figure: an SVG drawn to PNG bytes on a canvas, and a file handed to the
 * browser to download. The files themselves are written by the library (figureSvg, animatedFigureSvg,
 * assembleApng in typescript/dist/stickfigure.js).
 */
(function (global) {
  'use strict';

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

  function download(bytesOrText, type, filename) {
    var url = URL.createObjectURL(new Blob([bytesOrText], { type: type }));
    var a = global.document.createElement('a');
    a.href = url; a.download = filename;
    global.document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  global.StickFigureFiles = { pngFromSvg: pngFromSvg, download: download };
})(window);
