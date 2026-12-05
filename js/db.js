"use strict";

/* ==========================================================================
   DiscDB — persistência local dos discos do usuário (IndexedDB).
   Guarda o MP3 e a capa como Blob, então nada sai do navegador.
   ========================================================================== */

const DiscDB = (() => {
  const DB_NAME = "vinyl-haven";
  const STORE = "discs";
  const VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("IndexedDB indisponível neste navegador"));
        return;
      }
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error("Banco de dados bloqueado por outra aba"));
    });
    dbPromise.catch(() => { dbPromise = null; });
    return dbPromise;
  }

  async function run(mode, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      let result;
      if (request) request.onsuccess = () => { result = request.result; };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Transação abortada"));
    });
  }

  return {
    all: () => run("readonly", (store) => store.getAll()),
    put: (disc) => run("readwrite", (store) => store.put(disc)),
    remove: (id) => run("readwrite", (store) => store.delete(id)),
    persist: () => (navigator.storage && navigator.storage.persist ? navigator.storage.persist() : Promise.resolve(false)),
  };
})();
