"use strict";

/*
 * Testes de ponta a ponta do Vinyl Haven (site + pontes dos apps).
 * Uso: npm test        (precisa do Chromium do Playwright: npx playwright install chromium)
 * Abre index.html direto do disco (file://), sem servidor.
 */

const path = require("path");
const fs = require("fs");
const os = require("os");
const { pathToFileURL } = require("url");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const URL_HOME = pathToFileURL(path.join(ROOT, "index.html")).href;
const MP3 = path.join(__dirname, "fixtures", "tone.mp3");
const JPG = path.join(__dirname, "fixtures", "cover.jpg");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "vinylhaven-test-"));

let page;
let failures = 0;
let passes = 0;

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function near(a, b, tol, msg) {
  assert(Math.abs(a - b) <= tol, `${msg}: esperado ~${b}, veio ${a}`);
}

async function test(name, fn) {
  const t0 = Date.now();
  try {
    if (page && !page.isClosed()) await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close())).catch(() => {});
    await fn();
    passes++;
    console.log(`  ✓ ${name} (${Date.now() - t0} ms)`);
  } catch (err) {
    failures++;
    console.log(`  ✗ ${name}\n      ${String(err && err.stack || err).split("\n").slice(0, 3).join("\n      ")}`);
  }
}

/** Abre a página e coleta erros de JS e requisições para fora do disco. */
async function open(context, { mobile = false, init } = {}) {
  const page = await context.newPage();
  page.errors = [];
  page.external = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") page.errors.push("console: " + m.text()); });
  page.on("request", (r) => {
    const u = r.url();
    if (!/^(file|data|blob):/.test(u)) page.external.push(u);
  });
  page.on("dialog", (d) => d.accept());
  if (init) await page.addInitScript(init.fn, init.arg);
  await page.goto(URL_HOME);
  await page.waitForFunction(() => typeof state !== "undefined" && typeof audio !== "undefined");
  await page.waitForTimeout(mobile ? 300 : 200);
  return page;
}

const until = (page, fn, arg, timeout = 5000) => page.waitForFunction(fn, arg, { timeout });

async function uploadDisc(page, { title, studio = false, image = false } = {}) {
  await page.click("#uploadBtn");
  await page.setInputFiles("#audioFileInput", MP3);
  await until(page, () => document.getElementById("discTitle").value !== "");
  if (title) await page.fill("#discTitle", title);
  if (studio) {
    await page.click("#openStudioBtn");
    await until(page, () => document.getElementById("studioModal").open);
    if (image) {
      await page.click('.studio-tab[data-tab="image"]');
      await page.setInputFiles("#studioImageInput", JPG);
      await page.waitForTimeout(300);
    }
    await page.click('.studio-tab[data-tab="text"]');
    await page.fill("#sTitle", "Capa do Teste");
    await page.click("#studioApplyBtn");
    await until(page, () => !document.getElementById("studioModal").open);
  }
  const before = await page.evaluate(() => state.userDiscs.length);
  await page.click("#saveDiscBtn");
  await until(page, (n) => state.userDiscs.length === n + 1 && !document.getElementById("discModal").open, before);
}

(async () => {
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const desk = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  let backupPath;

  console.log("Site");

  await test("abre sem erros, sem rede externa e com as fontes locais", async () => {
    page = await open(desk);
    await page.evaluate(() => document.fonts.ready);
    const fonts = await page.evaluate(() => ["Cinzel", "Playfair Display", "Plus Jakarta Sans"]
      .map((f) => [f, document.fonts.check(`700 20px "${f}"`)]));
    for (const [f, ok] of fonts) assert(ok, `fonte ${f} não carregou`);
    assert((await page.locator(".album-card[data-id]").count()) >= 6, "acervo não apareceu");
    assert(page.errors.length === 0, "erros: " + page.errors.join(" | "));
    assert(page.external.length === 0, "requisições externas: " + page.external.join(", "));
  });

  await test("toca um disco do acervo (som sintetizado)", async () => {
    await page.click('.album-card[data-id="1"] [data-act="play"]');
    await until(page, () => state.isPlaying === true);
    await page.click("#playPauseBtn");
    await until(page, () => state.isPlaying === false);
  });

  await test("subir MP3 lê as tags ID3 (título, artista, ano e capa)", async () => {
    await page.click("#uploadBtn");
    await page.setInputFiles("#audioFileInput", MP3);
    await until(page, () => document.getElementById("discTitle").value !== "");
    const f = await page.evaluate(() => ({
      title: document.getElementById("discTitle").value,
      artist: document.getElementById("discArtist").value,
      year: document.getElementById("discYear").value,
      tag: document.getElementById("coverPreviewTag").textContent,
    }));
    assert(f.title === "Álbum de Teste", "título (vem do álbum): " + f.title);
    assert(f.artist === "Banda Exemplo", "artista: " + f.artist);
    assert(f.year === "1999", "ano: " + f.year);
    assert(/mp3|arquivo|id3/i.test(f.tag), "capa do MP3 não foi usada: " + f.tag);
    await page.click("#discModal .modal-footer [data-close-modal]");
    await until(page, () => !document.getElementById("discModal").open);
  });

  await test("estúdio de capa + salvar toca o MP3", async () => {
    await uploadDisc(page, { title: "Disco Um", studio: true, image: true });
    await until(page, () => state.isPlaying && audio.mode === "mp3" && audio.media.currentTime > 0.3);
    const d = await page.evaluate(() => ({ dur: audio.duration, cover: state.userDiscs[0].coverBlob.size }));
    near(d.dur, 8, 0.5, "duração");
    assert(d.cover > 1000, "capa vazia");
    assert((await page.evaluate(() => state.activeAlbum.title)) === "Disco Um", "disco ativo errado");
    assert((await page.textContent("#statusDisplay")).trim() === "TOCANDO", "status");
  });

  await test("pausa, barra de progresso e 45 RPM", async () => {
    await page.click("#playPauseBtn");
    await until(page, () => audio.media.paused);
    await page.evaluate(() => {
      const s = document.getElementById("seekSlider");
      s.value = Number(s.max) / 2;
      s.dispatchEvent(new Event("input"));
      s.dispatchEvent(new Event("change"));
    });
    near(await page.evaluate(() => audio.media.currentTime), 4, 0.6, "posição depois de pular");
    await page.click("#rpm45");
    await page.click("#playPauseBtn");
    await until(page, () => !audio.media.paused && Math.abs(audio.media.playbackRate - 45 / 33) < 0.05, null, 4000);
    await page.click("#rpm33");
  });

  await test("animação fluida (~60 fps) tocando", async () => {
    const fps = await page.evaluate(() => new Promise((res) => {
      let n = 0; const s = performance.now();
      (function f() { n++; if (performance.now() - s < 1000) requestAnimationFrame(f); else res(n); })();
    }));
    assert(fps >= 20, "fps baixo: " + fps); // CI sem GPU; no navegador real fica em ~60
  });

  await test("editar disco e manter depois de recarregar", async () => {
    await page.click('.album-card.is-mine >> nth=0 >> [data-act="edit"]');
    await until(page, () => document.getElementById("discModal").open);
    await page.fill("#discTitle", "Disco Um (Editado)");
    await page.click("#saveDiscBtn");
    await until(page, () => !document.getElementById("discModal").open);
    await uploadDisc(page, { title: "Disco Dois" });
    await page.reload();
    await until(page, () => typeof state !== "undefined" && state.userDiscs.length === 2);
    const titles = await page.evaluate(() => state.userDiscs.map((d) => d.title).sort());
    assert(titles.join() === "Disco Dois,Disco Um (Editado)", "títulos: " + titles);
    await page.click('.genre-btn[data-genre="mine"]');
    assert((await page.locator(".album-card[data-id]").count()) === 2, "filtro Minha Coleção");
    await page.click('.genre-btn[data-genre="all"]');
  });

  await test("exportar coleção (.vinylhaven)", async () => {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#exportBtn")]);
    assert(/\.vinylhaven$/.test(dl.suggestedFilename()), "nome: " + dl.suggestedFilename());
    backupPath = path.join(TMP, "colecao.vinylhaven");
    await dl.saveAs(backupPath);
    const head = fs.readFileSync(backupPath).subarray(0, 8).toString("latin1");
    assert(head === "VHAVEN01", "assinatura: " + head);
  });

  await test("importar em outro aparelho, ignorar repetidos e recusar arquivo errado", async () => {
    const other = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    const p2 = await open(other);
    await p2.setInputFiles("#importInput", backupPath);
    await until(p2, () => state.userDiscs.length === 2);
    const discs = await p2.evaluate(() => state.userDiscs.map((d) => [d.audioBlob.size, d.coverBlob.size, !!(d.coverDesign && d.coverDesign.imageBlob)]));
    assert(discs.every(([a, c]) => a > 30000 && c > 500), "blobs: " + JSON.stringify(discs));
    assert(discs.some((d) => d[2]), "a foto do estúdio não veio no backup");
    await p2.setInputFiles("#importInput", backupPath);
    await p2.waitForTimeout(500);
    assert((await p2.evaluate(() => state.userDiscs.length)) === 2, "duplicou discos");
    await p2.setInputFiles("#importInput", JPG);
    await until(p2, () => document.getElementById("toast").classList.contains("is-error") || /backup|válid|Vinyl/i.test(document.getElementById("toastMessage").textContent));
    await p2.click('.album-card.is-mine >> nth=0 >> [data-act="play"]');
    await until(p2, () => state.isPlaying && audio.media.currentTime > 0.2);
    assert(p2.errors.length === 0, "erros: " + p2.errors.join(" | "));
    await other.close();
  });

  await test("apagar disco que está tocando", async () => {
    await page.click('.album-card.is-mine >> nth=0 >> [data-act="play"]');
    await until(page, () => state.isPlaying);
    await page.click('.album-card.is-mine >> nth=0 >> [data-act="delete"]');
    await until(page, () => state.userDiscs.length === 1 && !state.activeAlbum);
    assert(page.errors.length === 0, "erros: " + page.errors.join(" | "));
  });

  console.log("Pontes dos apps (simuladas)");

  for (const plat of ["android", "ios", "mac"]) {
    await test(`${plat}: salvar arquivo em pedaços chega byte a byte`, async () => {
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
      const p = await open(ctx, {
        init: {
          arg: plat,
          fn: (plat) => {
            window.__files = {}; window.__done = []; window.__np = [];
            const store = (id, k, v) => {
              const f = (window.__files[id] = window.__files[id] || { chunks: [] });
              if (k === "chunk") f.chunks.push(v); else Object.assign(f, v);
            };
            if (plat === "android") {
              window.VinylHavenAndroid = {
                begin: (id, name, mime) => store(id, "meta", { name, mime }),
                append: (id, d) => store(id, "chunk", d),
                finish: (id) => window.__done.push(id),
                nowPlaying: (json) => window.__np.push(JSON.parse(json)),
              };
            } else {
              if (plat === "mac") window.vinylHavenPlatform = "mac";
              window.webkit = { messageHandlers: { vinylHaven: { postMessage: (m) => {
                if (m.action === "begin") store(m.id, "meta", { name: m.name, mime: m.mime });
                else if (m.action === "append") store(m.id, "chunk", m.data);
                else window.__done.push(m.id);
              } } } };
            }
          },
        },
      });
      assert((await p.evaluate(() => Native.platform)) === plat, "plataforma");
      assert(await p.evaluate((c) => document.documentElement.classList.contains(c), "in-app-" + plat), "classe in-app");
      const res = await p.evaluate(async () => {
        const n = 1000003; const bytes = new Uint8Array(n);
        for (let i = 0; i < n; i++) bytes[i] = (i * 7919 + (i >> 3)) & 255;
        await Native.saveFile(new Blob([bytes], { type: "application/x-test" }), "a.bin");
        const f = window.__files[window.__done[window.__done.length - 1]];
        const bin = atob(f.chunks.join(""));
        if (bin.length !== n) return "tamanho " + bin.length;
        for (let i = 0; i < n; i++) if (bin.charCodeAt(i) !== bytes[i]) return "diferença no byte " + i;
        return f.name === "a.bin" && f.mime === "application/x-test" && f.chunks.length > 1 ? "ok" : "meta " + JSON.stringify(f);
      });
      assert(res === "ok", res);
      await p.click("#uploadBtn");
      await until(p, () => document.getElementById("discModal").open);
      assert((await p.evaluate(() => window.vinylHavenBack())) === true, "voltar deveria fechar a janela");
      assert((await p.evaluate(() => window.vinylHavenBack())) === false, "voltar sem janela aberta");
      p.ctxForNext = ctx;
      if (plat === "android") page = p; else await ctx.close();
    });
  }

  await test("android: notificação recebe o que toca e os botões controlam o disco", async () => {
    const p = page;
    await uploadDisc(p, { title: "Disco Notificação" });
    await until(p, () => window.__np.some((n) => n.state === "playing" && n.title === "Disco Notificação"));
    const np = await p.evaluate(() => window.__np[window.__np.length - 1]);
    assert(np.seekable === true && np.duration > 7 && /^data:image\/jpeg/.test(np.artwork || ""), "dados: " + JSON.stringify({ ...np, artwork: (np.artwork || "").slice(0, 30) }));
    await p.evaluate(() => window.vinylHavenMedia("pause"));
    await until(p, () => !state.isPlaying && window.__np[window.__np.length - 1].state === "paused");
    await p.evaluate(() => window.vinylHavenMedia("seek", 5));
    near(await p.evaluate(() => audio.media.currentTime), 5, 0.3, "seek pela notificação");
    await p.evaluate(() => window.vinylHavenMedia("skip", -10));
    near(await p.evaluate(() => audio.media.currentTime), 0, 0.3, "voltar 10 s");
    await p.evaluate(() => window.vinylHavenMedia("toggle"));
    await until(p, () => state.isPlaying);
    await p.evaluate(() => window.vinylHavenMedia("stop"));
    await until(p, () => !state.isPlaying);
  });

  await test("abrir com Vinyl Haven: MP3 vira disco novo e .vinylhaven é importado", async () => {
    const p = page;
    const mp3 = fs.readFileSync(MP3).toString("base64");
    const ok = await p.evaluate(async (b64) => {
      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
      return window.vinylHavenOpenFile(url, "recebido.mp3", "audio/mpeg");
    }, mp3);
    assert(ok === true, "não abriu o MP3");
    await until(p, () => document.getElementById("discModal").open && document.getElementById("discTitle").value === "Álbum de Teste");
    await p.keyboard.press("Escape");
    const backup = fs.readFileSync(backupPath).toString("base64");
    await p.evaluate(async (b64) => {
      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
      return window.vinylHavenOpenFile(url, "colecao.vinylhaven", "application/octet-stream");
    }, backup);
    await until(p, () => state.userDiscs.some((d) => d.title === "Disco Um (Editado)"));
    const bad = await p.evaluate(() => window.vinylHavenOpenFile("data:text/plain,oi", "nota.txt", "text/plain"));
    assert(bad === false, "aceitou arquivo de texto");
    assert(p.errors.length === 0, "erros: " + p.errors.join(" | "));
    await p.ctxForNext.close();
  });

  console.log("Celular");

  await test("sem rolagem lateral e arrastar disco com o dedo até o toca-discos", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const m = await open(ctx, { mobile: true });
    assert((await m.evaluate(() => document.documentElement.scrollWidth)) <= 390, "página mais larga que a tela");
    const cdp = await ctx.newCDPSession(m);
    const c = m.locator('.album-card[data-id="2"] .album-cover');
    await c.scrollIntoViewIfNeeded();
    const b = await c.boundingBox();
    const x = b.x + b.width / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: b.y + b.height / 2 }] });
    await m.waitForTimeout(450);
    for (let i = 0; i < 120; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: 30 }] });
      await m.waitForTimeout(16);
    }
    const dz = await m.locator("#turntableDropZone").boundingBox();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: dz.x + dz.width / 2, y: dz.y + dz.height / 2 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await until(m, () => state.activeAlbum && String(state.activeAlbum.id) === "2");
    assert(m.errors.length === 0, "erros: " + m.errors.join(" | "));
    await ctx.close();
  });

  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`\n${passes} passaram, ${failures} falharam`);
  process.exit(failures ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
