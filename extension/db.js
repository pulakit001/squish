// Tiny IndexedDB helper shared by the popup and the background worker.
// Stores the current image set so closing the popup doesn't lose work.
(function (g) {
  "use strict";

  var NAME = "squish-db", VERSION = 1, dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      if (!g.indexedDB) { reject(new Error("no indexedDB")); return; }
      var req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains("workspace")) db.createObjectStore("workspace");
        if (!db.objectStoreNames.contains("pending")) db.createObjectStore("pending");
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbp;
  }

  function run(store, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, mode), req = fn(tx.objectStore(store));
        tx.oncomplete = function () { resolve(req && req.result); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  async function save(items) {
    try {
      var payload = items.map(function (it) {
        return { id: it.id, name: (it.file && it.file.name) || "image", type: (it.file && it.file.type) || "image/png", blob: it.file };
      });
      await run("workspace", "readwrite", function (s) { return s.put(payload, "items"); });
    } catch (e) { /* persistence is a nice-to-have, never break the popup */ }
  }

  async function load() {
    try {
      var data = await run("workspace", "readonly", function (s) { return s.get("items"); });
      return Array.isArray(data) ? data : [];
    } catch (e) { return []; }
  }

  async function clear() {
    try { await run("workspace", "readwrite", function (s) { return s.delete("items"); }); } catch (e) {}
  }

  async function addPending(files) {
    try {
      var old = await run("pending", "readonly", function (s) { return s.get("files"); });
      var list = Array.isArray(old) ? old : [];
      list = list.concat(files).slice(-24);
      await run("pending", "readwrite", function (s) { return s.put(list, "files"); });
    } catch (e) {}
  }

  async function takePending() {
    try {
      var list = await run("pending", "readonly", function (s) { return s.get("files"); });
      await run("pending", "readwrite", function (s) { return s.delete("files"); });
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  g.SquishDB = { save: save, load: load, clear: clear, addPending: addPending, takePending: takePending };
})(self);
