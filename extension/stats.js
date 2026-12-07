// Anonymous usage counts for the stats portal.
//
// Sends: a random install id, the event name (install / active / squish), the
// extension version and the browser family.
// Never sends: images, file names, page URLs, page text, prompts or anything
// that identifies a person. Squish has no account, so there is nothing to link.
//
// Someone who does not want to send it turns it off in the popup under Tools.
// That sets shareStats = false and this file stops talking to the network.

var SquishStats = (function () {
  "use strict";

  var ENDPOINT = "https://squish-stats-en1x7e-preview.freebuff.site/api/ping";
  var SQUISH_GAP = 30 * 60 * 1000; // one "collage made" ping per half hour at most

  function store() {
    return (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) ? chrome.storage.local : null;
  }

  function read(keys) {
    return new Promise(function (resolve) {
      var s = store();
      if (!s) return resolve({});
      try {
        s.get(keys, function (v) { resolve(v || {}); });
      } catch (e) { resolve({}); }
    });
  }

  function write(patch) {
    var s = store();
    if (!s) return;
    try { s.set(patch); } catch (e) {}
  }

  function newId() {
    try { return crypto.randomUUID(); } catch (e) {}
    var out = "";
    for (var i = 0; i < 32; i++) out += "0123456789abcdef"[Math.floor(Math.random() * 16)];
    return "squish-" + out;
  }

  function browserName() {
    var ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
    if (/Firefox\//.test(ua)) return "firefox";
    if (/Edg\//.test(ua)) return "edge";
    if (/OPR\//.test(ua)) return "opera";
    if (/Brave/.test(ua)) return "brave";
    if (/Vivaldi/.test(ua)) return "vivaldi";
    if (/Arc\//.test(ua)) return "arc";
    if (/Chrome\//.test(ua)) return "chrome";
    if (/Safari\//.test(ua)) return "safari";
    return "other";
  }

  function version() {
    try { return (chrome.runtime.getManifest() || {}).version || null; } catch (e) { return null; }
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  // text/plain keeps this a "simple" request: no preflight, and it works from a
  // service worker with keepalive even while the popup is closing.
  function send(event, installId) {
    var body = JSON.stringify({
      event: event,
      installId: installId,
      version: version(),
      browser: browserName()
    });
    try {
      return fetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "text/plain;charset=UTF-8" },
        body: body,
        credentials: "omit",
        keepalive: true
      }).catch(function () {});
    } catch (e) {
      return Promise.resolve();
    }
  }

  async function track(event) {
    if (event !== "install" && event !== "active" && event !== "squish") return;

    var v = await read(["shareStats", "installId", "statsDay", "statsSquish"]).catch(function () { return {}; });
    if (v.shareStats === false) return;

    var patch = {};
    var id = v.installId;
    if (!id) {
      id = newId();
      patch.installId = id;
    }

    if (event === "active" && v.statsDay === today()) {
      if (Object.keys(patch).length) write(patch);
      return;
    }

    if (event === "squish") {
      if (v.statsSquish && Date.now() - v.statsSquish < SQUISH_GAP) {
        if (Object.keys(patch).length) write(patch);
        return;
      }
      patch.statsSquish = Date.now();
    }

    if (event === "active") patch.statsDay = today();
    if (Object.keys(patch).length) write(patch);

    try { await send(event, id); } catch (e) {}
  }

  return { track: track };
})();
