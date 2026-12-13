"use strict";

/* ==========================================================================
   Native — ponte com os apps Android (WebView) e iOS (WKWebView).
   No navegador comum, salvar arquivo é um download normal.
   Dentro dos apps, os bytes são enviados em pedaços para o código nativo,
   que abre "Salvar em…" (Android e Mac) ou a folha de compartilhamento (iOS).
   ========================================================================== */

const Native = (() => {
  const android = window.VinylHavenAndroid || null;
  const ios = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.vinylHaven
    ? window.webkit.messageHandlers.vinylHaven
    : null;
  // O app do Mac usa a mesma ponte do iOS e se identifica por window.vinylHavenPlatform
  const platform = android ? "android" : ios ? (window.vinylHavenPlatform === "mac" ? "mac" : "ios") : "web";
  const CHUNK = 384 * 1024;

  if (platform !== "web") document.documentElement.classList.add("in-app", "in-app-" + platform);

  function toBase64(bytes) {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }

  function browserDownload(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  /** Salva um Blob como arquivo. Resolve quando os dados foram entregues. */
  async function saveFile(blob, name) {
    const mime = blob.type || "application/octet-stream";
    if (platform === "web") { browserDownload(blob, name); return; }
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const post = (action, extra) => {
      if (android) {
        if (action === "begin") android.begin(id, extra.name, extra.mime);
        else if (action === "append") android.append(id, extra.data);
        else android.finish(id);
      } else {
        ios.postMessage(Object.assign({ action, id }, extra));
      }
    };
    post("begin", { name, mime });
    for (let offset = 0; offset < blob.size; offset += CHUNK) {
      const bytes = new Uint8Array(await blob.slice(offset, offset + CHUNK).arrayBuffer());
      post("append", { data: toBase64(bytes) });
    }
    post("finish", {});
  }

  /** Só o Android precisa disso: no iOS o próprio WebKit usa a Media Session do site. */
  const hasNowPlaying = !!(android && android.nowPlaying);
  function nowPlaying(info) {
    if (hasNowPlaying) {
      try { android.nowPlaying(JSON.stringify(info)); } catch (err) { /* app antigo */ }
    }
  }

  return { platform, saveFile, hasNowPlaying, nowPlaying };
})();
