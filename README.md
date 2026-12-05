<div align="center">

# 💿 Vinyl Haven

### A cozy record store in the browser, with a turntable you can actually play.

Drag an album cover onto the platter, drop the needle, and hear procedural lo-fi with real vinyl crackle, all generated live with the Web Audio API. Zero audio files, zero build step.

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](index.html)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](css/styles.css)
[![JavaScript](https://img.shields.io/badge/Vanilla_ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](js/app.js)
[![Web Audio](https://img.shields.io/badge/Web_Audio_API-procedural-8B5CF6?style=for-the-badge)](js/app.js)

</div>

---

## ✨ Features

- 🎚️ **Interactive turntable:** play/pause, 33/45 RPM, volume and scratch
- 🎶 **Procedural sound:** lo-fi music plus vinyl hiss and pops, synthesized in real time
- 🖱️ **Drag and drop:** drag an album cover onto the platter, or hit "play"
- 🗂️ **Catalog:** 6 fictional albums, genre filters and real-time search
- 🛒 **Cart:** add/remove items, counter, subtotal, slide-out drawer and checkout
- 🎨 **Warm aesthetic:** aged paper, wood and amber, built with CSS custom properties and animations

## 🚀 Run it

No build. Just serve the folder (or open `index.html` directly):

```bash
python -m http.server 8080
```

Fonts load from Google Fonts. All audio is generated procedurally, with no external files.

## 🧱 Structure

| File | Role |
|---|---|
| `index.html` | store layout: header, turntable, shelf, cart, toast |
| `css/styles.css` | theme, layout and animations |
| `js/app.js` | catalog, Web Audio engine, drag and drop, filters, search and cart |

## 💡 Learn from it

A compact example of:

- Synthesizing music and noise with the **Web Audio API** (oscillators, filters, noise buffers)
- Native **HTML5 drag and drop**
- Building a full storefront UI in **vanilla JavaScript**, no framework

<div align="center">

**Drop the needle, and drop a ⭐ if it made you smile.**

</div>
