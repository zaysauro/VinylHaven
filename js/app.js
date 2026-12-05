"use strict";

/* ==========================================================================
   Vinyl Haven — aplicação
   Catálogo, toca-discos (MP3 real + síntese procedural), upload de discos,
   estúdio de capas, arrastar & soltar (mouse e toque), filtros, busca e carrinho.
   ========================================================================== */

/* ------------------------------ Catálogo ------------------------------ */

const STOCK_ALBUMS = [
  { id: "1", title: "Midnight Jazz Cafe", artist: "The Blue Note Trio", year: 1968, genre: "jazz", price: 189.9, coverBg: "linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)", bpm: 75, baseFreq: 220, synthType: "sine", description: "Gravação quente em fita magnética original com notas suaves de sax e piano noturno." },
  { id: "2", title: "Neon Sunset Dreams", artist: "Cyber Nostalgia", year: 1984, genre: "synthwave", price: 215.0, coverBg: "linear-gradient(135deg, #ff007f 0%, #7928ca 100%)", bpm: 110, baseFreq: 146.83, synthType: "sawtooth", description: "Sintetizadores análogos vintage dos anos 80 pulsando em timbres retrô relaxantes." },
  { id: "3", title: "Velvet Afternoon", artist: "Luna & The Groove", year: 1973, genre: "rock", price: 175.5, coverBg: "linear-gradient(135deg, #b79891 0%, #94716b 100%)", bpm: 90, baseFreq: 196.0, synthType: "triangle", description: "Riffs psicodélicos aveludados com órgão Hammond e groove inesquecível." },
  { id: "4", title: "Rainy Day Vinyl", artist: "Lo-Fi Chill Hop Collective", year: 2021, genre: "ambient", price: 159.0, coverBg: "linear-gradient(135deg, #2d3748 0%, #1a202c 100%)", bpm: 68, baseFreq: 130.81, synthType: "sine", description: "Batidas calmas acompanhadas do chiado autêntico de agulha e da chuva suave." },
  { id: "5", title: "Cosmic Harmonies", artist: "Astral Echoes", year: 1979, genre: "synthwave", price: 230.0, coverBg: "linear-gradient(135deg, #0f2027 0%, #203a43 50%, #2c5364 100%)", bpm: 95, baseFreq: 174.61, synthType: "square", description: "Uma jornada espacial sintetizada através de acordes quentes e atmosferas densas." },
  { id: "6", title: "Coffee & Cigarettes", artist: "Miles & Quartet", year: 1962, genre: "jazz", price: 249.9, coverBg: "linear-gradient(135deg, #4a2c11 0%, #241407 100%)", bpm: 80, baseFreq: 164.81, synthType: "sine", description: "O ápice do Cool Jazz acústico, remasterizado diretamente das fitas master." },
].map((a) => Object.assign({ source: "stock" }, a));

const GENRE_LABELS = { jazz: "Jazz", synthwave: "Synthwave", rock: "Rock", ambient: "Lo-Fi", outros: "Outros" };

/* ------------------------------ Helpers ------------------------------ */

const $ = (id) => document.getElementById(id);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * iPhone/iPad: o iOS suspende o Web Audio em segundo plano. Para a música continuar
 * com a tela bloqueada, lá o MP3 toca direto pelo <audio> (sem o filtro de "aquecimento").
 * O volume fica com os botões do aparelho, porque o iOS não deixa a página mudá-lo.
 */
const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
if (IS_IOS) document.documentElement.classList.add("is-ios");

function fmtPrice(value) {
  return "R$ " + value.toFixed(2).replace(".", ",");
}

function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) return "--:--";
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function uid() {
  return "u-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function isAudioFile(file) {
  return !!file && (/^audio\//.test(file.type) || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(file.name));
}

function titleFromFilename(name) {
  return name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\s{2,}/g, " ").trim();
}

/** Áudio silencioso usado para "destravar" o <audio> no primeiro toque (iOS/Safari). */
function silentWavUrl() {
  const rate = 8000;
  const samples = rate / 2; // 0,5 s
  const buf = new ArrayBuffer(44 + samples);
  const v = new DataView(buf);
  const str = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + samples, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, "data"); v.setUint32(40, samples, true);
  new Uint8Array(buf, 44).fill(128);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

/**
 * Copia um File para um Blob em memória antes de gravar no IndexedDB.
 * O Safari pode perder o acesso a Files guardados direto ("WebKitBlobResource error").
 */
async function materialize(blob, fallbackType) {
  if (!blob || !(typeof File !== "undefined" && blob instanceof File)) return blob;
  return new Blob([await blob.arrayBuffer()], { type: blob.type || fallbackType || "" });
}

function fmtSize(bytes) {
  if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1).replace(".", ",") + " GB";
  return Math.max(0.1, bytes / 1048576).toFixed(1).replace(".", ",") + " MB";
}

function probeDuration(blob) {
  return new Promise((resolve) => {
    const a = document.createElement("audio");
    const url = URL.createObjectURL(blob);
    const done = (v) => { URL.revokeObjectURL(url); a.removeAttribute("src"); resolve(v); };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => done(-1);
    setTimeout(() => done(0), 5000);
    a.src = url;
  });
}

const ICONS = {
  plus: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>',
  x: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>',
  disc: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="3"></circle></svg>',
  edit: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>',
  trash: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
  upload: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path d="m17 8-5-5-5 5"></path><path d="M12 3v12"></path></svg>',
  play: '<path d="M8 5v14l11-7z"></path>',
  pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z"></path>',
};

/* ------------------------------ Áudio ------------------------------ */

class TurntableAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.crackleGain = null;
    this.mediaNode = null;
    this.media = new Audio();
    this.media.preload = "auto";
    this.media.preservesPitch = false;
    this.media.mozPreservesPitch = false;
    this.media.webkitPreservesPitch = false;
    this.album = null;
    this.mode = null; // "mp3" | "synth"
    this.playing = false;
    this.rpm = 33;
    this.volume = 0.7;
    this.synthTimer = null;
    this.nextNoteTime = 0;
    this.synthStep = 0;
    this.synthElapsed = 0;
    this.synthStartedAt = 0;
    this.rateAnim = 0;
    this.onEnded = null;
    this.onError = null;
    this.unlocked = false;
    this.unlocking = false;
    this.silentUrl = null;

    this.media.addEventListener("ended", () => {
      if (this.isPriming()) return;
      this.playing = false;
      this.setCrackle(0);
      if (this.onEnded) this.onEnded();
    });
    this.media.addEventListener("error", () => {
      if (this.isPriming()) return;
      if (this.mode === "mp3" && this.media.src && this.onError) this.onError("Não foi possível tocar esse arquivo de áudio.");
    });
  }

  get baseRate() { return this.rpm / 33; }

  isPriming() { return !!this.silentUrl && this.media.src === this.silentUrl; }

  /**
   * Chamado dentro de um gesto do usuário (toque, clique, tecla).
   * iOS/Safari só liberam áudio iniciado num gesto; depois disso o mesmo
   * elemento e o AudioContext ficam liberados para tocar a partir de qualquer código.
   */
  unlock() {
    this.ensure();
    if (this.unlocked || this.unlocking) return;
    if (this.media.getAttribute("src")) return; // já tem disco: o play dentro do gesto libera
    this.unlocking = true;
    this.silentUrl = this.silentUrl || silentWavUrl();
    this.media.src = this.silentUrl;
    const finish = (ok) => {
      this.unlocking = false;
      if (ok) this.unlocked = true;
      if (!this.isPriming()) return;
      this.media.pause();
      this.media.removeAttribute("src");
      this.media.load();
    };
    try {
      const p = this.media.play();
      if (p && p.then) p.then(() => finish(true), () => finish(false));
      else finish(true);
    } catch (err) { finish(false); }
  }

  ensure() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      // iOS 17+: toca mesmo com a chave de silencioso ligada, como um app de música
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (err) { /* não suportado */ }
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);

      // cadeia "quente" para o MP3: leve corte de agudos + realce de graves
      const warmth = this.ctx.createBiquadFilter();
      warmth.type = "lowshelf";
      warmth.frequency.value = 180;
      warmth.gain.value = 2.5;
      const air = this.ctx.createBiquadFilter();
      air.type = "highshelf";
      air.frequency.value = 9000;
      air.gain.value = -3;
      warmth.connect(air);
      air.connect(this.master);
      try {
        if (IS_IOS) throw new Error("iOS: MP3 direto pelo <audio>");
        this.mediaNode = this.ctx.createMediaElementSource(this.media);
        this.mediaNode.connect(warmth);
        this.media.volume = 1;
      } catch (err) {
        this.mediaNode = null; // segue tocando direto pelo elemento <audio>
      }

      // chiado de agulha contínuo, com ganho controlado
      const size = Math.floor(this.ctx.sampleRate * 2);
      const buffer = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < size; i += 1) {
        const pop = Math.random() < 0.0015 ? (Math.random() * 2 - 1) * 0.5 : 0;
        data[i] = (Math.random() * 2 - 1) * 0.012 + pop;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 1400;
      band.Q.value = 0.9;
      this.crackleGain = this.ctx.createGain();
      this.crackleGain.gain.value = 0;
      noise.connect(band);
      band.connect(this.crackleGain);
      this.crackleGain.connect(this.master);
      noise.start();
    }
    // "interrupted" acontece no iOS após ligação/alarme
    if (this.ctx.state !== "running" && this.ctx.state !== "closed") this.ctx.resume().catch(() => {});
  }

  setCrackle(level) {
    if (!this.crackleGain || !this.ctx) return;
    this.crackleGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.15);
  }

  load(album) {
    this.stopSynth();
    cancelAnimationFrame(this.rateAnim);
    this.media.pause();
    this.playing = false;
    this.album = album;
    this.mode = album.source === "user" ? "mp3" : "synth";
    this.synthElapsed = 0;
    if (this.mode === "mp3") {
      if (this.media.src !== album.audioUrl) this.media.src = album.audioUrl;
      try { this.media.currentTime = 0; } catch (err) { /* metadados ainda não carregados */ }
    } else {
      this.media.removeAttribute("src");
      this.media.load();
    }
  }

  unload() {
    this.stopSynth();
    cancelAnimationFrame(this.rateAnim);
    this.media.pause();
    this.media.removeAttribute("src");
    this.media.load();
    this.playing = false;
    this.album = null;
    this.mode = null;
    this.synthElapsed = 0;
    this.setCrackle(0);
  }

  /** Anima a velocidade do MP3 (efeito de motor acelerando/freando). */
  rampRate(to, ms, done) {
    cancelAnimationFrame(this.rateAnim);
    const from = this.media.playbackRate || to;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - t, 3);
      try { this.media.playbackRate = Math.max(0.25, from + (to - from) * e); } catch (err) { /* ignorar */ }
      if (t < 1) this.rateAnim = requestAnimationFrame(step);
      else if (done) done();
    };
    this.rateAnim = requestAnimationFrame(step);
  }

  async play() {
    if (!this.album) return false;
    this.ensure();
    this.playing = true;
    this.setCrackle(this.mode === "mp3" ? 0.06 : 0.13);
    if (this.mode === "mp3") {
      const spinUp = !reducedMotion;
      try { this.media.playbackRate = spinUp ? this.baseRate * 0.55 : this.baseRate; } catch (err) { /* ignorar */ }
      try {
        await this.media.play();
        this.unlocked = true;
      } catch (err) {
        this.playing = false;
        this.setCrackle(0);
        if (err && err.name !== "AbortError" && this.onError) this.onError("O navegador bloqueou a reprodução. Clique em tocar novamente.");
        return false;
      }
      if (spinUp && this.playing) this.rampRate(this.baseRate, 700);
    } else {
      this.startSynth();
    }
    return true;
  }

  pause() {
    this.playing = false;
    this.setCrackle(0);
    if (this.mode === "mp3") {
      if (reducedMotion || this.media.paused) { this.media.pause(); return; }
      this.rampRate(this.baseRate * 0.3, 450, () => { if (!this.playing) this.media.pause(); });
    } else {
      this.stopSynth();
    }
  }

  setRPM(rpm) {
    this.rpm = rpm;
    if (this.mode === "mp3" && this.playing) this.rampRate(this.baseRate, 400);
    if (this.mode === "synth" && this.playing) {
      this.synthElapsed = this.position;
      this.synthStartedAt = this.ctx.currentTime;
    }
  }

  setVolume(value) {
    this.volume = value;
    if (this.master) this.master.gain.setTargetAtTime(value, this.ctx.currentTime, 0.04);
    if (!this.mediaNode) this.media.volume = value;
  }

  seek(seconds) {
    if (this.mode !== "mp3" || !isFinite(this.duration)) return;
    this.media.currentTime = clamp(seconds, 0, this.duration - 0.05);
  }

  get duration() {
    if (this.mode === "mp3") return this.media.duration || (this.album && this.album.duration) || NaN;
    return NaN;
  }

  get position() {
    if (this.mode === "mp3") return this.media.currentTime || 0;
    if (this.playing && this.ctx) return this.synthElapsed + (this.ctx.currentTime - this.synthStartedAt) * this.baseRate;
    return this.synthElapsed;
  }

  /* ----- síntese procedural para os discos da loja (agendamento com lookahead) ----- */

  startSynth() {
    if (!this.ctx) return;
    this.stopSynth();
    this.synthStartedAt = this.ctx.currentTime;
    this.nextNoteTime = this.ctx.currentTime + 0.06;
    this.synthTimer = window.setInterval(() => this.scheduleSynth(), 25);
    this.scheduleSynth();
  }

  stopSynth() {
    if (this.synthTimer) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
      if (this.ctx) this.synthElapsed += (this.ctx.currentTime - this.synthStartedAt) * this.baseRate;
    }
  }

  scheduleSynth() {
    const album = this.album;
    if (!album || !this.playing) return;
    const speed = this.baseRate;
    const beat = 60 / album.bpm / speed;
    const scale = [1, 1.125, 1.25, 1.5, 1.667, 2];
    while (this.nextNoteTime < this.ctx.currentTime + 0.15) {
      const step = this.synthStep;
      const pick = scale[(step * 7 + Math.floor(Math.random() * 3)) % scale.length];
      this.note(album.baseFreq * speed * pick, album.synthType, this.nextNoteTime, beat * 1.1, 0.2);
      if (step % 4 === 0) this.note(album.baseFreq * speed * 0.5, "sine", this.nextNoteTime, beat * 3.5, 0.22);
      this.nextNoteTime += beat;
      this.synthStep += 1;
    }
  }

  note(freq, type, t, dur, peak) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    lfo.frequency.value = 0.45 * this.baseRate;
    lfoGain.gain.value = freq * 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(280, t + dur);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);

    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);
    osc.onended = () => { osc.disconnect(); lfo.disconnect(); lfoGain.disconnect(); filter.disconnect(); gain.disconnect(); };
  }

  scratch() {
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.35);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 6;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(2200, t + 0.12);
    bp.frequency.exponentialRampToValueAtTime(400, t + 0.3);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.9, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.33);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(t);
    src.onended = () => { src.disconnect(); bp.disconnect(); g.disconnect(); };

    if (this.mode === "mp3" && this.playing) {
      const base = this.baseRate;
      this.rampRate(base * 1.9, 110, () => this.rampRate(base * 0.4, 130, () => this.rampRate(base, 220)));
    }
  }
}

const audio = new TurntableAudio();

/* ------------------------------ Estado ------------------------------ */

const state = {
  cart: [],
  userDiscs: [],
  activeAlbum: null,
  isPlaying: false,
  filter: "all",
  query: "",
  persistent: true,
};

const allAlbums = () => [...state.userDiscs, ...STOCK_ALBUMS];
const findAlbum = (id) => allAlbums().find((a) => a.id === id);

function coverCss(album) {
  return album.coverUrl ? `url("${album.coverUrl}") center / cover no-repeat` : album.coverBg;
}

function hydrateDisc(disc) {
  disc.source = "user";
  if (disc.coverBlob && !disc.coverUrl) disc.coverUrl = URL.createObjectURL(disc.coverBlob);
  if (disc.audioBlob && !disc.audioUrl) disc.audioUrl = URL.createObjectURL(disc.audioBlob);
  return disc;
}

function toRecord(disc) {
  const { id, title, artist, year, genre, description, duration, audioBlob, audioName, coverBlob, coverDesign, createdAt } = disc;
  return { id, title, artist, year, genre, description, duration, audioBlob, audioName, coverBlob, coverDesign, createdAt };
}

/* ------------------------------ Render catálogo ------------------------------ */

function createUploadCard() {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "album-card upload-card";
  card.innerHTML = `
    <span class="upload-card-disc">${ICONS.upload}</span>
    <span class="upload-card-title">Subir seu disco</span>
    <span class="upload-card-sub">Envie um MP3, crie a capa e toque no prato. Também dá para soltar o arquivo aqui.</span>
  `;
  card.addEventListener("click", () => openDiscModal());
  card.addEventListener("dragover", (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    card.classList.add("is-over");
  });
  card.addEventListener("dragleave", () => card.classList.remove("is-over"));
  card.addEventListener("drop", (event) => {
    card.classList.remove("is-over");
    const file = [...event.dataTransfer.files].find(isAudioFile);
    if (!file) return;
    event.preventDefault();
    event.stopPropagation();
    openDiscModal(null, file);
  });
  return card;
}

function createAlbumCard(album) {
  const mine = album.source === "user";
  const card = document.createElement("article");
  card.className = "album-card" + (mine ? " is-mine" : "");
  card.draggable = true;
  card.dataset.id = album.id;

  const genre = GENRE_LABELS[album.genre] || album.genre;
  const foot = mine
    ? `<div class="album-price"><small>Duração</small>${album.duration > 0 ? fmtTime(album.duration) : "—"}</div>
       <div class="album-actions">
         <button class="icon-btn" type="button" data-act="play" title="Tocar no toca-discos" aria-label="Tocar ${escapeHtml(album.title)}">${ICONS.disc}</button>
         <button class="icon-btn" type="button" data-act="edit" title="Editar disco e capa" aria-label="Editar ${escapeHtml(album.title)}">${ICONS.edit}</button>
         <button class="icon-btn danger" type="button" data-act="delete" title="Excluir disco" aria-label="Excluir ${escapeHtml(album.title)}">${ICONS.trash}</button>
       </div>`
    : `<div class="album-price"><small>Preço</small>${fmtPrice(album.price)}</div>
       <div class="album-actions">
         <button class="icon-btn" type="button" data-act="play" title="Tocar no toca-discos" aria-label="Tocar ${escapeHtml(album.title)}">${ICONS.disc}</button>
         <button class="icon-btn add-to-cart" type="button" data-act="cart" title="Adicionar ao carrinho" aria-label="Adicionar ${escapeHtml(album.title)} ao carrinho">${ICONS.plus}</button>
       </div>`;

  card.innerHTML = `
    <div class="album-cover">
      <div class="cover-vinyl"><span class="cover-vinyl-label" style="background:${escapeHtml(coverCss(album))}"></span></div>
      <div class="cover-art" style="background:${escapeHtml(coverCss(album))}"></div>
      ${mine ? "" : '<div class="cover-sheen"></div>'}
      <div class="album-cover-badges">
        ${album.year ? `<span class="album-badge year">${escapeHtml(album.year)}</span>` : "<span></span>"}
        <span class="album-badge">${mine ? "MP3 · " : ""}${escapeHtml(genre)}</span>
      </div>
      <span class="now-playing-bars" aria-hidden="true"><i></i><i></i><i></i></span>
    </div>
    <div class="album-info">
      <h3>${escapeHtml(album.title)}</h3>
      <p class="artist">${escapeHtml(album.artist)}</p>
      <p class="desc">${escapeHtml(album.description || (mine ? "Disco da sua coleção." : ""))}</p>
      <div class="album-foot">${foot}</div>
    </div>
  `;
  return card;
}

function renderAlbums() {
  const grid = $("albumsGrid");
  const q = state.query.trim().toLowerCase();

  const filtered = allAlbums().filter((album) => {
    const matchesGenre = state.filter === "all" || (state.filter === "mine" ? album.source === "user" : album.genre === state.filter);
    const matchesQuery = !q || [album.title, album.artist, GENRE_LABELS[album.genre] || album.genre].some((t) => String(t).toLowerCase().includes(q));
    return matchesGenre && matchesQuery;
  });

  const frag = document.createDocumentFragment();
  if (!q && (state.filter === "all" || state.filter === "mine")) frag.appendChild(createUploadCard());
  for (const album of filtered) frag.appendChild(createAlbumCard(album));

  if (filtered.length === 0 && q) {
    const empty = document.createElement("div");
    empty.className = "albums-empty";
    empty.innerHTML = "<p>Nenhum vinil encontrado nessa busca.</p>";
    frag.appendChild(empty);
  } else if (filtered.length === 0 && state.filter !== "mine" && state.filter !== "all") {
    const empty = document.createElement("div");
    empty.className = "albums-empty";
    empty.innerHTML = "<p>Nenhum disco nesse gênero ainda.</p>";
    frag.appendChild(empty);
  }

  grid.replaceChildren(frag);
  markPlayingCard();
}

function markPlayingCard() {
  const id = state.activeAlbum && state.activeAlbum.id;
  document.querySelectorAll(".album-card[data-id]").forEach((card) => {
    card.classList.toggle("is-playing", card.dataset.id === id);
    card.classList.toggle("is-spinning", card.dataset.id === id && state.isPlaying);
  });
}

// delegação de eventos: um listener para a grade inteira
$("albumsGrid").addEventListener("click", (event) => {
  const btn = event.target.closest("[data-act]");
  if (!btn) return;
  const id = btn.closest(".album-card").dataset.id;
  const act = btn.dataset.act;
  if (act === "play") loadAlbumToTurntable(id);
  else if (act === "cart") addToCart(id);
  else if (act === "edit") openDiscModal(findAlbum(id));
  else if (act === "delete") deleteDisc(id);
});

$("albumsGrid").addEventListener("dragstart", (event) => {
  const card = event.target.closest && event.target.closest(".album-card[data-id]");
  if (!card) return;
  event.dataTransfer.setData("text/vinyl-id", card.dataset.id);
  event.dataTransfer.setData("text/plain", card.dataset.id);
  event.dataTransfer.effectAllowed = "copyMove";
  card.classList.add("dragging");
  dropZone.classList.add("is-target");
});
$("albumsGrid").addEventListener("dragend", (event) => {
  const card = event.target.closest && event.target.closest(".album-card");
  if (card) card.classList.remove("dragging");
  dropZone.classList.remove("is-target", "is-over");
});

/* ------------------------------ Toca-Discos: visual ------------------------------ */

const dom = {
  disc: $("turntableVinyl"),
  arm: $("tonearm"),
  label: $("vinylCenterLabel"),
  labelArt: $("vinylLabelArt"),
  seek: $("seekSlider"),
  timeCur: $("timeCurrent"),
  timeTot: $("timeTotal"),
};

const ARM_REST = -9;
const ARM_START = 1.5;
const ARM_END = 13;

const visual = { angle: 0, vel: 0, arm: ARM_REST, running: false, last: 0, seeking: false, shownSec: -1, shownTot: "" };

function frame(now) {
  const dt = Math.min(0.05, (now - visual.last) / 1000 || 0.016);
  visual.last = now;

  const targetVel = state.isPlaying ? audio.rpm * 6 : 0; // graus/s
  const k = state.isPlaying ? 3.2 : 1.6; // acelera rápido, freia devagar como um prato real
  visual.vel += (targetVel - visual.vel) * (1 - Math.exp(-dt * k));
  if (Math.abs(visual.vel) < 0.5 && !state.isPlaying) visual.vel = 0;
  visual.angle = (visual.angle + visual.vel * dt) % 360;
  dom.disc.style.transform = `rotate(${visual.angle.toFixed(2)}deg)`;

  // braço: repousa fora do disco, ou acompanha a posição da faixa
  const dur = audio.duration;
  const pos = audio.position;
  let progress = 0;
  if (isFinite(dur) && dur > 0) progress = clamp(pos / dur, 0, 1);
  else if (state.activeAlbum) progress = (pos % 240) / 240;
  const armTarget = state.isPlaying ? ARM_START + (ARM_END - ARM_START) * progress : ARM_REST;
  visual.arm += (armTarget - visual.arm) * (1 - Math.exp(-dt * 2.6));
  dom.arm.style.transform = `rotate(${visual.arm.toFixed(2)}deg)`;

  // barra de progresso (só toca no DOM quando o segundo muda)
  if (!visual.seeking) {
    const sec = Math.floor(pos);
    if (sec !== visual.shownSec) {
      visual.shownSec = sec;
      dom.timeCur.textContent = fmtTime(pos);
    }
    if (isFinite(dur) && dur > 0) dom.seek.value = String(Math.round(progress * 1000));
  }
  const tot = isFinite(dur) && dur > 0 ? fmtTime(dur) : state.activeAlbum ? "AO VIVO" : "--:--";
  if (tot !== visual.shownTot) {
    visual.shownTot = tot;
    dom.timeTot.textContent = tot;
    dom.seek.disabled = !(isFinite(dur) && dur > 0);
  }

  const settled = !state.isPlaying && visual.vel === 0 && Math.abs(visual.arm - armTarget) < 0.05;
  if (settled) { visual.running = false; return; }
  requestAnimationFrame(frame);
}

function kick() {
  if (visual.running) return;
  visual.running = true;
  visual.last = performance.now();
  requestAnimationFrame(frame);
}

function setPlayButton(playing) {
  $("playText").textContent = playing ? "PAUSAR" : "TOCAR";
  $("playPauseBtn").querySelector("svg").innerHTML = playing ? ICONS.pause : ICONS.play;
  $("playPauseBtn").setAttribute("aria-pressed", String(playing));
}

function updateLabel(album) {
  dom.label.classList.add("is-swapping");
  window.setTimeout(() => {
    if (album) {
      dom.labelArt.style.background = coverCss(album);
      dom.label.classList.toggle("has-art", !!album.coverUrl);
      $("nowPlayingTitle").textContent = album.title;
      $("nowPlayingArtist").textContent = album.artist;
      dom.label.classList.remove("is-empty");
    } else {
      dom.label.classList.add("is-empty");
      dom.labelArt.style.background = "";
      dom.label.classList.remove("has-art");
      $("nowPlayingTitle").textContent = "Nenhum Disco";
      $("nowPlayingArtist").textContent = "Selecione um álbum";
    }
    dom.label.classList.remove("is-swapping");
  }, 180);
}

function updateStatus() {
  const album = state.activeAlbum;
  $("dropPrompt").classList.toggle("is-hidden", !!album);
  $("powerLed").classList.toggle("is-on", state.isPlaying);
  $("labelMeta").textContent = `${album && album.source === "user" ? "MP3" : "STEREO"} · ${audio.rpm} RPM`;
  setPlayButton(state.isPlaying);
  if (!album) {
    $("statusDisplay").textContent = "PRONTO";
    return;
  }
  $("statusDisplay").textContent = state.isPlaying ? "TOCANDO" : "PAUSADO";
  const kind = album.source === "user" ? "MP3" : "Sintetizador";
  $("audioStatusText").textContent = state.isPlaying ? `${kind} · ${album.title} — ${album.artist}` : `${kind} pausado · ${album.title}`;
  markPlayingCard();
  updateMediaSession();
}

/* ------------------------------ Toca-Discos: controle ------------------------------ */

async function playTurntable() {
  if (!state.activeAlbum) return;
  state.isPlaying = true;
  updateStatus();
  kick();
  const ok = await audio.play();
  if (!ok) {
    state.isPlaying = false;
    updateStatus();
  }
}

function pauseTurntable() {
  state.isPlaying = false;
  audio.pause();
  updateStatus();
  kick();
}

function loadAlbumToTurntable(albumId, autoplay = true) {
  const album = findAlbum(albumId);
  if (!album) return;
  if (state.activeAlbum && state.activeAlbum.id === album.id) {
    if (!state.isPlaying && autoplay) playTurntable();
    return;
  }
  if (album.source === "user" && !album.audioUrl) {
    showToast("Esse disco não tem áudio salvo. Edite e envie o MP3 de novo.", true);
    return;
  }
  state.activeAlbum = album;
  state.isPlaying = false;
  audio.load(album);
  updateLabel(album);
  visual.shownSec = -1;
  if (autoplay) playTurntable();
  else updateStatus();
  if (window.innerWidth < 1024) $("turntable").scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
}

audio.onEnded = () => {
  state.isPlaying = false;
  updateStatus();
  $("statusDisplay").textContent = "FIM DO LADO A";
  kick();
};
audio.onError = (msg) => {
  state.isPlaying = false;
  updateStatus();
  showToast(msg, true);
};

$("playPauseBtn").addEventListener("click", () => {
  if (!state.activeAlbum) {
    const first = allAlbums()[0];
    if (first) loadAlbumToTurntable(first.id);
    return;
  }
  if (state.isPlaying) pauseTurntable();
  else playTurntable();
});

function setRPM(rpm) {
  $("rpm33").classList.toggle("is-active", rpm === 33);
  $("rpm45").classList.toggle("is-active", rpm === 45);
  audio.setRPM(rpm);
  updateStatus();
}
$("rpm33").addEventListener("click", () => setRPM(33));
$("rpm45").addEventListener("click", () => setRPM(45));

$("volumeSlider").addEventListener("input", (event) => audio.setVolume(parseFloat(event.target.value)));
$("scratchBtn").addEventListener("click", () => audio.scratch());

dom.seek.addEventListener("input", () => {
  visual.seeking = true;
  const dur = audio.duration;
  if (isFinite(dur)) dom.timeCur.textContent = fmtTime((dom.seek.value / 1000) * dur);
});
dom.seek.addEventListener("change", () => {
  const dur = audio.duration;
  if (isFinite(dur)) audio.seek((dom.seek.value / 1000) * dur);
  visual.seeking = false;
  visual.shownSec = -1;
  kick();
});

document.addEventListener("keydown", (event) => {
  if (event.target.closest("input, textarea, select, [contenteditable], dialog[open]")) return;
  if (document.querySelector("dialog[open]")) return;
  if (event.code === "Space") {
    event.preventDefault();
    $("playPauseBtn").click();
  } else if ((event.key === "ArrowRight" || event.key === "ArrowLeft") && audio.mode === "mp3") {
    event.preventDefault();
    audio.seek(audio.position + (event.key === "ArrowRight" ? 5 : -5));
    kick();
  }
});

/* ------------------------------ Media Session (tela de bloqueio / teclas de mídia) ------------------------------ */

/** Capa pequena (data URL) para a notificação do Android. Fica em cache por disco. */
const artworkCache = new Map();
function albumArtwork(album) {
  if (artworkCache.has(album.id)) return Promise.resolve(artworkCache.get(album.id));
  return new Promise((resolve) => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    const finish = () => {
      let url = "";
      try { url = c.toDataURL("image/jpeg", 0.85); } catch (err) { /* sem capa */ }
      artworkCache.set(album.id, url);
      resolve(url);
    };
    if (album.coverUrl) {
      const img = new Image();
      img.onload = () => { ctx.drawImage(img, 0, 0, 256, 256); finish(); };
      img.onerror = finish;
      img.src = album.coverUrl;
    } else {
      const colors = (album.coverBg || "").match(/#[0-9a-f]{6}/gi) || ["#d97706", "#362213"];
      const g = ctx.createLinearGradient(0, 0, 256, 256);
      colors.forEach((col, i) => g.addColorStop(colors.length > 1 ? i / (colors.length - 1) : 0, col));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      finish();
    }
  });
}

let nowPlayingTimer = 0;
/** Conta ao app nativo o que está tocando (notificação e tela de bloqueio no Android). */
function sendNowPlaying() {
  if (!Native.hasNowPlaying) return;
  clearTimeout(nowPlayingTimer);
  nowPlayingTimer = setTimeout(async () => {
    const a = state.activeAlbum;
    if (!a) { Native.nowPlaying({ state: "none" }); return; }
    const dur = audio.duration;
    Native.nowPlaying({
      state: state.isPlaying ? "playing" : "paused",
      id: a.id,
      title: a.title,
      artist: a.artist,
      position: audio.position,
      duration: isFinite(dur) ? dur : 0,
      rate: audio.mode === "mp3" ? audio.baseRate : 1,
      seekable: audio.mode === "mp3",
      artwork: await albumArtwork(a),
    });
  }, 60);
}

/** Comandos vindos do app nativo (notificação, fone de ouvido, tela de bloqueio). */
window.vinylHavenMedia = (action, value) => {
  if (action === "play") { if (!state.isPlaying) playTurntable(); }
  else if (action === "pause" || action === "stop") { if (state.isPlaying) pauseTurntable(); }
  else if (action === "toggle") $("playPauseBtn").click();
  else if (action === "seek") { audio.seek(Number(value) || 0); kick(); sendNowPlaying(); }
  else if (action === "skip") { audio.seek(audio.position + (Number(value) || 0)); kick(); sendNowPlaying(); }
  return true;
};

/** Arquivo aberto em outro app ("Abrir com Vinyl Haven"): MP3 vira disco novo, .vinylhaven é importado. */
window.vinylHavenOpenFile = async (url, name, mime) => {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const blob = await res.blob();
    const file = new File([blob], name || "arquivo", { type: mime || blob.type || "" });
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    if (isBackupFile(file) || !isAudioFile(file)) {
      const head = new TextDecoder().decode(new Uint8Array(await file.slice(0, 8).arrayBuffer()));
      if (head === BACKUP_MAGIC) { importCollection(file); return true; }
      if (!isAudioFile(file)) { showToast("Esse arquivo não é um áudio nem um backup do Vinyl Haven.", true); return false; }
    }
    openDiscModal(null, file);
    return true;
  } catch (err) {
    showToast("Não consegui abrir o arquivo recebido.", true);
    return false;
  }
};

function updateMediaSession() {
  sendNowPlaying();
  if (!("mediaSession" in navigator) || !state.activeAlbum) return;
  const a = state.activeAlbum;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: a.title,
      artist: a.artist,
      album: "Vinyl Haven",
      artwork: a.coverUrl ? [{ src: a.coverUrl, sizes: "1000x1000", type: "image/jpeg" }] : [],
    });
    navigator.mediaSession.playbackState = state.isPlaying ? "playing" : "paused";
  } catch (err) { /* ignorar */ }
}

if ("mediaSession" in navigator) {
  const set = (action, fn) => { try { navigator.mediaSession.setActionHandler(action, fn); } catch (err) { /* não suportado */ } };
  set("play", () => playTurntable());
  set("pause", () => pauseTurntable());
  set("seekto", (d) => { audio.seek(d.seekTime); kick(); });
  set("seekbackward", () => { audio.seek(audio.position - 10); kick(); });
  set("seekforward", () => { audio.seek(audio.position + 10); kick(); });
}

/* ------------------------------ Arrastar & soltar (mouse + arquivos) ------------------------------ */

const dropZone = $("turntableDropZone");

dropZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  dropZone.classList.add("is-over");
});
dropZone.addEventListener("dragleave", (event) => {
  if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove("is-over");
});
dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  event.stopPropagation();
  dropZone.classList.remove("is-over", "is-target");
  const file = [...(event.dataTransfer.files || [])].find(isAudioFile);
  if (file) { openDiscModal(null, file); return; }
  if (event.dataTransfer.files && event.dataTransfer.files.length) {
    showToast("Esse arquivo não parece ser de áudio. Use MP3, M4A, OGG, WAV ou FLAC.", true);
    return;
  }
  const albumId = event.dataTransfer.getData("text/vinyl-id") || event.dataTransfer.getData("text/plain");
  if (albumId) loadAlbumToTurntable(albumId);
});

// evita que soltar um arquivo fora da área abra o MP3 numa aba nova
window.addEventListener("dragover", (event) => { if (event.dataTransfer && event.dataTransfer.types.includes("Files")) event.preventDefault(); });
window.addEventListener("drop", (event) => {
  if (!event.dataTransfer || !event.dataTransfer.files.length) return;
  event.preventDefault();
  if (document.querySelector("dialog[open]")) return;
  const files = [...event.dataTransfer.files];
  const backup = files.find(isBackupFile);
  if (backup) { importCollection(backup); return; }
  const file = files.find(isAudioFile);
  if (file) openDiscModal(null, file);
});

/* ------------------------------ Arrastar no toque (celular/tablet) ------------------------------ */

(() => {
  let pending = null;
  let drag = null;

  function cleanup() {
    if (pending) clearTimeout(pending.timer);
    pending = null;
    if (drag) {
      drag.ghost.remove();
      drag.card.classList.remove("dragging");
      dropZone.classList.remove("is-over", "is-target");
      drag = null;
    }
  }

  function overDrop(x, y) {
    const r = dropZone.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  $("albumsGrid").addEventListener("touchstart", (event) => {
    const cover = event.target.closest(".album-card[data-id] .album-cover");
    if (!cover || event.touches.length > 1) return;
    const t = event.touches[0];
    const card = cover.closest(".album-card");
    pending = {
      x: t.clientX, y: t.clientY, card,
      timer: setTimeout(() => {
        const rect = cover.getBoundingClientRect();
        const ghost = document.createElement("div");
        ghost.className = "drag-ghost";
        ghost.style.background = coverCss(findAlbum(card.dataset.id));
        ghost.style.width = ghost.style.height = Math.min(140, rect.width) + "px";
        document.body.appendChild(ghost);
        drag = { card, ghost, size: Math.min(140, rect.width) };
        card.classList.add("dragging");
        dropZone.classList.add("is-target");
        moveGhost(pending.x, pending.y);
        if (navigator.vibrate) navigator.vibrate(12);
      }, 260),
    };
  }, { passive: true });

  function moveGhost(x, y) {
    if (!drag) return;
    drag.ghost.style.transform = `translate3d(${x - drag.size / 2}px, ${y - drag.size / 2}px, 0) rotate(-6deg)`;
    dropZone.classList.toggle("is-over", overDrop(x, y));
  }

  document.addEventListener("touchmove", (event) => {
    const t = event.touches[0];
    if (drag) {
      event.preventDefault();
      moveGhost(t.clientX, t.clientY);
      // rolagem automática perto das bordas para alcançar o toca-discos
      if (t.clientY < 70) window.scrollBy(0, -14);
      else if (t.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
    } else if (pending && Math.hypot(t.clientX - pending.x, t.clientY - pending.y) > 10) {
      cleanup();
    }
  }, { passive: false });

  document.addEventListener("touchend", (event) => {
    if (drag) {
      const t = event.changedTouches[0];
      const id = drag.card.dataset.id;
      const hit = overDrop(t.clientX, t.clientY);
      cleanup();
      if (hit) loadAlbumToTurntable(id);
      event.preventDefault();
    } else {
      cleanup();
    }
  });
  document.addEventListener("touchcancel", cleanup);
  $("albumsGrid").addEventListener("contextmenu", (event) => { if (drag || pending) event.preventDefault(); });
})();

/* ------------------------------ Catálogo: filtros e busca ------------------------------ */

function setFilter(genre) {
  state.filter = genre;
  document.querySelectorAll(".genre-btn").forEach((btn) => btn.classList.toggle("is-active", btn.dataset.genre === genre));
  renderAlbums();
}

document.querySelectorAll(".genre-btn").forEach((button) => {
  button.addEventListener("click", () => setFilter(button.dataset.genre));
});

let searchTimer = 0;
$("searchInput").addEventListener("input", (event) => {
  clearTimeout(searchTimer);
  const value = event.target.value;
  searchTimer = window.setTimeout(() => { state.query = value; renderAlbums(); }, 120);
});

/* ------------------------------ Modal: subir / editar disco ------------------------------ */

const form = {
  el: $("discForm"),
  dialog: $("discModal"),
  editing: null,
  audioFile: null,
  duration: 0,
  coverBlob: null,
  coverDesign: null,
  coverMode: "auto", // auto | studio | upload | id3 | existing
  autoDesign: null,
  id3Cover: null,
  previewUrl: null,
  busy: false,
};

const previewCanvas = $("coverPreviewCanvas");
const previewCtx = previewCanvas.getContext("2d");
let autoPreviewRaf = 0;

function setFormError(msg) { $("discFormError").textContent = msg || ""; }

function showCoverPreview() {
  const img = $("coverPreviewImg");
  const tag = $("coverPreviewTag");
  const labels = { auto: "Capa automática", studio: "Criada no estúdio", upload: "Imagem enviada", id3: "Capa do MP3", existing: "Capa atual" };
  tag.textContent = labels[form.coverMode];
  $("shuffleCoverBtn").classList.toggle("is-hidden", form.coverMode !== "auto");

  if (form.coverMode === "auto") {
    img.classList.add("is-hidden");
    previewCanvas.classList.remove("is-hidden");
    drawAutoPreview();
    return;
  }
  if (form.previewUrl) URL.revokeObjectURL(form.previewUrl);
  form.previewUrl = URL.createObjectURL(form.coverBlob);
  img.src = form.previewUrl;
  img.classList.remove("is-hidden");
  previewCanvas.classList.add("is-hidden");
}

function drawAutoPreview() {
  if (form.coverMode !== "auto" || autoPreviewRaf) return;
  autoPreviewRaf = requestAnimationFrame(async () => {
    autoPreviewRaf = 0;
    form.autoDesign.title = $("discTitle").value.trim() || "Seu Disco";
    form.autoDesign.artist = $("discArtist").value.trim() || "Artista";
    CoverArt.draw(previewCtx, form.autoDesign, previewCanvas.width, null);
  });
}

async function handleAudioFile(file) {
  if (!isAudioFile(file)) {
    setFormError("Escolha um arquivo de áudio (MP3, M4A, OGG, WAV ou FLAC).");
    return;
  }
  if (file.size > 200 * 1024 * 1024) {
    setFormError("Arquivo muito grande (máx. 200 MB).");
    return;
  }
  setFormError("");
  form.audioFile = file;
  $("audioDrop").classList.add("has-file");
  $("audioDropTitle").textContent = file.name;
  $("audioDropSub").textContent = `${(file.size / 1048576).toFixed(1)} MB · lendo informações…`;

  const sizeTxt = `${(file.size / 1048576).toFixed(1).replace(".", ",")} MB`;
  form.duration = 0;
  // a duração é lida em paralelo e não trava o formulário (no iOS ela pode só aparecer ao tocar)
  probeDuration(file).then((duration) => {
    if (form.audioFile !== file) return;
    if (duration < 0) {
      form.audioFile = null;
      $("audioDrop").classList.remove("has-file");
      $("audioDropTitle").textContent = "Escolha ou arraste um arquivo MP3";
      $("audioDropSub").textContent = "MP3, M4A, OGG, WAV ou FLAC";
      setFormError("Seu navegador não consegue tocar esse formato. Tente um MP3.");
      return;
    }
    form.duration = duration;
    $("audioDropSub").textContent = `${sizeTxt} · ${duration > 0 ? fmtTime(duration) : "duração aparece ao tocar"} · clique para trocar`;
  });

  const tags = await ID3.read(file);
  if (form.audioFile !== file) return; // usuário trocou de arquivo no meio
  $("audioDropSub").textContent = `${sizeTxt} · clique para trocar`;

  const titleEl = $("discTitle");
  const artistEl = $("discArtist");
  if (!titleEl.value.trim()) titleEl.value = tags.album || tags.title || titleFromFilename(file.name);
  if (!artistEl.value.trim() && (tags.artist || tags.albumArtist)) artistEl.value = tags.artist || tags.albumArtist;
  if (!$("discYear").value && tags.year) $("discYear").value = tags.year;
  if (tags.genre) {
    const g = tags.genre.toLowerCase();
    const map = [["jazz", "jazz"], ["blues", "jazz"], ["synth", "synthwave"], ["electro", "synthwave"], ["rock", "rock"], ["ambient", "ambient"], ["lo-fi", "ambient"], ["lofi", "ambient"], ["chill", "ambient"]];
    const hit = map.find(([k]) => g.includes(k));
    if (hit) $("discGenre").value = hit[1];
  }

  form.id3Cover = tags.cover || null;
  $("useId3CoverBtn").classList.toggle("is-hidden", !form.id3Cover);
  if (form.id3Cover && form.coverMode === "auto") {
    form.coverBlob = form.id3Cover;
    form.coverMode = "id3";
    showCoverPreview();
  } else {
    drawAutoPreview();
  }
}

function resetForm() {
  form.el.reset();
  form.editing = null;
  form.audioFile = null;
  form.duration = 0;
  form.coverBlob = null;
  form.coverDesign = null;
  form.id3Cover = null;
  form.coverMode = "auto";
  form.autoDesign = CoverArt.random();
  form.busy = false;
  setFormError("");
  $("audioDrop").classList.remove("has-file", "is-over");
  $("audioDropTitle").textContent = "Escolha ou arraste um arquivo MP3";
  $("audioDropSub").textContent = "MP3, M4A, OGG, WAV ou FLAC · fica salvo só no seu navegador";
  $("useId3CoverBtn").classList.add("is-hidden");
  $("saveDiscBtn").disabled = false;
}

async function openDiscModal(disc, file) {
  resetForm();
  if (disc) {
    form.editing = disc;
    $("discModalTitle").textContent = "Editar disco";
    $("saveDiscBtn").textContent = "Salvar alterações";
    $("discTitle").value = disc.title;
    $("discArtist").value = disc.artist;
    $("discYear").value = disc.year || "";
    $("discGenre").value = disc.genre || "outros";
    $("discDesc").value = disc.description || "";
    form.duration = disc.duration || 0;
    form.coverDesign = disc.coverDesign || null;
    if (disc.coverBlob) { form.coverBlob = disc.coverBlob; form.coverMode = "existing"; }
    $("audioDrop").classList.add("has-file");
    $("audioDropTitle").textContent = disc.audioName || "Áudio salvo";
    $("audioDropSub").textContent = `${disc.duration > 0 ? fmtTime(disc.duration) + " · " : ""}clique para trocar o arquivo`;
  } else {
    $("discModalTitle").textContent = "Subir novo disco";
    $("saveDiscBtn").textContent = "Salvar e tocar";
  }
  showCoverPreview();
  form.dialog.showModal();
  if (file) await handleAudioFile(file);
  else if (!disc) $("audioDrop").focus();
}

$("uploadBtn").addEventListener("click", () => openDiscModal());
$("audioFileInput").addEventListener("change", (event) => {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (file) handleAudioFile(file);
});
$("audioDrop").addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); $("audioFileInput").click(); }
});
["dragenter", "dragover"].forEach((type) => $("audioDrop").addEventListener(type, (event) => {
  event.preventDefault();
  $("audioDrop").classList.add("is-over");
}));
["dragleave", "drop"].forEach((type) => $("audioDrop").addEventListener(type, () => $("audioDrop").classList.remove("is-over")));
$("audioDrop").addEventListener("drop", (event) => {
  event.preventDefault();
  event.stopPropagation();
  const file = [...event.dataTransfer.files][0];
  if (file) handleAudioFile(file);
});

$("discTitle").addEventListener("input", drawAutoPreview);
$("discArtist").addEventListener("input", drawAutoPreview);

$("shuffleCoverBtn").addEventListener("click", () => {
  form.autoDesign = CoverArt.random();
  drawAutoPreview();
});

$("openStudioBtn").addEventListener("click", async () => {
  const title = $("discTitle").value.trim();
  const artist = $("discArtist").value.trim();
  let base;
  if (form.coverDesign) base = Object.assign({}, form.coverDesign);
  else if (form.coverMode === "upload" || form.coverMode === "id3" || form.coverMode === "existing") {
    // usa a imagem atual como foto de base no estúdio
    base = Object.assign({}, form.autoDesign, { imageBlob: form.coverBlob, imageFilter: "none", imageOpacity: 1, pattern: "none", wear: false, frame: false });
  } else base = Object.assign({}, form.autoDesign);
  if (title) base.title = title;
  if (artist) base.artist = artist;
  const result = await CoverStudio.open(base);
  if (!result) return;
  form.coverBlob = result.blob;
  form.coverDesign = result.design;
  form.coverMode = "studio";
  showCoverPreview();
});

$("uploadCoverBtn").addEventListener("click", () => $("coverFileInput").click());
$("coverFileInput").addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    form.coverBlob = await CoverArt.squareFromImage(file);
    form.coverDesign = null;
    form.coverMode = "upload";
    showCoverPreview();
  } catch (err) {
    setFormError("Não consegui ler essa imagem. Tente JPG ou PNG.");
  }
});
$("useId3CoverBtn").addEventListener("click", () => {
  if (!form.id3Cover) return;
  form.coverBlob = form.id3Cover;
  form.coverDesign = null;
  form.coverMode = "id3";
  showCoverPreview();
});

form.dialog.querySelectorAll("[data-close-modal]").forEach((b) => b.addEventListener("click", () => form.dialog.close()));
form.dialog.addEventListener("close", () => {
  if (form.previewUrl) { URL.revokeObjectURL(form.previewUrl); form.previewUrl = null; }
});

form.el.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (form.busy) return;
  const title = $("discTitle").value.trim();
  const artist = $("discArtist").value.trim();
  if (!form.editing && !form.audioFile) { setFormError("Escolha o arquivo de áudio do disco."); $("audioDrop").focus(); return; }
  if (!title) { setFormError("Dê um título ao disco."); $("discTitle").focus(); return; }
  if (!artist) { setFormError("Informe o artista."); $("discArtist").focus(); return; }

  audio.unlock(); // ainda dentro do gesto do usuário: o disco vai tocar depois de salvar
  form.busy = true;
  $("saveDiscBtn").disabled = true;
  $("saveDiscBtn").textContent = "Salvando…";
  setFormError("");

  try {
    let coverBlob = form.coverBlob;
    let coverDesign = form.coverDesign;
    if (form.coverMode === "auto") {
      coverDesign = Object.assign({}, form.autoDesign, { title, artist });
      coverBlob = await CoverArt.toBlob(coverDesign, 1000);
    }
    if (coverDesign && coverDesign.imageBlob) {
      coverDesign = Object.assign({}, coverDesign, { imageBlob: await materialize(coverDesign.imageBlob, "image/jpeg") });
    }
    coverBlob = await materialize(coverBlob, "image/jpeg");
    const yearVal = parseInt($("discYear").value, 10);
    const base = form.editing || { id: uid(), createdAt: Date.now() };
    const disc = Object.assign({}, base, {
      title,
      artist,
      year: isFinite(yearVal) ? yearVal : null,
      genre: $("discGenre").value,
      description: $("discDesc").value.trim(),
      coverBlob,
      coverDesign: coverDesign || null,
      duration: form.duration,
      source: "user",
    });
    if (form.audioFile) {
      disc.audioBlob = await materialize(form.audioFile, "audio/mpeg");
      disc.audioName = form.audioFile.name;
    }

    // URLs novas; libera as antigas
    const old = form.editing;
    disc.coverUrl = coverBlob ? URL.createObjectURL(coverBlob) : null;
    if (!old || form.audioFile) disc.audioUrl = URL.createObjectURL(disc.audioBlob);

    try {
      await DiscDB.put(toRecord(disc));
    } catch (err) {
      if (state.persistent) showToast("Não deu para salvar no navegador (modo privado?). O disco fica só nesta sessão.", true);
      state.persistent = false;
    }

    const wasActive = old && state.activeAlbum && state.activeAlbum.id === old.id;
    if (old) {
      const idx = state.userDiscs.findIndex((d) => d.id === old.id);
      if (old.coverUrl) URL.revokeObjectURL(old.coverUrl);
      if (form.audioFile && old.audioUrl && !wasActive) URL.revokeObjectURL(old.audioUrl);
      state.userDiscs[idx] = disc;
    } else {
      state.userDiscs.unshift(disc);
    }

    form.dialog.close();
    renderAlbums();
    updateCollectionBar();

    if (wasActive) {
      const wasPlaying = state.isPlaying;
      state.activeAlbum = disc;
      if (form.audioFile) {
        if (old.audioUrl) URL.revokeObjectURL(old.audioUrl);
        audio.load(disc);
        state.isPlaying = false;
        if (wasPlaying) playTurntable();
      } else {
        audio.album = disc;
      }
      updateLabel(disc);
      updateStatus();
      showToast(`"${disc.title}" atualizado!`);
    } else if (!old) {
      showToast(`"${disc.title}" está no prato!`);
      loadAlbumToTurntable(disc.id);
    } else {
      showToast(`"${disc.title}" atualizado!`);
    }
  } catch (err) {
    setFormError("Algo deu errado ao salvar: " + (err && err.message ? err.message : err));
  } finally {
    form.busy = false;
    $("saveDiscBtn").disabled = false;
    $("saveDiscBtn").textContent = form.editing ? "Salvar alterações" : "Salvar e tocar";
  }
});

async function deleteDisc(id) {
  const disc = state.userDiscs.find((d) => d.id === id);
  if (!disc) return;
  if (!window.confirm(`Excluir "${disc.title}" da sua coleção? O MP3 salvo no navegador será apagado.`)) return;
  if (state.activeAlbum && state.activeAlbum.id === id) {
    state.isPlaying = false;
    audio.unload();
    state.activeAlbum = null;
    updateLabel(null);
    updateStatus();
    sendNowPlaying();
    $("audioStatusText").textContent = "Aguardando um disco — suba seu MP3 ou escolha da estante";
    kick();
  }
  state.userDiscs = state.userDiscs.filter((d) => d.id !== id);
  if (disc.coverUrl) URL.revokeObjectURL(disc.coverUrl);
  if (disc.audioUrl) URL.revokeObjectURL(disc.audioUrl);
  try { await DiscDB.remove(id); } catch (err) { /* sem persistência */ }
  renderAlbums();
  updateCollectionBar();
  showToast(`"${disc.title}" removido da coleção.`);
}

/* ------------------------------ Destravar áudio no primeiro gesto (iOS/Safari) ------------------------------ */

(() => {
  const events = ["pointerdown", "touchend", "keydown"];
  const handler = () => {
    audio.unlock();
    if (audio.unlocked && audio.ctx && audio.ctx.state === "running") events.forEach((e) => document.removeEventListener(e, handler, true));
  };
  events.forEach((e) => document.addEventListener(e, handler, true));
})();

// Se a duração não pôde ser lida no upload (comum no iOS), grava quando o disco tocar
audio.media.addEventListener("seeked", () => sendNowPlaying());

audio.media.addEventListener("durationchange", () => {
  const album = audio.album;
  const d = audio.media.duration;
  if (!album || album.source !== "user" || album.duration > 0 || !isFinite(d) || d <= 0 || audio.isPriming()) return;
  album.duration = d;
  DiscDB.put(toRecord(album)).catch(() => {});
  const cell = document.querySelector(`.album-card[data-id="${album.id}"] .album-price`);
  if (cell) cell.innerHTML = `<small>Duração</small>${fmtTime(d)}`;
  updateCollectionBar();
});

/* ------------------------------ Exportar / importar coleção ------------------------------ */

const BACKUP_MAGIC = "VHAVEN01";
const BACKUP_EXT = ".vinylhaven";
const isBackupFile = (file) => !!file && file.name.toLowerCase().endsWith(BACKUP_EXT);

async function updateCollectionBar() {
  const n = state.userDiscs.length;
  const bytes = state.userDiscs.reduce((t, d) => t + (d.audioBlob ? d.audioBlob.size : 0) + (d.coverBlob ? d.coverBlob.size : 0), 0);
  let text = n ? `Sua coleção: ${n} ${n === 1 ? "disco" : "discos"} · ${fmtSize(bytes)}` : "Sua coleção está vazia — suba um disco ou importe um backup";
  let warn = false;
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const { usage, quota } = await navigator.storage.estimate();
      if (quota) {
        const free = quota - usage;
        text += ` · ${fmtSize(Math.max(0, free))} livres no navegador`;
        warn = free < 200 * 1048576 || usage / quota > 0.85;
      }
    } catch (err) { /* sem estimativa */ }
  }
  if (!state.persistent) text += " · não está sendo salvo (modo privado?)";
  $("collectionInfo").textContent = text;
  $("collectionInfo").classList.toggle("is-warning", warn || !state.persistent);
  $("exportBtn").disabled = n === 0;
}

/**
 * Formato .vinylhaven: "VHAVEN01" + tamanho do cabeçalho (uint32 LE) + cabeçalho JSON + dados.
 * Os arquivos (áudio, capas, fotos do estúdio) vão em sequência, sem cópia em memória.
 */
function exportCollection() {
  const discs = state.userDiscs;
  if (!discs.length) return;
  const parts = [];
  let offset = 0;
  const add = (blob) => {
    if (!blob) return null;
    const ref = { offset, size: blob.size, type: blob.type || "" };
    parts.push(blob);
    offset += blob.size;
    return ref;
  };
  const meta = discs.map((d) => {
    let design = null;
    let designImage = null;
    if (d.coverDesign) {
      design = Object.assign({}, d.coverDesign);
      designImage = add(design.imageBlob);
      delete design.imageBlob;
    }
    return {
      id: d.id, title: d.title, artist: d.artist, year: d.year, genre: d.genre, description: d.description,
      duration: d.duration, audioName: d.audioName, createdAt: d.createdAt,
      audio: add(d.audioBlob), cover: add(d.coverBlob), coverDesign: design, designImage,
    };
  });
  const enc = new TextEncoder();
  const header = enc.encode(JSON.stringify({ format: "vinyl-haven-collection", version: 1, exportedAt: new Date().toISOString(), discs: meta }));
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, header.length, true);
  const file = new Blob([enc.encode(BACKUP_MAGIC), len, header, ...parts], { type: "application/octet-stream" });
  const date = new Date().toISOString().slice(0, 10);
  Native.saveFile(file, `vinyl-haven-colecao-${date}${BACKUP_EXT}`);
  showToast(`Backup com ${discs.length} ${discs.length === 1 ? "disco" : "discos"} baixado (${fmtSize(file.size)}).`);
}

let importing = false;
async function importCollection(file) {
  if (importing) return;
  importing = true;
  $("importBtn").disabled = true;
  showToast("Importando coleção…");
  try {
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (head.length < 12 || new TextDecoder().decode(head.subarray(0, 8)) !== BACKUP_MAGIC) throw new Error("Esse arquivo não é um backup do Vinyl Haven.");
    const len = new DataView(head.buffer).getUint32(8, true);
    if (len <= 0 || len > 20 * 1048576 || 12 + len > file.size) throw new Error("Backup corrompido.");
    const header = JSON.parse(new TextDecoder().decode(await file.slice(12, 12 + len).arrayBuffer()));
    if (!header || header.format !== "vinyl-haven-collection" || !Array.isArray(header.discs)) throw new Error("Backup em formato desconhecido.");

    const base = 12 + len;
    const take = async (ref, kind) => {
      if (!ref || !(ref.size > 0) || !(ref.offset >= 0) || base + ref.offset + ref.size > file.size) return null;
      const type = typeof ref.type === "string" && ref.type.startsWith(kind + "/") ? ref.type : "";
      return new Blob([await file.slice(base + ref.offset, base + ref.offset + ref.size).arrayBuffer()], { type });
    };
    const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

    let added = 0;
    let skipped = 0;
    for (const m of header.discs) {
      if (!m || typeof m !== "object" || !str(m.title, 80)) { skipped += 1; continue; }
      const id = typeof m.id === "string" && /^u-[a-z0-9]+$/i.test(m.id) ? m.id : uid();
      if (state.userDiscs.some((d) => d.id === id)) { skipped += 1; continue; }
      const audioBlob = await take(m.audio, "audio");
      if (!audioBlob) { skipped += 1; continue; }
      const disc = {
        id,
        title: str(m.title, 80),
        artist: str(m.artist, 80) || "Desconhecido",
        year: Number.isInteger(m.year) ? m.year : null,
        genre: GENRE_LABELS[m.genre] ? m.genre : "outros",
        description: str(m.description, 240),
        duration: Number(m.duration) > 0 ? Number(m.duration) : 0,
        audioName: str(m.audioName, 200),
        createdAt: Number(m.createdAt) > 0 ? Number(m.createdAt) : Date.now(),
        audioBlob,
        coverBlob: await take(m.cover, "image"),
        coverDesign: null,
      };
      if (m.coverDesign && typeof m.coverDesign === "object") {
        disc.coverDesign = CoverArt.sanitize(m.coverDesign);
        disc.coverDesign.imageBlob = await take(m.designImage, "image");
      }
      if (!disc.coverBlob) {
        disc.coverDesign = disc.coverDesign || CoverArt.random({ title: disc.title, artist: disc.artist });
        disc.coverBlob = await CoverArt.toBlob(disc.coverDesign, 1000);
      }
      try { await DiscDB.put(toRecord(disc)); } catch (err) { state.persistent = false; }
      state.userDiscs.push(hydrateDisc(disc));
      added += 1;
    }
    state.userDiscs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderAlbums();
    updateCollectionBar();
    if (added) setFilter("mine");
    const extra = skipped ? ` (${skipped} já existiam ou estavam incompletos)` : "";
    showToast(added ? `${added} ${added === 1 ? "disco importado" : "discos importados"}${extra}.` : `Nada novo para importar${extra}.`, !added);
  } catch (err) {
    showToast(err instanceof SyntaxError ? "Backup corrompido." : (err.message || "Falha ao importar."), true);
  } finally {
    importing = false;
    $("importBtn").disabled = false;
  }
}

$("exportBtn").addEventListener("click", exportCollection);
$("importBtn").addEventListener("click", () => $("importInput").click());
$("importInput").addEventListener("change", (event) => {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (file) importCollection(file);
});

/* ------------------------------ Botão Voltar do Android ------------------------------ */

/** Chamado pelo app Android. Fecha o que estiver aberto; devolve false se não havia nada. */
window.vinylHavenBack = () => {
  const dialogs = [...document.querySelectorAll("dialog[open]")];
  if (dialogs.length) { dialogs[dialogs.length - 1].close(); return true; }
  if (cartDrawer.classList.contains("is-open")) { closeCart(); return true; }
  return false;
};

/* ------------------------------ Carrinho ------------------------------ */

function addToCart(albumId) {
  const album = STOCK_ALBUMS.find((item) => item.id === albumId);
  if (!album) return;
  const existing = state.cart.find((item) => item.album.id === albumId);
  if (existing) existing.quantity += 1;
  else state.cart.push({ album, quantity: 1 });
  updateCartUI();
  const count = $("cartCount");
  count.classList.remove("bump");
  void count.offsetWidth;
  count.classList.add("bump");
  showToast(`"${album.title}" adicionado ao carrinho!`);
}

function removeFromCart(albumId) {
  state.cart = state.cart.filter((item) => item.album.id !== albumId);
  updateCartUI();
}

function updateCartUI() {
  const count = state.cart.reduce((total, item) => total + item.quantity, 0);
  const subtotal = state.cart.reduce((total, item) => total + item.album.price * item.quantity, 0);
  $("cartCount").textContent = String(count);
  $("cartSubtotal").textContent = fmtPrice(subtotal);

  const list = $("cartItems");
  if (state.cart.length === 0) {
    list.innerHTML = '<div class="cart-empty"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg><p>Seu carrinho está vazio.</p></div>';
    return;
  }
  list.innerHTML = state.cart.map((item) => `
    <div class="cart-item">
      <div class="cart-item-cover" style="background:${item.album.coverBg}"></div>
      <div class="cart-item-info">
        <h4>${escapeHtml(item.album.title)}</h4>
        <p class="artist">${escapeHtml(item.album.artist)}</p>
        <p class="price">${fmtPrice(item.album.price)} x ${item.quantity}</p>
      </div>
      <button class="cart-item-remove" type="button" data-remove="${item.album.id}" aria-label="Remover ${escapeHtml(item.album.title)} do carrinho">${ICONS.x}</button>
    </div>
  `).join("");
}

$("cartItems").addEventListener("click", (event) => {
  const btn = event.target.closest("[data-remove]");
  if (btn) { event.stopPropagation(); removeFromCart(btn.dataset.remove); }
});

const cartDrawer = $("cartDrawer");
const cartOverlay = $("cartOverlay");

function openCart() {
  cartDrawer.classList.add("is-open");
  cartDrawer.setAttribute("aria-hidden", "false");
  cartOverlay.classList.add("is-open");
}
function closeCart() {
  cartDrawer.classList.remove("is-open");
  cartDrawer.setAttribute("aria-hidden", "true");
  cartOverlay.classList.remove("is-open");
}

$("cartBtn").addEventListener("click", openCart);
$("closeCartBtn").addEventListener("click", closeCart);
cartOverlay.addEventListener("click", (event) => { if (event.target === cartOverlay) closeCart(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && cartDrawer.classList.contains("is-open")) closeCart(); });

$("checkoutBtn").addEventListener("click", () => {
  if (state.cart.length === 0) return;
  showToast("Pedido concluído! Em breve na sua vitrola.");
  state.cart = [];
  updateCartUI();
  closeCart();
});

/* ------------------------------ Toast ------------------------------ */

let toastTimer = null;
function showToast(message, isError = false) {
  const toast = $("toast");
  $("toastMessage").textContent = message;
  toast.classList.toggle("is-error", isError);
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), isError ? 5000 : 3000);
}

/* ------------------------------ Init ------------------------------ */

async function init() {
  updateCartUI();
  renderAlbums();
  updateStatus();
  kick();
  try {
    const records = await DiscDB.all();
    state.userDiscs = records.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map(hydrateDisc);
    if (state.userDiscs.length) renderAlbums();
    DiscDB.persist().catch(() => {});
  } catch (err) {
    state.persistent = false;
  }
  updateCollectionBar();
  CoverArt.loadFonts().then(() => { if (form.dialog.open) drawAutoPreview(); });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
