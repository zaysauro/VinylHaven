"use strict";

/* ==========================================================================
   ID3 — leitor mínimo de tags ID3v2 (v2.2, v2.3, v2.4).
   Extrai título, artista, álbum, ano, gênero e a capa embutida (APIC/PIC).
   ========================================================================== */

const ID3 = (() => {
  const syncsafe = (b, o) => ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
  const uint32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];

  function decode(bytes, enc) {
    try {
      let label = "latin1";
      if (enc === 3) label = "utf-8";
      else if (enc === 2) label = "utf-16be";
      else if (enc === 1) {
        label = "utf-16le";
        if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) { label = "utf-16be"; bytes = bytes.subarray(2); }
        else if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) { bytes = bytes.subarray(2); }
      }
      return new TextDecoder(label).decode(bytes).split("\0")[0].trim();
    } catch (err) {
      return "";
    }
  }

  function terminator(bytes, start, enc) {
    if (enc === 1 || enc === 2) {
      for (let i = start; i + 1 < bytes.length; i += 2) if (bytes[i] === 0 && bytes[i + 1] === 0) return i;
      return bytes.length;
    }
    for (let i = start; i < bytes.length; i += 1) if (bytes[i] === 0) return i;
    return bytes.length;
  }

  function picture(data, v22) {
    const enc = data[0];
    let mime;
    let p;
    if (v22) {
      const fmt = String.fromCharCode(data[1], data[2], data[3]).toUpperCase();
      mime = fmt === "PNG" ? "image/png" : "image/jpeg";
      p = 4;
    } else {
      const end = terminator(data, 1, 0);
      mime = decode(data.subarray(1, end), 0).toLowerCase() || "image/jpeg";
      if (!mime.includes("/")) mime = "image/" + (mime === "jpg" ? "jpeg" : mime);
      p = end + 1;
    }
    const type = data[p];
    const descEnd = terminator(data, p + 1, enc);
    const start = descEnd + (enc === 1 || enc === 2 ? 2 : 1);
    if (start >= data.length) return null;
    return { type, blob: new Blob([data.slice(start)], { type: mime }) };
  }

  async function read(file) {
    try {
      const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
      if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return {};
      const ver = head[3];
      const flags = head[5];
      const size = syncsafe(head, 6);
      const buf = new Uint8Array(await file.slice(10, 10 + size).arrayBuffer());
      const v22 = ver === 2;
      const idLen = v22 ? 3 : 4;
      const hdrLen = v22 ? 6 : 10;
      let pos = 0;
      if (flags & 0x40 && !v22) pos = ver === 4 ? syncsafe(buf, 0) : uint32(buf, 0) + 4;

      const out = {};
      let cover = null;
      while (pos + hdrLen <= buf.length) {
        const id = String.fromCharCode(...buf.subarray(pos, pos + idLen));
        if (!/^[A-Z0-9]+$/.test(id)) break;
        let fsize;
        if (v22) fsize = (buf[pos + 3] << 16) | (buf[pos + 4] << 8) | buf[pos + 5];
        else if (ver === 4) fsize = syncsafe(buf, pos + 4);
        else fsize = uint32(buf, pos + 4);
        if (fsize <= 0) break;
        const start = pos + hdrLen;
        const end = Math.min(start + fsize, buf.length);
        const data = buf.subarray(start, end);
        pos = end;

        switch (id) {
          case "TIT2": case "TT2": out.title = decode(data.subarray(1), data[0]); break;
          case "TPE1": case "TP1": out.artist = decode(data.subarray(1), data[0]); break;
          case "TPE2": case "TP2": out.albumArtist = decode(data.subarray(1), data[0]); break;
          case "TALB": case "TAL": out.album = decode(data.subarray(1), data[0]); break;
          case "TYER": case "TYE": case "TDRC": {
            const m = decode(data.subarray(1), data[0]).match(/\d{4}/);
            if (m) out.year = parseInt(m[0], 10);
            break;
          }
          case "TCON": case "TCO": out.genre = decode(data.subarray(1), data[0]).replace(/^\(\d+\)/, ""); break;
          case "APIC": case "PIC": {
            const pic = picture(data, v22);
            if (pic && (!cover || pic.type === 3)) cover = pic;
            break;
          }
          default: break;
        }
      }
      if (cover) out.cover = cover.blob;
      return out;
    } catch (err) {
      return {};
    }
  }

  return { read };
})();
