// An animated PNG from PNG frames of one size: the frames' image data, each with its own frame control.

const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) { c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; }
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) { c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function u32(n: number): number[] { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
function u16(n: number): number[] { return [(n >>> 8) & 255, n & 255]; }

function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) { body[i] = type.charCodeAt(i); }
  body.set(data, 4);
  const out = new Uint8Array(12 + data.length);
  out.set(u32(data.length), 0);
  out.set(body, 4);
  out.set(u32(crc32(body)), 8 + data.length);
  return out;
}

export interface PngChunk { type: string; data: Uint8Array }

export function pngChunks(png: Uint8Array): PngChunk[] {
  const out: PngChunk[] = [];
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let at = 8;
  while (at + 8 <= png.length) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(png[at + 4], png[at + 5], png[at + 6], png[at + 7]);
    out.push({ type, data: png.subarray(at + 8, at + 8 + length) });
    at += 12 + length;
  }
  return out;
}

/** PNG frames of one size joined into an APNG, each shown for delayMs, looped for ever. */
export function assembleApng(pngs: Uint8Array[], delayMs: number): Uint8Array {
  const parts: Uint8Array[] = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
  const ihdr = pngChunks(pngs[0]).filter((c) => c.type === 'IHDR')[0].data;
  const header = new DataView(ihdr.buffer, ihdr.byteOffset, ihdr.byteLength);
  const width = header.getUint32(0), height = header.getUint32(4);
  parts.push(chunk('IHDR', ihdr));
  parts.push(chunk('acTL', new Uint8Array(u32(pngs.length).concat(u32(0)))));
  let sequence = 0;
  const delay = Math.max(1, Math.round(delayMs));
  pngs.forEach((png, i) => {
    parts.push(chunk('fcTL', new Uint8Array(([] as number[]).concat(u32(sequence++), u32(width), u32(height), u32(0), u32(0),
      u16(delay), u16(1000), [0, 0]))));
    for (const c of pngChunks(png)) {
      if (c.type !== 'IDAT') { continue; }
      if (i === 0) {
        parts.push(chunk('IDAT', c.data));
      } else {
        const data = new Uint8Array(4 + c.data.length);
        data.set(u32(sequence++), 0);
        data.set(c.data, 4);
        parts.push(chunk('fdAT', data));
      }
    }
  });
  parts.push(chunk('IEND', new Uint8Array(0)));
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
