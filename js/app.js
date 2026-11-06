"use strict";

/* ==========================================================================
   Vinyl Haven — aplicação
   Catálogo, toca-discos (Web Audio API procedural), arrastar & soltar,
   filtros, busca e carrinho.
   ========================================================================== */

/* ------------------------------ Catálogo ------------------------------ */

const ALBUMS = [
  {
    id: "1",
    title: "Midnight Jazz Cafe",
    artist: "The Blue Note Trio",
    year: 1968,
    genre: "jazz",
    price: 189.9,
    coverBg: "linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)",
    accent: "#3b82f6",
    bpm: 75,
    baseFreq: 220,
    synthType: "sine",
    description: "Gravação quente em fita magnética original com notas suaves de sax e piano noturno.",
  },
  {
    id: "2",
    title: "Neon Sunset Dreams",
    artist: "Cyber Nostalgia",
    year: 1984,
    genre: "synthwave",
    price: 215.0,
    coverBg: "linear-gradient(135deg, #ff007f 0%, #7928ca 100%)",
    accent: "#ec4899",
    bpm: 110,
    baseFreq: 146.83,
    synthType: "sawtooth",
    description: "Sintetizadores análogos vintage dos anos 80 pulsando em timbres retrô relaxantes.",
  },
  {
    id: "3",
    title: "Velvet Afternoon",
    artist: "Luna & The Groove",
    year: 1973,
    genre: "rock",
    price: 175.5,
    coverBg: "linear-gradient(135deg, #b79891 0%, #94716b 100%)",
    accent: "#f59e0b",
    bpm: 90,
    baseFreq: 196.0,
    synthType: "triangle",
    description: "Riffs psicodélicos aveludados com órgão Hammond e groove inesquecível.",
  },
  {
    id: "4",
    title: "Rainy Day Vinyl",
    artist: "Lo-Fi Chill Hop Collective",
    year: 2021,
    genre: "ambient",
    price: 159.0,
    coverBg: "linear-gradient(135deg, #2d3748 0%, #1a202c 100%)",
    accent: "#10b981",
    bpm: 68,
    baseFreq: 130.81,
    synthType: "sine",
    description: "Batidas calmas acompanhadas do chiado autêntico de agulha e da chuva suave.",
  },
  {
    id: "5",
    title: "Cosmic Harmonies",
    artist: "Astral Echoes",
    year: 1979,
    genre: "synthwave",
    price: 230.0,
    coverBg: "linear-gradient(135deg, #0f2027 0%, #203a43 50%, #2c5364 100%)",
    accent: "#06b6d4",
    bpm: 95,
    baseFreq: 174.61,
    synthType: "square",
    description: "Uma jornada espacial sintetizada através de acordes quentes e atmosferas densas.",
  },
  {
    id: "6",
    title: "Coffee & Cigarettes",
    artist: "Miles & Quartet",
    year: 1962,
    genre: "jazz",
    price: 249.9,
    coverBg: "linear-gradient(135deg, #4a2c11 0%, #241407 100%)",
    accent: "#d97706",
    bpm: 80,
    baseFreq: 164.81,
    synthType: "sine",
    description: "O ápice do Cool Jazz acústico, remasterizado diretamente das fitas master.",
  },
];

const GENRES = ["all", "jazz", "synthwave", "rock", "ambient"];

/* ------------------------------ Áudio ------------------------------ */

class RetroAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.noiseNode = null;
    this.isPlaying = false;
    this.currentAlbum = null;
    this.volume = 0.7;
    this.rpm = 33;
    this.sequenceInterval = null;
  }

  init() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  createVinylCrackle() {
    const bufferSize = Math.floor(this.ctx.sampleRate * 2);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i += 1) {
      const isPop = Math.random() < 0.002;
      const popAmplitude = isPop ? Math.random() * 0.4 : 0;
      output[i] = (Math.random() * 2 - 1) * 0.015 + popAmplitude;
    }

    const whiteNoise = this.ctx.createBufferSource();
    whiteNoise.buffer = buffer;
    whiteNoise.loop = true;

    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.value = 1200;
    noiseFilter.Q.value = 1.2;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = 0.15;

    whiteNoise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    whiteNoise.start();
    this.noiseNode = whiteNoise;
  }

  playAlbum(album) {
    this.init();
    this.stop();
    this.currentAlbum = album;
    this.isPlaying = true;
    this.createVinylCrackle();

    const rootFreq = album.baseFreq * (this.rpm / 33);
    const scaleMultipliers = [1, 1.125, 1.25, 1.5, 1.667, 2];
    const intervalMs = (60 / album.bpm) * 1000 * (33 / this.rpm);

    this.sequenceInterval = window.setInterval(() => {
      if (!this.isPlaying) return;
      const noteMult = scaleMultipliers[Math.floor(Math.random() * scaleMultipliers.length)];
      this.playSynthNote(rootFreq * noteMult, album.synthType, 60 / album.bpm);
    }, intervalMs);

    this.playSynthNote(rootFreq, album.synthType, 60 / album.bpm);
  }

  playSynthNote(freq, type = "sine", duration = 1.5) {
    if (!this.ctx || !this.isPlaying) return;

    const osc = this.ctx.createOscillator();
    const noteGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.4 * (this.rpm / 33);
    lfoGain.gain.value = freq * 0.015;
    lfo.connect(osc.frequency);
    lfo.start();

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(800, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(300, this.ctx.currentTime + duration);

    noteGain.gain.setValueAtTime(0.001, this.ctx.currentTime);
    noteGain.gain.linearRampToValueAtTime(0.25, this.ctx.currentTime + 0.1);
    noteGain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    osc.connect(filter);
    filter.connect(noteGain);
    noteGain.connect(this.masterGain);

    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playScratchSound() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(150, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(600, this.ctx.currentTime + 0.15);
    osc.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.3);
  }

  setVolume(value) {
    this.volume = value;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(value, this.ctx.currentTime);
    }
  }

  setRPM(rpm) {
    this.rpm = rpm;
    if (this.isPlaying && this.currentAlbum) {
      this.playAlbum(this.currentAlbum);
    }
  }

  stop() {
    this.isPlaying = false;
    if (this.sequenceInterval) {
      window.clearInterval(this.sequenceInterval);
      this.sequenceInterval = null;
    }
    if (this.noiseNode) {
      try { this.noiseNode.stop(); } catch (err) { /* noop */ }
    }
  }
}

const audio = new RetroAudioEngine();

/* ------------------------------ Estado ------------------------------ */

const state = {
  cart: [],
  activeAlbum: null,
  isPlaying: false,
  filter: "all",
  query: "",
};

/* ------------------------------ Helpers ------------------------------ */

const $ = (id) => document.getElementById(id);

function fmtPrice(value) {
  return "R$ " + value.toFixed(2).replace(".", ",");
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value == null ? "" : String(value);
  return div.innerHTML;
}

const ICONS = {
  play: '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg>',
  plus: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>',
  search: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></svg>',
  cart: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>',
  x: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>',
  check: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="m8.5 12.5 2.5 2.5 4.5-4.5"></path></svg>',
  music: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>',
  sparkles: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3z"></path><path d="M19 15c1.49-2 2.73-4.97 2.73-8.02S20.79 5.35 19 3c-.73 2.5-1.97 5.47-2.73 8.02"/></svg>',
  library: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15.5 7 1.5 1.5 2.5-2.5"></path><path d="M21 12h-6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h-3a2 2 0 0 0-2-2v-8a2 2 0 0 0-2-2h-3a2 2 0 0 0-2-2v-8a2 2 0 0 0-2-2h-3a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2z"></path></svg>',
  disc: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="3"></circle></svg>',
};

/* ------------------------------ Render catálogo ------------------------------ */

function createAlbumCard(album) {
  const card = document.createElement("article");
  card.className = "album-card";
  card.draggable = true;

  card.addEventListener("dragstart", (event) => {
    event.dataTransfer.setData("text/plain", album.id);
    event.dataTransfer.effectAllowed = "move";
    card.classList.add("dragging");
  });
  card.addEventListener("dragend", () => card.classList.remove("dragging"));

  card.innerHTML = `
    <div class="album-cover">
      <div class="cover-gradient" style="background:${album.coverBg}"></div>
      <div class="cover-sheen"></div>
      <div class="cover-vinyl">
        <span class="platter-label-hole"></span>
      </div>
      <div class="album-cover-badges">
        <span class="album-badge year">${album.year}</span>
        <span class="album-badge">${album.genre}</span>
      </div>
    </div>
    <div class="album-info">
      <h3>${escapeHtml(album.title)}</h3>
      <p class="artist">${escapeHtml(album.artist)}</p>
      <p class="desc">${escapeHtml(album.description)}</p>
      <div class="album-foot">
        <div class="album-price"><small>Preço</small>R$ ${album.price.toFixed(2).replace(".", ",")}</div>
        <div class="album-actions">
          <button class="icon-btn" type="button" data-play="${album.id}" title="Tocar no Toca-Discos" aria-label="Tocar ${album.title} no Toca-Discos">
            ${ICONS.disc}
          </button>
          <button class="icon-btn add-to-cart" type="button" data-add="${album.id}" title="Adicionar ao carrinho" aria-label="Adicionar ${album.title} ao carrinho">
            ${ICONS.plus}
          </button>
        </div>
      </div>
    </div>
  `;

  card.querySelector("[data-play]").addEventListener("click", () => loadAlbumToTurntable(album.id));
  card.querySelector(".add-to-cart").addEventListener("click", () => addToCart(album.id));

  return card;
}

function renderAlbums() {
  const grid = $("albumsGrid");
  const q = state.query.trim().toLowerCase();

  const filtered = ALBUMS.filter((album) => {
    const matchesGenre = state.filter === "all" || album.genre === state.filter;
    const matchesQuery = !q || album.title.toLowerCase().includes(q) || album.artist.toLowerCase().includes(q);
    return matchesGenre && matchesQuery;
  });

  grid.innerHTML = "";

  if (filtered.length === 0) {
    grid.innerHTML = '<div class="albums-empty"><p>Nenhum vinil encontrado nessa busca.</p></div>';
    return;
  }

  for (const album of filtered) {
    const isCurrent = state.activeAlbum && state.activeAlbum.id === album.id;
    const card = createAlbumCard(album);
    if (isCurrent) card.classList.add("is-playing");
    grid.appendChild(card);
  }
}

/* ------------------------------ Toca-Discos ------------------------------ */

function updatePlaybackStatus() {
  const album = state.activeAlbum;
  if (!album) {
    $("vinylCenterLabel").style.background = "";
    $("nowPlayingTitle").textContent = "Nenhum Disco";
    $("nowPlayingArtist").textContent = "Selecione um álbum";
    $("dropPrompt").classList.remove("is-hidden");
    $("statusDisplay").textContent = "PRONTO";
    return;
  }

  $("vinylCenterLabel").style.background = album.coverBg;
  $("nowPlayingTitle").textContent = album.title;
  $("nowPlayingArtist").textContent = album.artist;
  $("dropPrompt").classList.add("is-hidden");

  if (!state.isPlaying) return;

  const vinyl = $("turntableVinyl");
  vinyl.classList.add("is-spinning");
  vinyl.dataset.rpm = String(audio.rpm);
  $("tonearm").classList.add("tonearm-on");
  $("tonearm").classList.remove("tonearm-off");
  $("powerLed").classList.add("is-on");
  $("playText").textContent = "PAUSAR";
  $("playPauseBtn").querySelector("svg").innerHTML = '<path d="M8 5v14h4l8-7-8-7z"></path>';
  $("statusDisplay").textContent = "TOCANDO";
  $("audioStatusText").textContent = `Tocando: ${album.title} — ${album.artist}`;
}

function playTurntable() {
  if (!state.activeAlbum) return;
  state.isPlaying = true;
  audio.playAlbum(state.activeAlbum);
  updatePlaybackStatus();
}

function pauseTurntable() {
  state.isPlaying = false;
  audio.stop();
  const vinyl = $("turntableVinyl");
  vinyl.classList.remove("is-spinning");
  $("tonearm").classList.remove("tonearm-on");
  $("tonearm").classList.add("tonearm-off");
  $("powerLed").classList.remove("is-on");
  $("playText").textContent = "TOCAR";
  $("playPauseBtn").querySelector("svg").innerHTML = '<path d="M8 5v14l11-7z"></path>';
  $("statusDisplay").textContent = "PAUSADO";
  $("audioStatusText").textContent = "Sintetizador: pausado";
}

function loadAlbumToTurntable(albumId) {
  const album = ALBUMS.find((item) => item.id === albumId);
  if (!album) return;

  state.activeAlbum = album;
  state.isPlaying = true;

  $("vinylCenterLabel").style.background = album.coverBg;
  $("nowPlayingTitle").textContent = album.title;
  $("nowPlayingArtist").textContent = album.artist;
  $("dropPrompt").classList.add("is-hidden");

  audio.playAlbum(album);
  updatePlaybackStatus();
}

/* ------------------------------ Controles ------------------------------ */

$("playPauseBtn").addEventListener("click", () => {
  if (!state.activeAlbum) {
    loadAlbumToTurntable(ALBUMS[0].id);
    return;
  }
  if (state.isPlaying) pauseTurntable();
  else playTurntable();
});

$("rpm33").addEventListener("click", () => {
  $("rpm33").classList.add("is-active");
  $("rpm45").classList.remove("is-active");
  audio.setRPM(33);
  if (state.isPlaying) playTurntable();
});

$("rpm45").addEventListener("click", () => {
  $("rpm45").classList.add("is-active");
  $("rpm33").classList.remove("is-active");
  audio.setRPM(45);
  if (state.isPlaying) playTurntable();
});

$("volumeSlider").addEventListener("input", (event) => {
  audio.setVolume(parseFloat(event.target.value));
});

$("scratchBtn").addEventListener("click", () => audio.playScratchSound());

/* ------------------------------ Arrastar & soltar ------------------------------ */

const dropZone = $("turntableDropZone");

dropZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
  dropZone.classList.add("is-over");
});

dropZone.addEventListener("dragleave", () => dropZone.classList.remove("is-over"));

dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropZone.classList.remove("is-over");
  const albumId = event.dataTransfer.getData("text/plain");
  if (albumId) loadAlbumToTurntable(albumId);
});

/* ------------------------------ Catálogo: filtros e busca ------------------------------ */

document.querySelectorAll(".genre-btn").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".genre-btn").forEach((btn) => btn.classList.remove("is-active"));
    button.classList.add("is-active");
    state.filter = button.getAttribute("data-genre");
    renderAlbums();
  });
});

$("searchInput").addEventListener("input", (event) => {
  state.query = event.target.value;
  renderAlbums();
});

/* ------------------------------ Carrinho ------------------------------ */

function addToCart(albumId) {
  const album = ALBUMS.find((item) => item.id === albumId);
  if (!album) return;

  const existing = state.cart.find((item) => item.album.id === albumId);
  if (existing) existing.quantity += 1;
  else state.cart.push({ album, quantity: 1 });

  updateCartUI();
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
  $("cartSubtotal").textContent = "R$ " + subtotal.toFixed(2).replace(".", ",");

  const list = $("cartItems");
  if (state.cart.length === 0) {
    list.innerHTML = '<div class="cart-empty"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg><p>Seu carrinho está vazio.</p></div>';
    return;
  }

  list.innerHTML = state.cart.map((item) => `
    <div class="cart-item">
      <div class="cart-item-cover" style="background:${item.album.coverBg}"></div>
      <div class="cart-item-info">
        <h4>${item.album.title}</h4>
        <p class="artist">${item.album.artist}</p>
        <p class="price">R$ ${item.album.price.toFixed(2).replace(".", ",")} x ${item.quantity}</p>
      </div>
      <button class="cart-item-remove" type="button" data-remove="${item.album.id}" aria-label="Remover ${item.album.title} do carrinho">
        ${ICONS.x}
      </button>
    </div>
  `).join("");

  list.querySelectorAll("[data-remove]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      removeFromCart(button.getAttribute("data-remove"));
    });
  });
}

/* ------------------------------ Carrinho UI ------------------------------ */

const cartBtn = $("cartBtn");
const cartDrawer = $("cartDrawer");
const cartOverlay = $("cartOverlay");
const closeCartBtn = $("closeCartBtn");
const checkoutBtn = $("checkoutBtn");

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

cartBtn.addEventListener("click", openCart);
closeCartBtn.addEventListener("click", closeCart);
cartOverlay.addEventListener("click", (event) => { if (event.target === cartOverlay) closeCart(); });

checkoutBtn.addEventListener("click", () => {
  if (state.cart.length === 0) return;
  showToast("Pedido concluído! Em breve na sua vitrola.");
  state.cart = [];
  updateCartUI();
  closeCart();
});

/* ------------------------------ Toast ------------------------------ */

let toastTimer = null;
function showToast(message) {
  const toast = $("toast");
  $("toastMessage").textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3000);
}

/* ------------------------------ Init ------------------------------ */

function init() {
  renderAlbums();
  updateCartUI();
}

document.addEventListener("DOMContentLoaded", init);
