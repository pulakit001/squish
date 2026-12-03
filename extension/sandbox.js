// HEIC/HEIF conversion runs in a sandboxed page because heic2any needs
// `new Function` (via its Emscripten build), which MV3 extension pages block.
// The popup posts the file bytes here and gets a JPEG back.
(function () {
  "use strict";

  window.addEventListener("message", async function (event) {
    var data = event.data || {};
    if (data.type !== "squish-heic" || !data.buf) return;

    try {
      var out = await heic2any({
        blob: new Blob([data.buf], { type: "image/heic" }),
        toType: "image/jpeg",
        quality: 0.92
      });
      var blob = Array.isArray(out) ? out[0] : out;
      var buf = await blob.arrayBuffer();
      parent.postMessage({ type: "squish-heic-ok", id: data.id, buf: buf }, "*");
    } catch (err) {
      parent.postMessage({
        type: "squish-heic-fail",
        id: data.id,
        err: String(err && err.message ? err.message : err)
      }, "*");
    }
  });

  parent.postMessage({ type: "squish-heic-ready" }, "*");
})();
