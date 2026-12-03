(function (g) {
  "use strict";

  // Approximate image-token rules for the big chat models. These are estimates,
  // not billing guarantees, but they are close enough to drive the optimizer.
  var PRESETS = {
    claude: { label: "Claude", kind: "claude", maxDim: 1568, maxPixels: 1150000 },
    gpt:    { label: "GPT-4o", kind: "gpt",    maxDim: 2048, maxPixels: Infinity },
    gemini: { label: "Gemini", kind: "gemini", maxDim: 1024, maxPixels: Infinity },
    custom: { label: "Custom", kind: "claude", maxDim: 1568, maxPixels: 1150000 }
  };

  function preset(name) { return PRESETS[name] || PRESETS.claude; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function sendScale(w, h, model) {
    var p = preset(model), s = Math.min(1, p.maxDim / Math.max(w, h));
    if (p.maxPixels && isFinite(p.maxPixels)) s = Math.min(s, Math.sqrt(p.maxPixels / (w * h)));
    return s;
  }

  // Approximate tokens a provider charges for one image at w x h.
  function tok(w, h, model) {
    var p = preset(model);
    if (p.kind === "gpt") {
      // GPT high-detail: fit 2048, short side 768, then 512px tiles.
      var s = Math.min(1, p.maxDim / Math.max(w, h));
      var W = w * s, H = h * s, short = Math.min(W, H);
      if (short > 768) { var k = 768 / short; W *= k; H *= k; }
      var tiles = Math.ceil(W / 512) * Math.ceil(H / 512);
      return Math.round(85 + 170 * Math.max(1, tiles));
    }
    if (p.kind === "gemini") {
      // Gemini: 258 tokens for the first 384px tile, then 384px crops.
      var s2 = Math.min(1, p.maxDim / Math.max(w, h));
      var tiles2 = Math.ceil((w * s2) / 384) * Math.ceil((h * s2) / 384);
      return Math.round(258 * Math.max(1, tiles2));
    }
    var s3 = sendScale(w, h, model);
    return Math.round((w * s3 * h * s3) / 750);
  }

  // Find a uniform/transparent border and return the useful content box.
  // Runs on a small proxy image so it stays fast even for huge uploads.
  function trimBox(bmp) {
    var max = 220;
    var scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    var w = Math.max(1, Math.round(bmp.width * scale));
    var h = Math.max(1, Math.round(bmp.height * scale));
    if (w < 8 || h < 8) return null;

    var cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    var ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, w, h);

    var data;
    try { data = ctx.getImageData(0, 0, w, h).data; } catch (e) { return null; }

    var border = [], transparent = 0, total = 0;
    for (var bx = 0; bx < w; bx++) { border.push([bx, 0], [bx, h - 1]); }
    for (var by = 1; by < h - 1; by++) { border.push([0, by], [w - 1, by]); }

    var counts = {}, best = null, bestN = 0;
    border.forEach(function (p) {
      var i = (p[1] * w + p[0]) * 4, a = data[i + 3];
      total++;
      if (a < 18) { transparent++; return; }
      var key = (data[i] >> 4) + "," + (data[i + 1] >> 4) + "," + (data[i + 2] >> 4);
      counts[key] = (counts[key] || 0) + 1;
      if (counts[key] > bestN) { bestN = counts[key]; best = [data[i], data[i + 1], data[i + 2]]; }
    });

    var useTransparent = transparent / total > 0.45;
    // No clear background: leave photos and busy artwork alone.
    if (!useTransparent && (!best || bestN / total < 0.4)) return null;

    var minX = w, minY = h, maxX = -1, maxY = -1, content = 0;
    for (var yy = 0; yy < h; yy++) {
      for (var xx = 0; xx < w; xx++) {
        var i2 = (yy * w + xx) * 4, a2 = data[i2 + 3], on;
        if (useTransparent) {
          on = a2 > 20;
        } else {
          var dr = data[i2] - best[0], dg = data[i2 + 1] - best[1], db = data[i2 + 2] - best[2];
          on = a2 > 20 && (dr * dr + dg * dg + db * db) > 900;
        }
        if (on) {
          content++;
          if (xx < minX) minX = xx;
          if (xx > maxX) maxX = xx;
          if (yy < minY) minY = yy;
          if (yy > maxY) maxY = yy;
        }
      }
    }

    if (maxX < minX || content < w * h * 0.02) return null;

    var pad = Math.max(2, Math.round(Math.max(w, h) * 0.015));
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);

    var bw = maxX - minX + 1, bh = maxY - minY + 1;
    if (bw > w * 0.98 && bh > h * 0.98) return null;
    if (bw < w * 0.12 || bh < h * 0.12) return null;

    var k = bmp.width / w;
    return {
      x: Math.round(minX * k),
      y: Math.round(minY * k),
      w: Math.max(1, Math.round(bw * k)),
      h: Math.max(1, Math.round(bh * k))
    };
  }

  async function load(file, opts) {
    opts = opts || {};
    var bmp = await createImageBitmap(file);
    var origW = bmp.width, origH = bmp.height;
    var maxSource = opts.maxSource || 2600;

    // Keep very large uploads from eating the whole popup. Drawing a large
    // source into a small cell is already a downscale, but capping the bitmap
    // keeps memory and trim detection fast.
    if (opts.downscale !== false && Math.max(origW, origH) > maxSource) {
      var s = maxSource / Math.max(origW, origH);
      var c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(origW * s));
      c.height = Math.max(1, Math.round(origH * s));
      var cx = c.getContext("2d");
      cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = "high";
      cx.drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      bmp = await createImageBitmap(c);
    }

    var trim = opts.trim === false ? null : trimBox(bmp);
    return {
      el: bmp,
      w: bmp.width,
      h: bmp.height,
      origW: origW,
      origH: origH,
      trim: trim,
      file: file
    };
  }

  function sourceBox(im, useTrim) {
    return (useTrim === false ? null : im.trim) || { x: 0, y: 0, w: im.el.width, h: im.el.height };
  }

  function aspect(im, useTrim) { var t = sourceBox(im, useTrim); return t.w / t.h; }

  function layout(items, o) {
    var n = items.length, gp = o.gap == null ? 6 : o.gap;
    var W = Math.max(64, Math.round(o.width || 1024));
    var c = Math.min(o.cols || Math.ceil(Math.sqrt(n)), n);
    var r = Math.ceil(n / c);
    var ar = 0;
    items.forEach(function (im) { ar += aspect(im, o.trim); });
    ar = clamp(ar / Math.max(1, n), 0.6, 1.8);
    var cw = (W - gp * (c + 1)) / c;
    var ch = cw / ar;
    var H = Math.round(r * ch + gp * (r + 1));
    return { W: W, H: H, c: c, r: r, cw: cw, ch: ch, gap: gp };
  }

  // Pick the biggest, clearest layout that fits the user's token budget.
  function autoLayout(items, o) {
    var p = preset(o.model), target = Math.max(100, o.budget || 0);
    var widths = [256, 320, 384, 512, 640, 768, 896, 1024, 1152, 1280, 1408, 1568, 1792, 2048]
      .filter(function (w) { return w <= p.maxDim; });
    var best = null, fallback = null;
    var root = Math.sqrt(items.length);
    var loCols = Math.max(1, Math.floor(root) - 1);
    var hiCols = Math.min(items.length, Math.ceil(root) + 1);
    widths.forEach(function (W) {
      for (var c = loCols; c <= hiCols; c++) {
        var lay = layout(items, { width: W, cols: c, gap: o.gap, trim: o.trim });
        if (lay.cw < 88) continue;
        var asp = lay.W / lay.H;
        if (asp > 2.8 || asp < 0.55) continue;
        var t = tok(lay.W, lay.H, o.model);
        var cand = { width: W, cols: c, tokens: t, cell: Math.round(lay.cw) };
        if (!fallback || cand.tokens < fallback.tokens) fallback = cand;
        if (cand.tokens <= target && (!best || cand.tokens > best.tokens ||
            (cand.tokens === best.tokens && cand.cell > best.cell))) best = cand;
      }
    });
    return best || fallback;
  }

  function drawAnnotations(ctx, anns, W, H) {
    var lw = Math.max(3, W / 220);
    anns.forEach(function (a) {
      var x1 = a.x1 * W, y1 = a.y1 * H, x2 = a.x2 * W, y2 = a.y2 * H;
      var color = a.color || "#ff3b6b";
      ctx.save();
      ctx.strokeStyle = color; ctx.fillStyle = color;
      ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
      if (a.type === "arrow") {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        var ang = Math.atan2(y2 - y1, x2 - x1), head = Math.max(10, W / 42);
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(ang - 0.5), y2 - head * Math.sin(ang - 0.5));
        ctx.lineTo(x2 - head * Math.cos(ang + 0.5), y2 - head * Math.sin(ang + 0.5));
        ctx.closePath(); ctx.fill();
      } else if (a.type === "circle") {
        var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        var rx = Math.max(Math.abs(x2 - x1) / 2, 5), ry = Math.max(Math.abs(y2 - y1) / 2, 5);
        ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      } else if (a.type === "text" && a.text) {
        var size = Math.max(12, (a.size || 0.06) * W);
        ctx.font = "800 " + size + "px Nunito, ui-rounded, system-ui, sans-serif";
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.lineWidth = Math.max(3, size / 6);
        ctx.strokeStyle = "rgba(255,255,255,.9)";
        ctx.strokeText(a.text, x1, y1);
        ctx.fillStyle = color; ctx.fillText(a.text, x1, y1);
      }
      ctx.restore();
    });
  }

  // items: [{el,w,h,origW,origH,trim}]  o: {width, gap, fit, cols, num, model, budget, annotations}
  function build(items, o) {
    o = o || {};
    var model = o.model || "claude";
    var useAuto = !!(o.budget && items.length > 1);
    var auto = useAuto ? autoLayout(items, o) : null;
    var lay = layout(items, {
      width: auto ? auto.width : o.width,
      cols: auto ? auto.cols : o.cols,
      gap: o.gap,
      trim: o.trim
    });
    var W = lay.W, H = lay.H, gp = lay.gap;
    var cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    var minR = Infinity, minI = 0, br = Math.max(9, W / 80), per = [];

    items.forEach(function (im, i) {
      var t = sourceBox(im, o.trim);
      var x = gp + (i % lay.c) * (lay.cw + gp);
      var y = gp + Math.floor(i / lay.c) * (lay.ch + gp);
      var k = o.fit === "cover" ? Math.max(lay.cw / t.w, lay.ch / t.h) : Math.min(lay.cw / t.w, lay.ch / t.h);
      var dw = t.w * k, dh = t.h * k;
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, lay.cw, lay.ch); ctx.clip();
      ctx.drawImage(im.el, t.x, t.y, t.w, t.h, x + (lay.cw - dw) / 2, y + (lay.ch - dh) / 2, dw, dh);
      ctx.restore();

      if (o.num) {
        ctx.fillStyle = "#13202b";
        ctx.beginPath(); ctx.arc(x + br + 4, y + br + 4, br, 0, 6.283); ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "700 " + Math.round(br * 1.15) + "px sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(String(i + 1), x + br + 4, y + br + 5);
      }

      per.push({
        tokens: tok(im.origW || im.el.width, im.origH || im.el.height, model),
        trimmed: !!im.trim
      });
      var ratio = k / sendScale(im.el.width, im.el.height, model);
      if (ratio < minR) { minR = ratio; minI = i; }
    });

    if (o.annotations && o.annotations.length) drawAnnotations(ctx, o.annotations, W, H);

    var before = items.reduce(function (a, im) {
      return a + tok(im.origW || im.el.width, im.origH || im.el.height, model);
    }, 0);
    var after = tok(W, H, model);

    return {
      canvas: cv, W: W, H: H,
      before: before, after: after,
      saved: Math.max(0, before - after),
      pct: before ? Math.round((1 - after / before) * 100) : 0,
      minR: minR, minI: minI,
      per: per,
      layout: { width: W, cols: lay.c, rows: lay.r, cell: Math.round(lay.cw) },
      auto: auto,
      overBudget: !!(o.budget && after > o.budget)
    };
  }

  g.Collage = {
    PRESETS: PRESETS,
    preset: preset,
    load: load,
    build: build,
    tok: tok,
    sendScale: sendScale,
    autoLayout: autoLayout,
    drawAnnotations: drawAnnotations
  };
})(self);
