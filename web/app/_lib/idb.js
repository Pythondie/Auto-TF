"use client";

// Kho key-value nho tren IndexedDB cho du lieu LON (danh sach hang nghin kenh) - localStorage chi ~5 MB
// va chan luong chinh khi ghi. Loi / trinh duyet chan IndexedDB -> roi ve bo nho tam (van chay binh thuong).
const DB_NAME = "tocvinhuni";
const STORE = "kv";
const memory = new Map();
let dbPromise = null;

function open() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  dbPromise ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function run(mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    if (!db) return reject(new Error("no-idb"));
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export async function idbGet(key) {
  try {
    return await run("readonly", (s) => s.get(key));
  } catch {
    return memory.get(key);
  }
}

export async function idbSet(key, value) {
  memory.set(key, value);
  try {
    await run("readwrite", (s) => s.put(value, key));
  } catch { /* het dung luong / bi chan -> chi giu trong bo nho */ }
}
