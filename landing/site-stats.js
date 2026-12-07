// One anonymous page-view ping per page load, so the stats portal can show
// how many people look at the site. A random visitor id in localStorage, the
// path, and the referring host — no cookies, no fingerprinting, no third party.
(function () {
  try {
    var ENDPOINT = "https://squish-stats-en1x7e-preview.freebuff.site/api/hit";

    var id = null;
    try { id = localStorage.getItem("squish_vid"); } catch (e) {}
    if (!id) {
      id = "v-" + (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
      try { localStorage.setItem("squish_vid", id); } catch (e) {}
    }
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return; // keeps the request valid, never sends junk

    var ref = "";
    try { if (document.referrer) ref = new URL(document.referrer).hostname; } catch (e) {}

    fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ visitor: id, path: location.pathname, referrer: ref }),
      credentials: "omit",
      keepalive: true
    }).catch(function () {});
  } catch (e) {}
})();
