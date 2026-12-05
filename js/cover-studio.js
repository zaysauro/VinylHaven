"use strict";

/* ==========================================================================
   CoverArt — motor de desenho de capas em <canvas>
   CoverStudio — editor visual (modal) que usa o CoverArt
   ========================================================================== */

const CoverArt = (() => {
  const FONTS = {
    display: { family: '"Cinzel", serif', weight: 700, artist: '600' },
    serif: { family: '"Playfair Display", serif', weight: 700, artist: 'italic 400' },
    sans: { family: '"Plus Jakarta Sans", system-ui, sans-serif', weight: 700, artist: '500' },
    mono: { family: '"Courier New", Courier, monospace', weight: 700, artist: '400' },
    impact: { family: 'Impact, Haettenschweiler, "Arial Narrow Bold", "Arial Black", sans-serif', weight: 400, artist: '400' },
  };

  const DEFAULT = {
    bgType: "linear",
    color1: "#d97706",
    color2: "#362213",
    angle: 135,
    frame: false,
    wear: false,
    pattern: "rings",
    patternColor: "#000000",
    patternOpacity: 0.25,
    patternScale: 1,
    imageBlob: null,
    imageZoom: 1,
    imageX: 0,
    imageY: 0,
    imageOpacity: 1,
    imageFilter: "none",
    title: "",
    artist: "",
    font: "display",
    textColor: "#f3e9dd",
    textSize: 1,
    textPos: "bottom",
    textAlign: "left",
    uppercase: false,
    textShadow: true,
    seed: 1,
  };

  const PRESETS = [
    { name: "Jazz Noturno", bgType: "linear", color1: "#2a5298", color2: "#0b1a3a", angle: 135, pattern: "rings", patternColor: "#000000", patternOpacity: 0.3, patternScale: 1, font: "serif", textColor: "#f3e9dd", textPos: "bottom", textAlign: "left", uppercase: false, textShadow: true, frame: false, wear: false },
    { name: "Neon 84", bgType: "linear", color1: "#ff007f", color2: "#3a0ca3", angle: 160, pattern: "sunburst", patternColor: "#ffffff", patternOpacity: 0.12, patternScale: 1, font: "impact", textColor: "#fff7ae", textPos: "center", textAlign: "center", uppercase: true, textShadow: true, frame: false, wear: false },
    { name: "Café Cool", bgType: "solid", color1: "#4a2c11", color2: "#241407", angle: 90, pattern: "stripes", patternColor: "#d97706", patternOpacity: 0.18, patternScale: 1.2, font: "display", textColor: "#ffb74d", textPos: "top", textAlign: "center", uppercase: true, textShadow: false, frame: true, wear: true },
    { name: "Pop Art", bgType: "solid", color1: "#f5d90a", color2: "#f97316", angle: 0, pattern: "circles", patternColor: "#e5484d", patternOpacity: 0.9, patternScale: 1, font: "sans", textColor: "#111111", textPos: "bottom", textAlign: "left", uppercase: true, textShadow: false, frame: false, wear: false },
    { name: "Suíço", bgType: "solid", color1: "#f3e9dd", color2: "#d6c6b4", angle: 0, pattern: "grid", patternColor: "#111111", patternOpacity: 0.12, patternScale: 1, font: "sans", textColor: "#111111", textPos: "top", textAlign: "left", uppercase: false, textShadow: false, frame: false, wear: false },
    { name: "Chuva Lo-Fi", bgType: "radial", color1: "#2d3748", color2: "#06090f", angle: 0, pattern: "waves", patternColor: "#7dd3fc", patternOpacity: 0.22, patternScale: 1, font: "mono", textColor: "#e2e8f0", textPos: "bottom", textAlign: "center", uppercase: false, textShadow: true, frame: false, wear: true },
    { name: "Pôr do Sol", bgType: "linear", color1: "#fb923c", color2: "#7c2d12", angle: 180, pattern: "dots", patternColor: "#000000", patternOpacity: 0.35, patternScale: 1, font: "display", textColor: "#fff1d6", textPos: "center", textAlign: "center", uppercase: true, textShadow: true, frame: false, wear: false },
    { name: "Psicodélico", bgType: "radial", color1: "#f59e0b", color2: "#86198f", angle: 0, pattern: "rings", patternColor: "#ffffff", patternOpacity: 0.28, patternScale: 1.6, font: "impact", textColor: "#ffffff", textPos: "top", textAlign: "center", uppercase: true, textShadow: true, frame: false, wear: false },
    { name: "Filme Antigo", bgType: "solid", color1: "#1c1917", color2: "#000000", angle: 0, pattern: "grain", patternColor: "#ffffff", patternOpacity: 0.5, patternScale: 1, font: "serif", textColor: "#fafaf9", textPos: "bottom", textAlign: "right", uppercase: false, textShadow: true, frame: true, wear: true },
  ];

  const PALETTES = [
    ["#0f766e", "#042f2e"], ["#be123c", "#4c0519"], ["#7c3aed", "#1e1b4b"], ["#ea580c", "#431407"],
    ["#0284c7", "#082f49"], ["#ca8a04", "#422006"], ["#db2777", "#500724"], ["#16a34a", "#052e16"],
    ["#f43f5e", "#fbbf24"], ["#06b6d4", "#7c3aed"], ["#f97316", "#facc15"], ["#64748b", "#0f172a"],
  ];
  const PATTERNS = ["rings", "sunburst", "stripes", "grid", "dots", "waves", "circles", "grain", "none"];

  /* ---------- utilidades ---------- */

  function rng(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const lum = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

  function create(overrides) {
    return Object.assign({}, DEFAULT, overrides || {});
  }

  /** Aceita só as chaves conhecidas, com o tipo certo (usado ao importar backups). */
  function sanitize(input) {
    const out = create();
    if (!input || typeof input !== "object") return out;
    for (const key of Object.keys(DEFAULT)) {
      if (key === "imageBlob") continue;
      const v = input[key];
      const def = DEFAULT[key];
      if (typeof def === "number" && typeof v === "number" && isFinite(v)) out[key] = v;
      else if (typeof def === "boolean" && typeof v === "boolean") out[key] = v;
      else if (typeof def === "string" && typeof v === "string") {
        if (/color|^color\d/i.test(key)) { if (/^#[0-9a-f]{6}$/i.test(v)) out[key] = v; }
        else out[key] = v.slice(0, 80);
      }
    }
    return out;
  }

  function random(base) {
    const r = Math.random;
    const keep = base ? { title: base.title, artist: base.artist, imageBlob: base.imageBlob || null, imageZoom: base.imageZoom || 1, imageX: base.imageX || 0, imageY: base.imageY || 0 } : {};
    const preset = PRESETS[Math.floor(r() * PRESETS.length)];
    const design = create(Object.assign({}, preset, keep));
    delete design.name;
    if (r() < 0.65) {
      const pal = PALETTES[Math.floor(r() * PALETTES.length)];
      design.color1 = pal[0];
      design.color2 = pal[1];
      const dark = lum(hexToRgb(pal[0])) < 150 && lum(hexToRgb(pal[1])) < 150;
      design.textColor = dark ? "#fdf4e7" : "#111111";
      design.patternColor = dark ? (r() < 0.5 ? "#000000" : "#ffffff") : "#111111";
    }
    if (r() < 0.5) design.pattern = PATTERNS[Math.floor(r() * PATTERNS.length)];
    design.bgType = ["linear", "radial", "solid"][Math.floor(r() * 3)];
    design.angle = Math.round(r() * 360);
    design.patternScale = Math.round((0.7 + r() * 1.1) * 100) / 100;
    design.seed = Math.floor(r() * 1e9);
    if (design.imageBlob) design.imageOpacity = 0.85 + r() * 0.15;
    return design;
  }

  /* ---------- imagens (decodificação + filtros com cache) ---------- */

  const imageCache = new WeakMap();

  async function decode(blob) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(blob); } catch (err) { /* fallback abaixo */ }
    }
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Imagem inválida")); };
      img.src = url;
    });
  }

  async function loadImage(blob) {
    if (!blob) return null;
    let entry = imageCache.get(blob);
    if (!entry) {
      const source = await decode(blob);
      const max = 1100;
      const k = Math.min(1, max / Math.max(source.width, source.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(source.width * k));
      c.height = Math.max(1, Math.round(source.height * k));
      c.getContext("2d").drawImage(source, 0, 0, c.width, c.height);
      if (source.close) source.close();
      entry = { base: c, filtered: new Map() };
      imageCache.set(blob, entry);
    }
    return entry;
  }

  function filtered(entry, design) {
    const f = design.imageFilter;
    if (!entry || f === "none") return entry && entry.base;
    const key = f === "duotone" ? `${f}:${design.color1}:${design.color2}` : f;
    if (entry.filtered.has(key)) return entry.filtered.get(key);

    const src = entry.base;
    const c = document.createElement("canvas");
    c.width = src.width;
    c.height = src.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    let lo = [0, 0, 0];
    let hi = [255, 255, 255];
    if (f === "duotone") {
      const a = hexToRgb(design.color1);
      const b = hexToRgb(design.color2);
      [lo, hi] = lum(a) < lum(b) ? [a, b] : [b, a];
    }
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i]; const g = d[i + 1]; const b = d[i + 2];
      if (f === "grayscale") {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        d[i] = d[i + 1] = d[i + 2] = l;
      } else if (f === "sepia") {
        d[i] = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
        d[i + 1] = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
        d[i + 2] = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
      } else if (f === "duotone") {
        const t = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        d[i] = lo[0] + (hi[0] - lo[0]) * t;
        d[i + 1] = lo[1] + (hi[1] - lo[1]) * t;
        d[i + 2] = lo[2] + (hi[2] - lo[2]) * t;
      } else if (f === "faded") {
        d[i] = r * 0.82 + 38;
        d[i + 1] = g * 0.78 + 30;
        d[i + 2] = b * 0.66 + 26;
      }
    }
    ctx.putImageData(img, 0, 0);
    entry.filtered.set(key, c);
    return c;
  }

  /** Geometria da imagem dentro de uma capa de lado S (usada para desenhar e para arrastar). */
  function imageRect(source, design, S) {
    const scale = Math.max(S / source.width, S / source.height) * design.imageZoom;
    const w = source.width * scale;
    const h = source.height * scale;
    const overX = (w - S) / 2;
    const overY = (h - S) / 2;
    return { x: -overX + design.imageX * overX, y: -overY + design.imageY * overY, w, h, overX, overY };
  }

  /* ---------- padrões ---------- */

  let grainTile = null;
  function grain() {
    if (grainTile) return grainTile;
    const c = document.createElement("canvas");
    c.width = c.height = 160;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() < 0.5 ? 0 : 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = Math.random() * 90;
    }
    ctx.putImageData(img, 0, 0);
    grainTile = c;
    return c;
  }

  function drawPattern(ctx, d, S) {
    if (d.pattern === "none" || d.patternOpacity <= 0) return;
    const k = d.patternScale || 1;
    ctx.save();
    ctx.globalAlpha = d.patternOpacity;
    ctx.strokeStyle = d.patternColor;
    ctx.fillStyle = d.patternColor;
    const rand = rng(d.seed || 1);

    switch (d.pattern) {
      case "rings": {
        const step = S * 0.014 * k;
        ctx.lineWidth = Math.max(1, S * 0.0022 * k);
        for (let r = step * 2; r < S * 0.75; r += step) {
          ctx.beginPath();
          ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }
      case "sunburst": {
        const n = Math.max(8, Math.round(36 / k));
        const cx = S / 2; const cy = S * 0.62; const R = S * 1.5;
        for (let i = 0; i < n; i += 2) {
          const a0 = (i / n) * Math.PI * 2;
          const a1 = ((i + 1) / n) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
          ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case "stripes": {
        const w = S * 0.045 * k;
        ctx.translate(S / 2, S / 2);
        ctx.rotate(-Math.PI / 4);
        for (let x = -S; x < S; x += w * 2) ctx.fillRect(x, -S, w, S * 2);
        break;
      }
      case "grid": {
        const step = S * 0.0625 * k;
        ctx.lineWidth = Math.max(1, S * 0.002);
        ctx.beginPath();
        for (let x = step; x < S; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, S); }
        for (let y = step; y < S; y += step) { ctx.moveTo(0, y); ctx.lineTo(S, y); }
        ctx.stroke();
        break;
      }
      case "dots": {
        const step = S * 0.04 * k;
        for (let y = step / 2, row = 0; y < S + step; y += step, row += 1) {
          const radius = step * 0.48 * (0.15 + 0.85 * (y / S));
          for (let x = (row % 2 ? step / 2 : 0); x < S + step; x += step) {
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }
      case "waves": {
        const step = S * 0.05 * k;
        const amp = S * 0.014 * k;
        ctx.lineWidth = Math.max(1, S * 0.003);
        for (let y = step / 2; y < S + amp; y += step) {
          ctx.beginPath();
          for (let x = 0; x <= S; x += S / 80) {
            const yy = y + Math.sin((x / S) * Math.PI * 6 + y * 0.02) * amp;
            if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
          }
          ctx.stroke();
        }
        break;
      }
      case "circles": {
        const n = 4 + Math.floor(rand() * 3);
        for (let i = 0; i < n; i += 1) {
          ctx.globalAlpha = d.patternOpacity * (0.45 + rand() * 0.55);
          ctx.beginPath();
          ctx.arc(rand() * S, rand() * S * 0.75, S * (0.08 + rand() * 0.22) * k, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case "grain": {
        ctx.fillStyle = ctx.createPattern(grain(), "repeat");
        ctx.fillRect(0, 0, S, S);
        break;
      }
      default: break;
    }
    ctx.restore();
  }

  /* ---------- texto ---------- */

  function wrap(ctx, text, maxWidth, maxLines) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width <= maxWidth || !line) line = test;
      else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      const rest = lines.splice(maxLines - 1).join(" ");
      let cut = rest;
      while (cut.length > 1 && ctx.measureText(cut + "…").width > maxWidth) cut = cut.slice(0, -1);
      lines.push(cut === rest ? rest : cut.trimEnd() + "…");
    }
    return lines;
  }

  function drawText(ctx, d, S) {
    const title = (d.uppercase ? (d.title || "").toUpperCase() : d.title || "").trim();
    const artist = (d.uppercase ? (d.artist || "").toUpperCase() : d.artist || "").trim();
    if (!title && !artist) return;

    const font = FONTS[d.font] || FONTS.display;
    const pad = S * 0.08;
    const maxW = S - pad * 2;
    let titleSize = S * 0.085 * d.textSize;
    const titleFont = (size) => `${font.weight} ${size}px ${font.family}`;

    ctx.font = titleFont(titleSize);
    const longest = title.split(/\s+/).reduce((m, w) => Math.max(m, ctx.measureText(w).width), 0);
    if (longest > maxW) { titleSize *= maxW / longest; ctx.font = titleFont(titleSize); }
    const lines = title ? wrap(ctx, title, maxW, 3) : [];
    const lineH = titleSize * 1.08;
    const artistSize = Math.max(S * 0.028, titleSize * 0.46);
    const gap = title && artist ? titleSize * 0.35 : 0;
    const blockH = lines.length * lineH + gap + (artist ? artistSize : 0);

    let y;
    if (d.textPos === "top") y = pad;
    else if (d.textPos === "center") y = (S - blockH) / 2;
    else y = S - pad - blockH;
    const x = d.textAlign === "left" ? pad : d.textAlign === "right" ? S - pad : S / 2;

    ctx.save();
    ctx.textAlign = d.textAlign;
    ctx.textBaseline = "top";
    ctx.fillStyle = d.textColor;
    if (d.textShadow) {
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = S * 0.02;
      ctx.shadowOffsetY = S * 0.006;
    }
    ctx.font = titleFont(titleSize);
    lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineH));
    if (artist) {
      ctx.globalAlpha = 0.85;
      ctx.font = `${font.artist} ${artistSize}px ${font.family}`;
      let a = artist;
      while (a.length > 1 && ctx.measureText(a).width > maxW) a = a.slice(0, -1);
      ctx.fillText(a === artist ? a : a.trimEnd() + "…", x, y + lines.length * lineH + gap);
    }
    ctx.restore();
  }

  /* ---------- render principal ---------- */

  /** Desenho síncrono. `entry` é o resultado de loadImage (ou null). */
  function draw(ctx, d, S, entry) {
    ctx.save();
    ctx.clearRect(0, 0, S, S);

    // fundo
    if (d.bgType === "solid") {
      ctx.fillStyle = d.color1;
    } else if (d.bgType === "radial") {
      const g = ctx.createRadialGradient(S * 0.5, S * 0.42, 0, S * 0.5, S * 0.5, S * 0.75);
      g.addColorStop(0, d.color1);
      g.addColorStop(1, d.color2);
      ctx.fillStyle = g;
    } else {
      const a = ((d.angle - 90) * Math.PI) / 180;
      const dx = Math.cos(a) * S * 0.5;
      const dy = Math.sin(a) * S * 0.5;
      const g = ctx.createLinearGradient(S / 2 - dx, S / 2 - dy, S / 2 + dx, S / 2 + dy);
      g.addColorStop(0, d.color1);
      g.addColorStop(1, d.color2);
      ctx.fillStyle = g;
    }
    ctx.fillRect(0, 0, S, S);

    // imagem
    const img = filtered(entry, d);
    if (img) {
      const r = imageRect(img, d, S);
      ctx.globalAlpha = d.imageOpacity;
      ctx.drawImage(img, r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1;
    }

    drawPattern(ctx, d, S);

    // desgaste
    if (d.wear) {
      const v = ctx.createRadialGradient(S / 2, S / 2, S * 0.35, S / 2, S / 2, S * 0.75);
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(1, "rgba(0,0,0,0.45)");
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = "rgba(255,240,220,0.07)";
      ctx.lineWidth = S * 0.035;
      ctx.beginPath();
      ctx.arc(S / 2, S / 2, S * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = ctx.createPattern(grain(), "repeat");
      ctx.fillRect(0, 0, S, S);
      ctx.restore();
    }

    // moldura
    if (d.frame) {
      ctx.strokeStyle = d.textColor;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = Math.max(1, S * 0.006);
      const m = S * 0.035;
      ctx.strokeRect(m, m, S - m * 2, S - m * 2);
      ctx.lineWidth = Math.max(1, S * 0.002);
      ctx.strokeRect(m * 1.5, m * 1.5, S - m * 3, S - m * 3);
      ctx.globalAlpha = 1;
    }

    drawText(ctx, d, S);
    ctx.restore();
  }

  let fontsReady = null;
  function loadFonts() {
    if (fontsReady) return fontsReady;
    if (!document.fonts || !document.fonts.load) return (fontsReady = Promise.resolve());
    fontsReady = Promise.all([
      document.fonts.load('700 40px "Cinzel"'),
      document.fonts.load('600 40px "Cinzel"'),
      document.fonts.load('700 40px "Playfair Display"'),
      document.fonts.load('italic 400 40px "Playfair Display"'),
      document.fonts.load('700 40px "Plus Jakarta Sans"'),
      document.fonts.load('500 40px "Plus Jakarta Sans"'),
    ]).catch(() => {});
    return fontsReady;
  }

  async function prepare(design) {
    const [entry] = await Promise.all([loadImage(design.imageBlob).catch(() => null), loadFonts()]);
    return entry;
  }

  /** Renderiza em um canvas novo e devolve um Blob. */
  async function toBlob(design, size = 1000, type = "image/jpeg", quality = 0.9) {
    const entry = await prepare(design);
    const c = document.createElement("canvas");
    c.width = c.height = size;
    draw(c.getContext("2d"), design, size, entry);
    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao exportar capa"))), type, quality));
  }

  /** Recorta uma imagem qualquer para um quadrado centralizado. */
  async function squareFromImage(file, size = 1000) {
    const src = await decode(file);
    const side = Math.min(src.width, src.height);
    const c = document.createElement("canvas");
    c.width = c.height = Math.min(size, side);
    c.getContext("2d").drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, c.width, c.height);
    if (src.close) src.close();
    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Imagem inválida"))), "image/jpeg", 0.9));
  }

  /** Reduz uma foto grande antes de guardá-la no design. */
  async function shrinkImage(file, max = 1400) {
    const src = await decode(file);
    const k = Math.min(1, max / Math.max(src.width, src.height));
    if (k === 1 && file.size < 1.5e6) { if (src.close) src.close(); return file; }
    const c = document.createElement("canvas");
    c.width = Math.round(src.width * k);
    c.height = Math.round(src.height * k);
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    if (src.close) src.close();
    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Imagem inválida"))), "image/jpeg", 0.88));
  }

  return { PRESETS, create, sanitize, random, draw, prepare, loadImage, loadFonts, toBlob, squareFromImage, shrinkImage, imageRect, filtered };
})();

/* ==========================================================================
   CoverStudio — controlador do modal
   ========================================================================== */

const CoverStudio = (() => {
  const PREVIEW = 720;
  let dialog; let canvas; let ctx;
  let design = null;
  let entry = null;
  let resolver = null;
  let applied = false;
  let rafId = 0;
  let ready = false;

  const $ = (id) => document.getElementById(id);

  function scheduleRender() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      CoverArt.draw(ctx, design, PREVIEW, entry);
    });
  }

  function fmtOutput(key, value) {
    if (key === "angle") return `${Math.round(value)}°`;
    if (key === "imageZoom" || key === "patternScale" || key === "textSize") return `${Number(value).toFixed(2)}×`;
    return `${Math.round(value * 100)}%`;
  }

  function syncControls() {
    dialog.querySelectorAll("[data-key]").forEach((el) => {
      const key = el.dataset.key;
      const value = design[key];
      if (el.type === "checkbox") el.checked = !!value;
      else el.value = value == null ? "" : value;
      const out = dialog.querySelector(`output[data-for="${key}"]`);
      if (out) out.textContent = fmtOutput(key, value);
    });
    const hasImg = !!design.imageBlob;
    $("studioImageClear").disabled = !hasImg;
    dialog.querySelectorAll('[data-pane="image"] .field').forEach((f) => f.classList.toggle("is-disabled", !hasImg));
    canvas.classList.toggle("can-pan", hasImg);
  }

  function renderPresets() {
    const wrapEl = $("studioPresets");
    wrapEl.innerHTML = "";
    CoverArt.PRESETS.forEach((preset) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-btn";
      btn.title = preset.name;
      btn.setAttribute("aria-label", `Modelo ${preset.name}`);
      const c = document.createElement("canvas");
      c.width = c.height = 120;
      const d = CoverArt.create(Object.assign({}, preset, { title: design.title || "Aa", artist: "", imageBlob: null }));
      CoverArt.draw(c.getContext("2d"), d, 120, null);
      btn.appendChild(c);
      const label = document.createElement("span");
      label.textContent = preset.name;
      btn.appendChild(label);
      btn.addEventListener("click", () => {
        const keep = { title: design.title, artist: design.artist, imageBlob: design.imageBlob, imageZoom: design.imageZoom, imageX: design.imageX, imageY: design.imageY, imageOpacity: design.imageOpacity, imageFilter: design.imageFilter, seed: design.seed };
        design = CoverArt.create(Object.assign({}, preset, keep));
        delete design.name;
        syncControls();
        scheduleRender();
      });
      wrapEl.appendChild(btn);
    });
  }

  async function setImage(blob) {
    design.imageBlob = blob;
    entry = blob ? await CoverArt.loadImage(blob).catch(() => null) : null;
    if (blob && !entry) {
      design.imageBlob = null;
      $("studioImageHint").textContent = "Não consegui ler essa imagem. Tente JPG ou PNG.";
    }
    syncControls();
    scheduleRender();
  }

  function bindOnce() {
    if (ready) return;
    ready = true;
    dialog = $("studioModal");
    canvas = $("studioCanvas");
    canvas.width = canvas.height = PREVIEW;
    ctx = canvas.getContext("2d");

    dialog.querySelectorAll("[data-key]").forEach((el) => {
      const handler = () => {
        const key = el.dataset.key;
        let value = el.type === "checkbox" ? el.checked : el.value;
        if (el.hasAttribute("data-num")) value = parseFloat(value);
        design[key] = value;
        const out = dialog.querySelector(`output[data-for="${key}"]`);
        if (out) out.textContent = fmtOutput(key, value);
        scheduleRender();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });

    dialog.querySelectorAll(".studio-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        dialog.querySelectorAll(".studio-tab").forEach((t) => t.classList.toggle("is-active", t === tab));
        dialog.querySelectorAll(".studio-pane").forEach((p) => p.classList.toggle("is-active", p.dataset.pane === tab.dataset.tab));
      });
    });

    $("studioImageBtn").addEventListener("click", () => $("studioImageInput").click());
    $("studioImageInput").addEventListener("change", async (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = "";
      if (!file) return;
      $("studioImageHint").textContent = "Processando imagem…";
      try {
        const blob = await CoverArt.shrinkImage(file);
        design.imageZoom = 1; design.imageX = 0; design.imageY = 0; design.imageOpacity = 1;
        await setImage(blob);
        $("studioImageHint").textContent = "Arraste a prévia para reposicionar a foto.";
      } catch (err) {
        $("studioImageHint").textContent = "Não consegui ler essa imagem. Tente JPG ou PNG.";
      }
    });
    $("studioImageClear").addEventListener("click", () => setImage(null));

    // arrastar a foto direto na prévia
    let pan = null;
    canvas.addEventListener("pointerdown", (event) => {
      if (!entry) return;
      const img = CoverArt.filtered(entry, design);
      const r = CoverArt.imageRect(img, design, PREVIEW);
      pan = { x: event.clientX, y: event.clientY, ix: design.imageX, iy: design.imageY, r, scale: PREVIEW / canvas.getBoundingClientRect().width };
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("is-panning");
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!pan) return;
      const dx = (event.clientX - pan.x) * pan.scale;
      const dy = (event.clientY - pan.y) * pan.scale;
      design.imageX = pan.r.overX > 0 ? Math.max(-1, Math.min(1, pan.ix + dx / pan.r.overX)) : 0;
      design.imageY = pan.r.overY > 0 ? Math.max(-1, Math.min(1, pan.iy + dy / pan.r.overY)) : 0;
      scheduleRender();
    });
    const endPan = () => { pan = null; canvas.classList.remove("is-panning"); };
    canvas.addEventListener("pointerup", endPan);
    canvas.addEventListener("pointercancel", endPan);
    canvas.addEventListener("wheel", (event) => {
      if (!entry) return;
      event.preventDefault();
      design.imageZoom = Math.max(1, Math.min(3, design.imageZoom - event.deltaY * 0.0015));
      syncControls();
      scheduleRender();
    }, { passive: false });

    $("studioRandomBtn").addEventListener("click", () => {
      const keep = design;
      design = CoverArt.random(keep);
      design.imageFilter = keep.imageFilter;
      syncControls();
      scheduleRender();
    });

    $("studioDownloadBtn").addEventListener("click", async () => {
      const blob = await CoverArt.toBlob(design, 1400, "image/png");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(design.title || "capa").replace(/[^\w\-]+/g, "_")}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });

    $("studioApplyBtn").addEventListener("click", async () => {
      const btn = $("studioApplyBtn");
      btn.disabled = true;
      try {
        const blob = await CoverArt.toBlob(design, 1000);
        applied = true;
        const done = resolver;
        resolver = null;
        dialog.close();
        if (done) done({ blob, design: Object.assign({}, design) });
      } finally {
        btn.disabled = false;
      }
    });

    dialog.querySelectorAll("[data-close-modal]").forEach((b) => b.addEventListener("click", () => dialog.close()));
    dialog.addEventListener("close", () => {
      if (!applied && resolver) { const done = resolver; resolver = null; done(null); }
    });
  }

  /** Abre o estúdio. Resolve com { blob, design } ou null se cancelado. */
  async function open(initial) {
    bindOnce();
    design = CoverArt.create(initial);
    applied = false;
    entry = null;
    syncControls();
    renderPresets();
    CoverArt.draw(ctx, design, PREVIEW, null);
    dialog.showModal();
    const promise = new Promise((resolve) => { resolver = resolve; });
    entry = await CoverArt.prepare(design);
    renderPresets();
    syncControls();
    scheduleRender();
    return promise;
  }

  return { open };
})();
