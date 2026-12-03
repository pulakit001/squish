// Optional OCR layer. Uses a bundled Tesseract worker so text screenshots can
// be sent as text instead of pixels. Loaded only when Text mode is used.
(function (g) {
  "use strict";

  var worker = null, starting = null, onProgress = null;

  function url(path) {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getURL) return chrome.runtime.getURL(path);
    return path;
  }

  function start() {
    if (worker) return Promise.resolve(worker);
    if (starting) return starting;
    if (typeof Tesseract === "undefined") return Promise.reject(new Error("ocr-not-loaded"));

    starting = Tesseract.createWorker("eng", 1, {
      workerPath: url("vendor/worker.min.js"),
      corePath: url("vendor/"),
      langPath: url("vendor/tessdata"),
      workerBlobURL: false,
      logger: function (m) {
        if (!onProgress) return;
        if (m.status === "recognizing text") {
          onProgress("Reading text… " + Math.round((m.progress || 0) * 100) + "%");
        } else if (m.status) {
          onProgress("Starting OCR…");
        }
      }
    }).then(function (w) {
      worker = w;
      return w;
    }).catch(function (e) {
      starting = null;
      throw e;
    });

    return starting;
  }

  async function read(items, progress) {
    onProgress = progress || null;
    try {
      var w = await start();
      var parts = [];
      for (var i = 0; i < items.length; i++) {
        if (progress) progress("Reading pic " + (i + 1) + " of " + items.length + "…");
        var res = await w.recognize(items[i].url);
        var text = ((res && res.data && res.data.text) || "").replace(/\n{3,}/g, "\n\n").trim();
        if (text) parts.push((items.length > 1 ? "--- Pic " + (i + 1) + " ---\n" : "") + text);
      }
      return parts.join("\n\n");
    } catch (e) {
      if (worker) { try { await worker.terminate(); } catch (err) {} }
      worker = null; starting = null;
      throw e;
    } finally {
      onProgress = null;
    }
  }

  g.SquishOCR = { read: read };
})(self);
