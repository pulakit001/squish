(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var MAX_IMAGES = 12;

  var DEFAULT_OPT = {
    model: "claude",
    budget: 0,
    width: 1024,
    cols: 0,
    num: true,
    fit: "contain",
    gap: 6,
    trim: true,
    downscale: true,
    format: "image/jpeg",
    quality: 0.85,
    template: "auto",
    annotations: []
  };

  var TEMPLATES = {
    auto:    { width: 1024, cols: 0, fit: "contain", num: true,  gap: 6 },
    grid2:   { width: 1024, cols: 2, fit: "cover",   num: true,  gap: 5 },
    row3:    { width: 1568, cols: 3, fit: "cover",   num: true,  gap: 5 },
    grid9:   { width: 1024, cols: 3, fit: "cover",   num: true,  gap: 4 },
    contact: { width: 1568, cols: 4, fit: "cover",   num: false, gap: 3 },
    story:   { width: 512,  cols: 1, fit: "cover",   num: false, gap: 4 }
  };

  var opt = Object.assign({}, DEFAULT_OPT);
  var items = [], last = null, history = [], busy = false, seq = 0;
  var compareOn = false, dragFrom = -1, ann = null;
  var fmt = function (n) { return Number(n || 0).toLocaleString("en-US"); };

  var storage = (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) ? chrome.storage.local : null;
  var DB = (typeof SquishDB !== "undefined") ? SquishDB : {
    save: async function () {}, load: async function () { return []; },
    clear: async function () {}, takePending: async function () { return []; }
  };

  function getSetting(key, def, cb) {
    if (storage) {
      storage.get(key, function (v) {
        cb(v && Object.prototype.hasOwnProperty.call(v, key) ? v[key] : def);
      });
      return;
    }
    try {
      var raw = localStorage.getItem("squish:" + key);
      cb(raw ? JSON.parse(raw) : def);
    } catch (e) { cb(def); }
  }

  function setSetting(key, val) {
    if (storage) { var o = {}; o[key] = val; storage.set(o); return; }
    try { localStorage.setItem("squish:" + key, JSON.stringify(val)); } catch (e) {}
  }

  function mood(m) { document.body.dataset.mood = m; }
  function say(t) { $("bubble").textContent = t; }
  function poke(c) {
    var m = $("mascot");
    m.classList.remove("jig", "squish");
    void m.getBoundingClientRect();
    m.classList.add(c);
  }
  function frame() {
    return new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 0); }); });
  }
  function tween(el, to) {
    var from = +el.dataset.v || 0, t0 = performance.now();
    el.dataset.v = to;
    (function f(t) {
      var k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  }
  function bar(pct, fresh) {
    var f = $("fill");
    if (!fresh) { f.style.width = pct + "%"; return; }
    f.style.width = "0%";
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { f.style.width = pct + "%"; });
    });
  }

  function showLoading(text) {
    $("loading").hidden = false;
    $("loadText").textContent = text || "Working…";
    document.body.setAttribute("data-busy", "");
  }
  function hideLoading() {
    $("loading").hidden = true;
    document.body.removeAttribute("data-busy");
  }

  var optTimer = null, wsTimer = null;
  function saveOptSoon() {
    clearTimeout(optTimer);
    optTimer = setTimeout(function () { setSetting("opt", opt); }, 220);
  }
  function saveWorkspaceSoon() {
    clearTimeout(wsTimer);
    wsTimer = setTimeout(function () {
      if (items.length) DB.save(items); else DB.clear();
    }, 320);
  }

  function pushHistory() {
    history.push(items.slice());
    if (history.length > 20) history.shift();
    $("undo").hidden = false;
  }
  function undo() {
    if (!history.length) return;
    items = history.pop();
    $("undo").hidden = !history.length;
    refresh();
  }

  function updateLimit() {
    var full = items.length >= MAX_IMAGES;
    $("limit").textContent = items.length + "/" + MAX_IMAGES;
    $("limit").classList.toggle("full", full);
  }

  function isHeic(file) {
    return /heic|heif/i.test(file.type || "") || /\.(heic|heif)$/i.test(file.name || "");
  }

  var heicFrame = null, heicSeq = 0, heicReady = null;

  function ensureHeicFrame() {
    if (heicFrame) return heicFrame;
    var f = document.createElement("iframe");
    f.hidden = true;
    f.title = "Squish image converter";
    f.src = "sandbox.html";
    heicReady = new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        window.removeEventListener("message", onMsg);
        reject(new Error("HEIC converter did not start."));
      }, 6000);
      function onMsg(e) {
        if (e.source !== f.contentWindow) return;
        if (!e.data || e.data.type !== "squish-heic-ready") return;
        clearTimeout(timer);
        window.removeEventListener("message", onMsg);
        resolve();
      }
      window.addEventListener("message", onMsg);
    });
    heicFrame = f;
    document.body.appendChild(f);
    return f;
  }

  async function convertHeic(file) {
    ensureHeicFrame();
    await heicReady;
    var buf = await file.arrayBuffer();
    var id = ++heicSeq;
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        window.removeEventListener("message", onMsg);
        reject(new Error("HEIC conversion timed out."));
      }, 30000);
      function onMsg(e) {
        if (e.source !== heicFrame.contentWindow || !e.data || e.data.id !== id) return;
        clearTimeout(timer);
        window.removeEventListener("message", onMsg);
        if (e.data.type === "squish-heic-ok") {
          var name = (file.name || "image").replace(/\.(heic|heif)$/i, ".jpg");
          resolve(new File([e.data.buf], name, { type: "image/jpeg" }));
        } else {
          reject(new Error(e.data.err || "HEIC conversion failed."));
        }
      }
      window.addEventListener("message", onMsg);
      heicFrame.contentWindow.postMessage({ type: "squish-heic", id: id, buf: buf }, "*");
    });
  }

  // Safari (and newer Chrome) can decode HEIC/HEIF directly. Try that before
  // the sandboxed converter, which Firefox and Safari don't always run.
  async function nativeDecode(file) {
    if (typeof createImageBitmap !== "function") return null;
    try {
      var bmp = await createImageBitmap(file);
      var c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext("2d").drawImage(bmp, 0, 0);
      if (bmp.close) bmp.close();
      var out = await new Promise(function (r) { c.toBlob(r, "image/jpeg", 0.92); });
      if (!out) return null;
      var name = (file.name || "image").replace(/\.(heic|heif)$/i, ".jpg");
      return new File([out], name, { type: "image/jpeg" });
    } catch (e) { return null; }
  }

  async function normalizeFile(file) {
    if (!isHeic(file)) return file;
    var native = await nativeDecode(file);
    if (native) return native;
    try { return await convertHeic(file); }
    catch (e) { return file; }
  }

  async function addFiles(list, silent) {
    var files = Array.prototype.slice.call(list || []).filter(function (f) {
      return f && ((f.type && f.type.indexOf("image/") === 0) || /\.(png|jpe?g|webp|gif|avif|heic)$/i.test(f.name || ""));
    });
    if (!files.length) {
      if (!silent) { mood("meh"); say("Those don’t look like image files."); }
      return;
    }
    if (items.length >= MAX_IMAGES) {
      if (!silent) { mood("meh"); say(MAX_IMAGES + " pics is the limit. Squish these, then start a new one."); }
      return;
    }

    var room = MAX_IMAGES - items.length;
    var skipped = files.length > room;
    files = files.slice(0, room);
    if (!silent) pushHistory();

    if (!silent) { mood("wow"); say("Ooh, pics! One sec…"); poke("jig"); }
    busy = true;
    showLoading("Reading pics…");

    var failed = 0;
    for (var i = 0; i < files.length; i++) {
      $("loadText").textContent = "Reading pic " + (i + 1) + " of " + files.length + "…";
      await frame();
      try {
        var f = await normalizeFile(files[i]);
        var it = await Collage.load(f, { trim: opt.trim, downscale: opt.downscale });
        it.url = URL.createObjectURL(f);
        it.file = f;
        it.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        items.push(it);
      } catch (e) { failed++; }
    }

    busy = false;
    hideLoading();
    await refresh();

    if (failed) {
      mood("meh");
      say("Couldn’t read " + failed + " pic" + (failed > 1 ? "s" : "") + ". HEIC? Try JPG or PNG.");
    } else if (skipped) {
      mood("meh");
      say(MAX_IMAGES + " pics is the limit — I added the first " + files.length + ".");
    }
  }

  async function reloadImages() {
    if (!items.length) return;
    busy = true;
    showLoading("Re-reading pics…");
    for (var i = 0; i < items.length; i++) {
      $("loadText").textContent = "Re-reading pic " + (i + 1) + " of " + items.length + "…";
      await frame();
      try {
        var it = await Collage.load(items[i].file, { trim: opt.trim, downscale: opt.downscale });
        it.url = items[i].url;
        it.file = items[i].file;
        it.id = items[i].id;
        items[i] = it;
      } catch (e) {}
    }
    busy = false;
    hideLoading();
    await refresh();
  }

  function thumbs() {
    var ul = $("thumbs");
    ul.textContent = "";
    items.forEach(function (it, i) {
      var li = document.createElement("li");
      li.draggable = true;
      li.dataset.i = i;

      var img = document.createElement("img");
      img.src = it.url; img.alt = "Pic " + (i + 1);
      var n = document.createElement("span");
      n.className = "n"; n.textContent = i + 1;
      var tb = document.createElement("div");
      tb.className = "tb";

      [["‹", "left", "Move earlier"], ["×", "del", "Remove"], ["›", "right", "Move later"]].forEach(function (b) {
        var bt = document.createElement("button");
        bt.type = "button"; bt.textContent = b[0]; bt.dataset.a = b[1]; bt.dataset.i = i;
        bt.setAttribute("aria-label", b[2] + " (pic " + (i + 1) + ")");
        tb.appendChild(bt);
      });

      li.append(img, n, tb);

      li.addEventListener("dragstart", function (e) {
        dragFrom = i;
        li.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
        try { e.dataTransfer.setData("text/plain", String(i)); } catch (err) {}
      });
      li.addEventListener("dragover", function (e) {
        if (dragFrom < 0) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        li.classList.add("dragover");
      });
      li.addEventListener("dragleave", function () { li.classList.remove("dragover"); });
      li.addEventListener("drop", function (e) {
        e.preventDefault();
        li.classList.remove("dragover");
        var from = dragFrom;
        dragFrom = -1;
        if (from < 0 || from === i) return;
        pushHistory();
        var moved = items.splice(from, 1)[0];
        items.splice(i, 0, moved);
        refresh();
      });
      li.addEventListener("dragend", function () {
        dragFrom = -1;
        li.classList.remove("dragging");
        Array.prototype.forEach.call(ul.children, function (x) { x.classList.remove("dragover"); });
      });

      ul.appendChild(li);
    });
  }

  function renderEmpty() {
    last = null;
    seq++;
    $("stage").textContent = "";
    $("reward").hidden = true;
    $("breakdown").textContent = "";
    $("autonote").hidden = true;
    $("compare").hidden = true;
    $("compareBtn").hidden = true;
    $("copy").disabled = true;
    $("save").disabled = true;
    $("clear").hidden = true;
    document.body.removeAttribute("data-has");
    mood("sleep");
    say("zzz… drop some pics in and I’ll squish them into one!");
    compareOn = false;
    thumbs(); updateLimit(); saveWorkspaceSoon();
    $("undo").hidden = !history.length;
  }

  async function refresh() {
    var my = ++seq;
    thumbs(); updateLimit(); saveWorkspaceSoon();
    $("undo").hidden = !history.length;

    if (!items.length) { renderEmpty(); return; }

    $("copy").disabled = false;
    $("save").disabled = false;
    $("clear").hidden = false;
    document.body.setAttribute("data-has", "");
    showLoading("Squishing…");
    await frame();
    if (my !== seq) return;

    var r;
    try {
      r = Collage.build(items, opt);
    } catch (e) {
      hideLoading();
      mood("meh");
      say("Something went wrong squishing those. Try smaller pics.");
      return;
    }
    if (my !== seq) return;

    last = r;
    hideLoading();
    drawStage(r);
    updateReward(r);
    if (typeof SquishStats !== "undefined") SquishStats.track("squish");
  }

  function coverCanvas(src, W, H) {
    var c = document.createElement("canvas");
    c.width = W; c.height = H;
    var ctx = c.getContext("2d");
    var s = Math.max(W / src.width, H / src.height);
    var w = src.width * s, h = src.height * s;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
    return c;
  }

  function drawStage(r) {
    var stage = $("stage");
    stage.textContent = "";

    if (compareOn && items.length > 1) {
      var before = Collage.build(items, Object.assign({}, opt, {
        budget: 0,
        width: Collage.preset(opt.model).maxDim,
        trim: false,
        annotations: [],
        num: false
      }));
      var wrap = document.createElement("div");
      wrap.className = "compare-stage";
      var beforeCanvas = coverCanvas(before.canvas, r.W, r.H);
      beforeCanvas.className = "before";
      beforeCanvas.setAttribute("aria-hidden", "true");
      r.canvas.className = "after";
      r.canvas.setAttribute("aria-label", "Squished collage");
      wrap.appendChild(beforeCanvas);
      wrap.appendChild(r.canvas);
      stage.appendChild(wrap);
      $("compare").hidden = false;
      applyCompare();
    } else {
      r.canvas.setAttribute("aria-label", "Squished collage");
      stage.appendChild(r.canvas);
      $("compare").hidden = true;
    }

    $("compareBtn").hidden = items.length < 2;
    $("compareBtn").textContent = compareOn ? "hide comparison" : "before / after";
  }

  function applyCompare() {
    var after = document.querySelector(".compare-stage .after");
    var v = +$("compareRange").value;
    if (after) after.style.clipPath = "inset(0 0 0 " + (100 - v) + "%)";
  }

  function updateReward(r) {
    if (items.length < 2) {
      $("reward").hidden = true;
      $("breakdown").textContent = "";
      $("autonote").hidden = true;
      mood("curious");
      say("Add one more and I can start squishing.");
      return;
    }

    var fresh = $("reward").hidden;
    $("reward").hidden = false;
    var pct = Math.max(0, r.pct), saved = Math.max(0, r.before - r.after);

    tween($("pct"), pct);
    tween($("saved"), saved);
    tween($("from"), r.before);
    tween($("to"), r.after);
    bar(pct, fresh);

    if (r.auto) {
      $("autonote").hidden = false;
      $("autonote").textContent = "Auto: " + r.layout.width + "px · " + r.layout.cols +
        " col" + (r.layout.cols > 1 ? "s" : "") + " · " + r.layout.cell + "px tiles" +
        (r.overBudget ? " · closest fit to " + fmt(opt.budget) : " · fits " + fmt(opt.budget) + " tokens");
    } else {
      $("autonote").hidden = true;
    }

    var list = $("breakdown");
    list.textContent = "";
    (r.per || []).forEach(function (p, i) {
      var li = document.createElement("li");
      var n = document.createElement("span"); n.textContent = "#" + (i + 1);
      var b = document.createElement("b"); b.textContent = fmt(p.tokens);
      li.appendChild(n); li.appendChild(b);
      if (p.trimmed && opt.trim) { var t = document.createElement("i"); t.textContent = "✂"; li.appendChild(t); }
      list.appendChild(li);
    });

    if (saved > 0) {
      mood("happy");
      say("Squished! That’s " + fmt(saved) + " fewer tokens to pay for.");
      if (fresh) poke("squish");
    } else if (r.overBudget) {
      mood("meh");
      say("Even the smallest layout is over budget. Try fewer pics or a bigger budget.");
    } else {
      mood("meh");
      say("Hmm, no savings this time. Try Small, a token budget, or fewer pics.");
    }
  }

  function mark(groupId, value) {
    var g = $(groupId);
    if (!g) return;
    Array.prototype.forEach.call(g.querySelectorAll("button"), function (b) {
      b.classList.toggle("on", b.dataset.v === value);
    });
  }

  function syncUI() {
    mark("models", opt.model);
    mark("budget", String(opt.budget));
    mark("size", String(opt.width));
    mark("cols", String(opt.cols));
    mark("formats", opt.format);
    mark("templates", opt.template);

    var maxDim = Collage.preset(opt.model).maxDim;
    Array.prototype.forEach.call($("size").children, function (b) {
      b.disabled = +b.dataset.v > maxDim || opt.budget > 0;
    });
    Array.prototype.forEach.call($("cols").children, function (b) {
      b.disabled = opt.budget > 0;
    });

    $("trim").checked = !!opt.trim;
    $("num").checked = !!opt.num;
    $("crop").checked = opt.fit === "cover";
    $("downscale").checked = !!opt.downscale;
    $("quality").value = Math.round((opt.quality || 0.85) * 100);
    $("qval").textContent = $("quality").value + "%";
    $("copy").disabled = !items.length;
    $("save").disabled = !items.length;
    $("undo").hidden = !history.length;
  }

  function chipGroup(id, fn) {
    $(id).addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || b.disabled) return;
      fn(b.dataset.v);
      syncUI();
      saveOptSoon();
      refresh();
    });
  }

  chipGroup("models", function (v) {
    opt.model = v;
    var p = Collage.preset(v);
    if (opt.width > p.maxDim) opt.width = p.maxDim;
  });

  chipGroup("budget", function (v) {
    opt.budget = +v;
  });

  chipGroup("size", function (v) {
    opt.width = +v;
    opt.template = "custom";
  });

  chipGroup("cols", function (v) {
    opt.cols = +v;
    opt.template = "custom";
  });

  chipGroup("formats", function (v) {
    opt.format = v;
  });

  chipGroup("templates", function (v) {
    var t = TEMPLATES[v];
    if (!t) return;
    opt.template = v;
    opt.budget = 0;
    opt.width = Math.min(t.width, Collage.preset(opt.model).maxDim);
    opt.cols = t.cols;
    opt.fit = t.fit;
    opt.num = t.num;
    opt.gap = t.gap;
  });

  $("trim").addEventListener("change", function () { opt.trim = this.checked; saveOptSoon(); refresh(); });
  $("num").addEventListener("change", function () { opt.num = this.checked; saveOptSoon(); refresh(); });
  $("crop").addEventListener("change", function () { opt.fit = this.checked ? "cover" : "contain"; saveOptSoon(); refresh(); });
  $("downscale").addEventListener("change", function () { opt.downscale = this.checked; saveOptSoon(); reloadImages(); });

  $("quality").addEventListener("input", function () {
    opt.quality = +this.value / 100;
    $("qval").textContent = this.value + "%";
    saveOptSoon();
  });

  $("compareRange").addEventListener("input", applyCompare);
  $("compareBtn").addEventListener("click", function () {
    compareOn = !compareOn;
    if (compareOn) $("compareRange").value = 100;
    refresh();
  });

  $("file").addEventListener("change", function (e) {
    addFiles(e.target.files);
    e.target.value = "";
  });
  document.addEventListener("dragover", function (e) { e.preventDefault(); document.body.classList.add("over"); });
  document.addEventListener("dragleave", function (e) { if (!e.relatedTarget) document.body.classList.remove("over"); });
  document.addEventListener("drop", function (e) {
    if (e.target.closest && e.target.closest(".modal")) return;
    e.preventDefault();
    document.body.classList.remove("over");
    addFiles(e.dataTransfer.files);
  });
  document.addEventListener("paste", function (e) {
    addFiles(e.clipboardData && e.clipboardData.files);
  });

  $("thumbs").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var i = +b.dataset.i, a = b.dataset.a;
    pushHistory();
    if (a === "del") {
      items.splice(i, 1);
    } else {
      var j = a === "left" ? i - 1 : i + 1;
      if (j < 0 || j >= items.length) { history.pop(); $("undo").hidden = !history.length; return; }
      var t = items[i]; items[i] = items[j]; items[j] = t;
    }
    refresh();
  });

  $("clear").addEventListener("click", function () {
    pushHistory();
    items = [];
    opt.annotations = [];
    compareOn = false;
    saveOptSoon();
    refresh();
  });
  $("undo").addEventListener("click", undo);

  function blob(type) {
    return new Promise(function (r) {
      last.canvas.toBlob(r, type, type === "image/png" ? undefined : opt.quality);
    });
  }

  $("copy").addEventListener("click", async function () {
    if (!last) return;
    try {
      var p = new Promise(function (r) { last.canvas.toBlob(r, "image/png"); });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": p })]);
      mood("happy"); poke("squish"); say("Copied! Paste it into your chat.");
    } catch (e) {
      mood("meh"); say("Couldn’t copy that one. Try Save instead?");
    }
  });

  $("save").addEventListener("click", async function () {
    if (!last) return;
    var type = opt.format || "image/jpeg";
    var ext = type === "image/webp" ? "webp" : type === "image/png" ? "png" : "jpg";
    var b = await blob(type);
    if (!b) { mood("meh"); say("Couldn’t save that one."); return; }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = "squish-collage." + ext;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    mood("happy"); poke("squish");
    say("Saved! " + Math.round(b.size / 1024) + " KB.");
  });

  $("grab").addEventListener("click", function () {
    if (typeof chrome === "undefined" || !chrome.tabs || !chrome.tabs.captureVisibleTab) {
      say("Grab tab only works in the installed extension."); return;
    }
    chrome.tabs.captureVisibleTab(null, { format: "jpeg", quality: 92 }, async function (dataUrl) {
      if (chrome.runtime.lastError || !dataUrl) {
        mood("meh"); say("Couldn’t grab this tab. Open a normal web page first."); return;
      }
      try {
        var b = await (await fetch(dataUrl)).blob();
        await addFiles([new File([b], "tab.jpg", { type: "image/jpeg" })]);
      } catch (e) { mood("meh"); say("Couldn’t grab this tab."); }
    });
  });

  $("autoSquish").addEventListener("change", function () {
    setSetting("autoSquish", this.checked);
    say(this.checked ? "I’ll squish automatically on Claude, ChatGPT and Gemini." : "I’ll ask before squishing.");
  });

  $("shareStats").addEventListener("change", function () {
    setSetting("shareStats", this.checked);
    say(this.checked ? "Thanks — a random id and a date, nothing else." : "Off. Squish won’t send anything.");
  });

  /* ------------------------- annotate ------------------------- */

  function setTool(t) {
    if (!ann) return;
    ann.tool = t;
    Array.prototype.forEach.call(document.querySelectorAll(".ann-tools [data-tool]"), function (b) {
      b.classList.toggle("on", b.dataset.tool === t);
    });
    if (t !== "text") { $("textRow").hidden = true; ann.textAt = null; }
  }

  function annPoint(e) {
    var cv = $("annCanvas"), r = cv.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
    };
  }

  function redrawAnn() {
    if (!ann) return;
    var cv = $("annCanvas"), ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(ann.base, 0, 0);
    var list = ann.anns.slice();
    if (ann.draft) list.push(ann.draft);
    if (list.length) Collage.drawAnnotations(ctx, list, cv.width, cv.height);
  }

  function openAnnotator() {
    if (!last) return;
    var base = Collage.build(items, Object.assign({}, opt, { annotations: [] }));
    ann = {
      base: base.canvas,
      anns: (opt.annotations || []).slice(),
      draft: null,
      tool: "arrow",
      color: "#ff3b6b",
      textAt: null
    };
    var cv = $("annCanvas");
    cv.width = base.canvas.width;
    cv.height = base.canvas.height;
    $("annotator").hidden = false;
    setTool("arrow");
    $("annColor").value = ann.color;
    $("textRow").hidden = true;
    redrawAnn();
  }

  $("annotate").addEventListener("click", openAnnotator);
  $("annClose").addEventListener("click", function () { $("annotator").hidden = true; ann = null; });

  document.querySelectorAll(".ann-tools [data-tool]").forEach(function (b) {
    b.addEventListener("click", function () { setTool(b.dataset.tool); });
  });

  $("annColor").addEventListener("input", function () { if (ann) ann.color = this.value; });

  (function () {
    var cv = $("annCanvas");
    cv.addEventListener("pointerdown", function (e) {
      if (!ann) return;
      var p = annPoint(e);
      if (ann.tool === "text") {
        ann.textAt = p;
        $("textRow").hidden = false;
        $("annText").value = "";
        $("annText").focus();
        return;
      }
      ann.draft = { type: ann.tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: ann.color };
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      redrawAnn();
    });
    cv.addEventListener("pointermove", function (e) {
      if (!ann || !ann.draft) return;
      var p = annPoint(e);
      ann.draft.x2 = p.x; ann.draft.y2 = p.y;
      redrawAnn();
    });
    cv.addEventListener("pointerup", function () {
      if (!ann || !ann.draft) return;
      var d = ann.draft;
      ann.draft = null;
      if (Math.abs(d.x2 - d.x1) > 0.008 || Math.abs(d.y2 - d.y1) > 0.008) ann.anns.push(d);
      redrawAnn();
    });
  })();

  $("annUndo").addEventListener("click", function () {
    if (!ann) return;
    ann.anns.pop();
    redrawAnn();
  });

  $("annAddText").addEventListener("click", function () {
    if (!ann || !ann.textAt) return;
    var text = $("annText").value.trim();
    if (!text) return;
    ann.anns.push({
      type: "text", x1: ann.textAt.x, y1: ann.textAt.y,
      x2: ann.textAt.x, y2: ann.textAt.y,
      text: text, size: 0.055, color: ann.color
    });
    ann.textAt = null;
    $("textRow").hidden = true;
    redrawAnn();
  });

  $("annText").addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); $("annAddText").click(); }
  });

  $("annDone").addEventListener("click", function () {
    if (!ann) return;
    opt.annotations = ann.anns.slice();
    $("annotator").hidden = true;
    ann = null;
    saveOptSoon();
    refresh();
  });

  /* ------------------------- text mode ------------------------- */

  $("textmode").addEventListener("click", async function () {
    if (!items.length) { mood("meh"); say("Add some pics first."); return; }
    $("textModal").hidden = false;
    $("textOut").value = "";
    $("textHint").textContent = "Reading the text in your pics…";
    try {
      if (typeof SquishOCR === "undefined") throw new Error("no-ocr");
      var text = await SquishOCR.read(items, function (m) { $("textHint").textContent = m; });
      $("textOut").value = text || "";
      $("textHint").textContent = text ? "Tidy the text, then copy it into your chat." : "No readable text found.";
    } catch (e) {
      $("textHint").textContent = "Text mode needs the OCR pack for this build. Annotate or save the collage for now.";
    }
  });
  $("textClose").addEventListener("click", function () { $("textModal").hidden = true; });
  $("textCopy").addEventListener("click", async function () {
    var t = $("textOut").value;
    if (!t) return;
    try { await navigator.clipboard.writeText(t); $("textHint").textContent = "Copied! Paste it as text and skip the image tokens."; }
    catch (e) { $("textHint").textContent = "Couldn’t copy. Select the text and copy manually."; }
  });
  $("textSave").addEventListener("click", function () {
    var t = $("textOut").value;
    if (!t) return;
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([t], { type: "text/plain" }));
    a.download = "squish-text.txt";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  });

  /* ------------------------- boot ------------------------- */

  function loadSettings() {
    return new Promise(function (res) {
      getSetting("opt", null, function (v) {
        if (v && typeof v === "object") opt = Object.assign({}, DEFAULT_OPT, v);
        if (!Array.isArray(opt.annotations)) opt.annotations = [];
        opt.width = Math.min(opt.width, Collage.preset(opt.model).maxDim);
        res();
      });
    });
  }

  async function init() {
    await loadSettings();
    syncUI();

    getSetting("autoSquish", false, function (v) { $("autoSquish").checked = !!v; });
    getSetting("shareStats", true, function (v) { $("shareStats").checked = v !== false; });

    // Opening the popup is what "using it" means, so that's the daily active ping.
    if (typeof SquishStats !== "undefined") SquishStats.track("active");

    var pending = await DB.takePending();
    var saved = await DB.load();
    var files = [];

    (saved || []).forEach(function (rec) {
      if (!rec || !rec.blob) return;
      try { files.push(new File([rec.blob], rec.name || "image", { type: rec.type || "image/png" })); } catch (e) {}
    });
    (pending || []).forEach(function (rec) {
      if (!rec || !rec.blob) return;
      try { files.push(new File([rec.blob], rec.name || "image", { type: rec.type || "image/png" })); } catch (e) {}
    });

    if (files.length) await addFiles(files, true);
    else renderEmpty();
  }

  window.addEventListener("pagehide", function () {
    if (items.length) DB.save(items);
  });

  init();
})();
