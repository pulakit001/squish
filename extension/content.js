// Intercepts pasting or dropping 2+ images on supported chat sites and offers
// to merge them into one collage. If "auto-squish" is on, it just does it.
(function () {
  "use strict";
  var settings = { autoSquish: false, opt: null };
  var passing = false, busy = false;

  function applySettings(v) {
    if (!v) return;
    if (typeof v.autoSquish === "boolean") settings.autoSquish = v.autoSquish;
    if (v.opt && typeof v.opt === "object") settings.opt = v.opt;
  }

  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(["autoSquish", "opt"], applySettings);
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== "local") return;
      var v = {};
      if (changes.autoSquish) v.autoSquish = changes.autoSquish.newValue;
      if (changes.opt) v.opt = changes.opt.newValue;
      applySettings(v);
    });
  }

  function opts() {
    var o = settings.opt || {};
    return {
      width: o.width || 1024,
      cols: o.cols || 0,
      gap: o.gap == null ? 6 : o.gap,
      fit: o.fit || "contain",
      num: o.num !== false,
      model: o.model || "claude",
      budget: o.budget || 0,
      trim: o.trim !== false,
      downscale: o.downscale !== false
    };
  }

  function imageFiles(dt) {
    return Array.prototype.filter.call((dt && dt.files) || [], function (f) {
      return f.type.indexOf("image/") === 0;
    });
  }

  function onEvent(e) {
    if (passing || busy) return;
    var files = imageFiles(e.type === "paste" ? e.clipboardData : e.dataTransfer);
    if (files.length < 2) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    ask(files, e.type, e.target);
  }
  document.addEventListener("paste", onEvent, true);
  document.addEventListener("drop", onEvent, true);

  function replay(type, target, files) {
    var dt = new DataTransfer();
    files.forEach(function (f) { dt.items.add(f); });
    var ev = type === "paste"
      ? new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })
      : new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true });
    // Firefox ignores clipboardData in the ClipboardEvent constructor, so the
    // replayed paste would arrive empty. Define it on the event itself.
    if (type === "paste" && !ev.clipboardData) {
      try { Object.defineProperty(ev, "clipboardData", { get: function () { return dt; } }); } catch (e) {}
    }
    passing = true;
    try {
      (target && target.isConnected ? target : document.activeElement || document.body).dispatchEvent(ev);
    } finally { passing = false; }
  }

  function insert(res, type, target) {
    return new Promise(function (resolve) {
      var bp = new Promise(function (r) { res.canvas.toBlob(r, "image/png"); });
      var cb = null;
      try { cb = navigator.clipboard.write([new ClipboardItem({ "image/png": bp })]); } catch (e) {}
      bp.then(async function (blob) {
        replay(type, target, [new File([blob], "collage.png", { type: "image/png" })]);
        try { if (!cb) throw 0; await cb; } catch (e) {}
        resolve();
      });
    });
  }

  function toast(msg, ms) {
    var host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647";
    var sh = host.attachShadow({ mode: "open" });
    sh.innerHTML = '<style>.t{font:700 13px/1.4 Nunito,ui-rounded,"Trebuchet MS",system-ui,sans-serif;' +
      'background:#fffdf8;color:#2d2438;border:2.5px solid #2d2438;border-radius:14px;' +
      'padding:10px 14px;box-shadow:4px 4px 0 #2d2438;max-width:280px}</style>' +
      '<div class="t" role="status"></div>';
    sh.querySelector(".t").textContent = msg;
    document.documentElement.appendChild(host);
    setTimeout(function () { host.remove(); }, ms || 2600);
    return host;
  }

  function autoSquish(files, type, target) {
    busy = true;
    toast("Squishing " + files.length + " pics into one…", 6000);
    Promise.all(files.map(function (f) { return Collage.load(f, opts()); }))
      .then(function (items) {
        var res = Collage.build(items, opts());
        return insert(res, type, target).then(function () {
          toast("Squished! " + (res.before - res.after > 0 ? "Saved about " + (res.before - res.after).toLocaleString("en-US") + " tokens." : "Pasted the collage."));
        });
      })
      .catch(function () { replay(type, target, files); toast("Couldn’t squish those, so I added the originals."); })
      .then(function () { busy = false; });
  }

  function ask(files, type, target) {
    if (settings.autoSquish) { autoSquish(files, type, target); return; }

    busy = true;
    var host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647";
    var sh = host.attachShadow({ mode: "open" });
    sh.innerHTML = '<style>' +
      '.c{font:600 14px/1.4 Nunito,ui-rounded,"Trebuchet MS",system-ui,sans-serif;background:#fffdf8;color:#2d2438;' +
      'border:2.5px solid #2d2438;border-radius:18px;padding:14px 16px;width:300px;box-shadow:4px 4px 0 #2d2438}' +
      'p{margin:0 0 4px}.t{font-weight:800;font-size:16px}.s{opacity:.75;margin-bottom:10px}.b{display:flex;gap:8px}' +
      'button{font:inherit;font-weight:800;border-radius:12px;padding:7px 14px;cursor:pointer;border:2px solid #2d2438;' +
      'background:#ff9ebb;color:#2d2438;box-shadow:0 3px 0 #2d2438}' +
      'button:active{transform:translateY(3px);box-shadow:none}button.g{background:#fff}' +
      'button:disabled{opacity:.5;cursor:default}' +
      '.a{display:flex;align-items:center;gap:7px;margin:0 0 10px;font-size:12px;opacity:.8;cursor:pointer}' +
      '.a input{width:15px;height:15px;margin:0;accent-color:#2d2438}' +
      '</style>' +
      '<div class="c"><p class="t"></p><p class="s">Working out the savings…</p>' +
      '<label class="a"><input type="checkbox" id="a"> Always squish on this site</label>' +
      '<div class="b"><button id="m" disabled>Squish them!</button><button id="k" class="g">Nope</button></div></div>';
    document.documentElement.appendChild(host);

    var $ = function (s) { return sh.querySelector(s); };
    $(".t").textContent = "Squish found " + files.length + " pics!";
    var res = null;
    function close() { host.remove(); busy = false; }

    Promise.all(files.map(function (f) { return Collage.load(f, opts()); })).then(function (items) {
      res = Collage.build(items, opts());
      var saved = Math.max(0, res.before - res.after);
      var pct = Math.round((1 - res.after / res.before) * 100);
      $(".s").textContent = saved > 0
        ? "Squish them into one? Saves about " + saved.toLocaleString("en-US") + " tokens (" + pct + "%)."
        : "Merging won’t save tokens here, but it still makes one tidy image.";
      $("#m").disabled = false;
    }).catch(function () { $(".s").textContent = "Couldn’t read the images."; });

    $("#k").onclick = function () { close(); replay(type, target, files); };
    $("#m").onclick = async function () {
      if (!res) return;
      if ($("#a").checked && typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ autoSquish: true });
      }
      $("#m").disabled = true; $("#k").disabled = true;
      await insert(res, type, target);
      $(".s").textContent = "Added the collage.";
      toast("Squished! " + (res.before - res.after > 0 ? "Saved about " + (res.before - res.after).toLocaleString("en-US") + " tokens." : "Added the collage."));
      setTimeout(close, 900);
    };
  }
})();
