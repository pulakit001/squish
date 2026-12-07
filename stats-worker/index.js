// Squish stats: anonymous install / daily-use counts for the extension,
// plus release download numbers from GitHub. Serves its own tiny portal at /.
//
// What is stored: a random install id (no account, no email, no image, no URL),
// the event name, the UTC day, the extension version and the browser family.
// Nothing else, nothing personal.

const REPO = "pulakit001/squish";
const EVENTS = new Set(["install", "active", "squish"]);
const BROWSERS = new Set(["chrome", "edge", "firefox", "safari", "opera", "brave", "arc", "vivaldi", "other"]);

const SCHEMA = `CREATE TABLE IF NOT EXISTS pings (
  id TEXT PRIMARY KEY,
  install TEXT NOT NULL,
  event TEXT NOT NULL,
  day TEXT NOT NULL,
  version TEXT,
  browser TEXT,
  created_at INTEGER NOT NULL
)`;

const CACHE_SCHEMA = `CREATE TABLE IF NOT EXISTS cache (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
)`;

const HITS_SCHEMA = `CREATE TABLE IF NOT EXISTS hits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor TEXT,
  path TEXT,
  referrer TEXT,
  country TEXT,
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL
)`;

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400",
};

let ready = null;
function ensureSchema(env) {
  if (!ready) {
    ready = env.DB.batch([
      env.DB.prepare(SCHEMA),
      env.DB.prepare(HITS_SCHEMA),
      env.DB.prepare(CACHE_SCHEMA),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_pings_event_day ON pings (event, day)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_hits_day ON hits (day)"),
    ]).catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS },
  });

const day = (d = new Date()) => d.toISOString().slice(0, 10);
const daysAgo = (n) => day(new Date(Date.now() - n * 86400000));

function clean(value, pattern, max) {
  if (typeof value !== "string") return null;
  const v = value.trim().slice(0, max);
  return pattern.test(v) ? v : null;
}

async function ping(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "bad json" }, 400);
  }

  const event = clean(body && body.event, /^[a-z]{3,8}$/, 8);
  if (!event || !EVENTS.has(event)) return json({ ok: false, error: "bad event" }, 400);

  const install = clean(body.installId, /^[a-z0-9-]{8,64}$/, 64);
  if (!install) return json({ ok: false, error: "bad installId" }, 400);

  const version = clean(body.version, /^[0-9][0-9.]{0,15}$/, 16);
  const browser = BROWSERS.has(body.browser) ? body.browser : "other";
  const today = day();
  // Installs count once per install; use events count once per install per day.
  const id = event === "install" ? `${install}:install` : `${install}:${event}:${today}`;

  await ensureSchema(env);
  await env.DB.prepare(
    "INSERT OR IGNORE INTO pings (id, install, event, day, version, browser, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(id, install, event, today, version || null, browser, Date.now())
    .run();

  return json({ ok: true });
}

async function hit(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "bad json" }, 400);
  }
  const visitor = clean(body && body.visitor, /^[a-z0-9-]{8,64}$/, 64);
  const path = clean(body && body.path, /^\/[A-Za-z0-9._\/-]{0,60}$/, 60) || "/";
  const referrer = clean(body && body.referrer, /^[A-Za-z0-9.-]{0,80}$/, 80) || "";
  const country = (request.cf && request.cf.country) || "";

  await ensureSchema(env);
  await env.DB.prepare(
    "INSERT INTO hits (visitor, path, referrer, country, day, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  )
    .bind(visitor, path, referrer, country, day(), Date.now())
    .run();

  return json({ ok: true });
}

async function traffic(env) {
  await ensureSchema(env);
  const today = day();
  const since14 = daysAgo(13);

  const one = async (sql, ...args) => {
    const row = await env.DB.prepare(sql).bind(...args).first();
    return row || {};
  };

  const [viewsToday, visitorsToday, allTime, series, pages, refs, countries] = await Promise.all([
    one("SELECT COUNT(*) AS n FROM hits WHERE day = ?", today),
    one("SELECT COUNT(DISTINCT visitor) AS n FROM hits WHERE day = ?", today),
    one("SELECT COUNT(*) AS n FROM hits"),
    env.DB.prepare(
      "SELECT day, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors FROM hits WHERE day >= ? GROUP BY day ORDER BY day"
    )
      .bind(since14)
      .all(),
    env.DB.prepare("SELECT path, COUNT(*) AS views FROM hits GROUP BY path ORDER BY views DESC LIMIT 6").all(),
    env.DB.prepare(
      "SELECT referrer, COUNT(*) AS views FROM hits WHERE referrer <> '' GROUP BY referrer ORDER BY views DESC LIMIT 6"
    ).all(),
    env.DB.prepare(
      "SELECT country, COUNT(*) AS views FROM hits WHERE country <> '' GROUP BY country ORDER BY views DESC LIMIT 6"
    ).all(),
  ]);

  return json({
    viewsToday: viewsToday.n || 0,
    visitorsToday: visitorsToday.n || 0,
    pageviews: allTime.n || 0,
    series: series.results || [],
    pages: pages.results || [],
    referrers: refs.results || [],
    countries: countries.results || [],
  });
}

async function stats(env) {
  await ensureSchema(env);
  const today = day();
  const since14 = daysAgo(13);
  const since30 = daysAgo(29);

  const one = async (sql, ...args) => {
    const row = await env.DB.prepare(sql).bind(...args).first();
    return row || {};
  };

  const [installs, total, activeToday, active30, squishes, series, versions, browsers, first] = await Promise.all([
    one("SELECT COUNT(DISTINCT install) AS n FROM pings WHERE event = 'install'"),
    one("SELECT COUNT(DISTINCT install) AS n FROM pings"),
    one("SELECT COUNT(DISTINCT install) AS n FROM pings WHERE event = 'active' AND day = ?", today),
    one("SELECT COUNT(DISTINCT install) AS n FROM pings WHERE event = 'active' AND day >= ?", since30),
    one("SELECT COUNT(*) AS n FROM pings WHERE event = 'squish'"),
    env.DB.prepare(
      "SELECT day, COUNT(DISTINCT install) AS users FROM pings WHERE event = 'active' AND day >= ? GROUP BY day ORDER BY day"
    )
      .bind(since14)
      .all(),
    env.DB.prepare(
      "SELECT COALESCE(version, 'unknown') AS version, COUNT(DISTINCT install) AS users FROM pings GROUP BY version ORDER BY users DESC LIMIT 8"
    ).all(),
    env.DB.prepare(
      "SELECT browser, COUNT(DISTINCT install) AS users FROM pings WHERE event = 'install' GROUP BY browser ORDER BY users DESC"
    ).all(),
    one("SELECT MIN(created_at) AS since FROM pings"),
  ]);

  return json({
    installs: installs.n || 0,
    devices: total.n || 0,
    activeToday: activeToday.n || 0,
    active30: active30.n || 0,
    squishes: squishes.n || 0,
    series: (series.results || []).map((r) => ({ day: r.day, users: r.users })),
    versions: versions.results || [],
    browsers: browsers.results || [],
    trackingSince: first.since || null,
    generatedAt: Date.now(),
  });
}

async function downloads(env) {
  // GitHub allows 60 unauthenticated calls an hour per IP and the Workers egress
  // IP is shared, so keep a 15 minute copy in D1 and fall back to it when GitHub
  // says no.
  await ensureSchema(env);
  let cached = null;
  try {
    cached = await env.DB.prepare("SELECT value, updated_at FROM cache WHERE key = 'downloads'").first();
  } catch (err) {}

  if (cached && Date.now() - cached.updated_at < 15 * 60 * 1000) {
    try { return json({ ...JSON.parse(cached.value), cached: true }); } catch (err) {}
  }

  const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=20`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "squish-stats" },
    cf: { cacheTtl: 600, cacheEverything: true },
  });
  if (!res.ok) {
    if (cached) {
      try { return json({ ...JSON.parse(cached.value), cached: true, stale: true }); } catch (err) {}
    }
    return json({ ok: false, error: `github ${res.status}` }, 502);
  }

  const releases = await res.json();
  let total = 0;
  const rows = releases.map((r) => {
    const count = (r.assets || []).reduce((sum, a) => sum + (a.download_count || 0), 0);
    total += count;
    return {
      tag: r.tag_name,
      name: r.name || r.tag_name,
      published: r.published_at,
      prerelease: !!r.prerelease,
      downloads: count,
      assets: (r.assets || []).map((a) => ({ name: a.name, downloads: a.download_count })),
    };
  });

  const stars = await fetch(`https://api.github.com/repos/${REPO}`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "squish-stats" },
    cf: { cacheTtl: 600, cacheEverything: true },
  })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);

  const payload = {
    ok: true,
    total,
    latest: rows[0] || null,
    releases: rows,
    stars: stars ? stars.stargazers_count : null,
    repo: REPO,
  };

  try {
    await env.DB.prepare(
      "INSERT INTO cache (key, value, updated_at) VALUES ('downloads', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
    )
      .bind(JSON.stringify(payload), Date.now())
      .run();
  } catch (err) {}

  return json(payload);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    try {
      if (url.pathname === "/api/ping") {
        if (request.method !== "POST") return json({ ok: false, error: "post only" }, 405);
        return await ping(request, env);
      }
      if (url.pathname === "/api/hit") {
        if (request.method !== "POST") return json({ ok: false, error: "post only" }, 405);
        return await hit(request, env);
      }
      if (url.pathname === "/api/traffic") return await traffic(env);
      if (url.pathname === "/api/stats") return await stats(env);
      if (url.pathname === "/api/downloads") return await downloads(env);
      if (url.pathname === "/health") return json({ ok: true });
      if (url.pathname === "/api/purge") {
        // Empty the counters (for clearing test or junk data). Needs the secret.
        if (request.method !== "POST") return json({ ok: false, error: "post only" }, 405);
        const token = request.headers.get("x-purge-token") || "";
        if (!env.PURGE_TOKEN || token !== env.PURGE_TOKEN) return json({ ok: false, error: "forbidden" }, 403);
        await ensureSchema(env);
        const a = await env.DB.prepare("DELETE FROM pings").run();
        const b = await env.DB.prepare("DELETE FROM hits").run();
        return json({
          ok: true,
          deleted: ((a.meta && a.meta.changes) || 0) + ((b.meta && b.meta.changes) || 0)
        });
      }
    } catch (err) {
      return json({ ok: false, error: String(err && err.message ? err.message : err) }, 500);
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(PORTAL_HTML, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    return new Response("Not found", { status: 404 });
  },
};

const PORTAL_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Squish — stats</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<style>
  :root {
    --ink: #2d2438; --ink-soft: #5f536e; --cream: #fff8ec; --paper: #fffdf8;
    --pink: #ff9ebb; --pink-soft: #ffd6e2; --mint: #a8e0c5; --butter: #fbd96b; --lav: #d8c8ff;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body {
    min-height: 100vh; color: var(--ink);
    background:
      radial-gradient(circle at 14% 8%, rgba(216,200,255,.55), transparent 26rem),
      radial-gradient(circle at 88% 84%, rgba(168,224,197,.5), transparent 30rem),
      var(--cream);
    font-family: "Nunito", ui-rounded, "Trebuchet MS", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  body::before {
    content: ""; position: fixed; inset: 0; pointer-events: none; opacity: .4;
    background-image: radial-gradient(rgba(45,36,56,.16) 1px, transparent 1px);
    background-size: 22px 22px;
    mask-image: linear-gradient(to bottom, #000, transparent 78%);
  }
  main { position: relative; z-index: 1; width: min(1040px, calc(100% - 36px)); margin: 0 auto; padding: 34px 0 60px; }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
  .brand { display: inline-flex; align-items: center; gap: 10px; font-size: 20px; font-weight: 900; letter-spacing: -.03em; }
  .brand span.dot { width: 30px; height: 30px; border: 2.5px solid var(--ink); border-radius: 50%; background: var(--mint); box-shadow: 0 3px 0 var(--ink); }
  .pill { padding: 6px 12px; border: 2px solid var(--ink); border-radius: 999px; background: var(--butter); font-size: 11px; font-weight: 900; letter-spacing: .1em; text-transform: uppercase; }
  h1 { margin: 26px 0 0; font-size: clamp(30px, 4.4vw, 44px); font-weight: 900; letter-spacing: -.045em; line-height: 1; }
  .lede { margin: 10px 0 0; max-width: 620px; color: var(--ink-soft); font-size: 15px; font-weight: 600; line-height: 1.55; }
  .kpis { margin-top: 26px; display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; }
  .kpi { padding: 16px 18px 18px; border: 2.5px solid var(--ink); border-radius: 18px; background: var(--paper); box-shadow: 0 5px 0 var(--ink); }
  .kpi .label { font-size: 11px; font-weight: 900; letter-spacing: .09em; text-transform: uppercase; color: var(--ink-soft); }
  .kpi .value { margin-top: 8px; font-size: 34px; font-weight: 900; letter-spacing: -.04em; line-height: 1; }
  .kpi .note { margin-top: 7px; font-size: 12px; font-weight: 700; color: var(--ink-soft); }
  .kpi:nth-child(1) { background: #fffdf8; }
  .kpi:nth-child(2) { background: rgba(216,200,255,.35); }
  .kpi:nth-child(3) { background: rgba(168,224,197,.35); }
  .kpi:nth-child(4) { background: rgba(255,214,226,.4); }
  .kpi:nth-child(5) { background: rgba(251,217,107,.32); }
  .card { margin-top: 18px; padding: 18px 20px 22px; border: 2.5px solid var(--ink); border-radius: 20px; background: var(--paper); box-shadow: 0 6px 0 var(--ink); }
  .card h2 { margin: 0; font-size: 16px; font-weight: 900; letter-spacing: -.01em; }
  .card .sub { margin: 5px 0 0; color: var(--ink-soft); font-size: 12.5px; font-weight: 700; }
  .chart { margin-top: 16px; display: flex; align-items: flex-end; gap: 6px; height: 150px; }
  .bar { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 6px; min-width: 0; }
  .bar i { display: block; width: 100%; min-height: 3px; border: 2px solid var(--ink); border-bottom: 0; border-radius: 6px 6px 0 0; background: var(--lav); }
  .bar b { font-size: 10px; font-weight: 900; }
  .bar span { font-size: 9.5px; font-weight: 700; color: var(--ink-soft); white-space: nowrap; }
  .split { margin-top: 18px; display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 18px; }
  table { width: 100%; margin-top: 12px; border-collapse: collapse; font-size: 12.5px; font-weight: 700; }
  th { text-align: left; padding: 6px 0; border-bottom: 2px solid var(--ink); font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--ink-soft); }
  td { padding: 7px 0; border-bottom: 1px dashed rgba(45,36,56,.16); }
  td:last-child, th:last-child { text-align: right; }
  .empty { margin: 12px 0 0; padding: 12px 14px; border: 2px dashed rgba(45,36,56,.22); border-radius: 12px; color: var(--ink-soft); font-size: 12.5px; font-weight: 700; }
  .row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
  .link { display: inline-flex; align-items: center; gap: 7px; padding: 8px 13px; border: 2px solid var(--ink); border-radius: 999px; background: rgba(255,253,248,.8); color: var(--ink); font-size: 12px; font-weight: 800; text-decoration: none; box-shadow: 0 3px 0 var(--ink); }
  .link:hover { background: #fff; }
  footer { margin-top: 26px; color: var(--ink-soft); font-size: 11.5px; font-weight: 700; line-height: 1.6; }
  footer a { color: var(--ink); }
  .stale { color: #a8324d; }
</style>
</head>
<body>
<main>
  <header>
    <div class="brand"><span class="dot"></span> squish stats</div>
    <span class="pill" id="stamp">loading…</span>
  </header>

  <h1>Who's actually using Squish.</h1>
  <p class="lede">Downloads come from the GitHub releases. Installs and daily use come from the extension itself: one anonymous ping, no account, no images, no URLs.</p>

  <section class="kpis" aria-label="Key numbers">
    <div class="kpi"><div class="label">Downloads</div><div class="value" id="k-downloads">—</div><div class="note" id="n-downloads">from GitHub releases</div></div>
    <div class="kpi"><div class="label">Installs</div><div class="value" id="k-installs">—</div><div class="note">unique extension installs that pinged</div></div>
    <div class="kpi"><div class="label">Active today</div><div class="value" id="k-today">—</div><div class="note">opened Squish today (UTC)</div></div>
    <div class="kpi"><div class="label">Active 30 days</div><div class="value" id="k-month">—</div><div class="note">used at least once in 30 days</div></div>
    <div class="kpi"><div class="label">Collages squished</div><div class="value" id="k-squishes">—</div><div class="note">total reported by the extension</div></div>
  </section>

  <section class="card">
    <h2>Website visits</h2>
    <p class="sub">Page loads on get-squish.vercel.app, counted by a first-party ping: a random visitor id, the path and the referring site. No cookies.</p>
    <section class="kpis" style="margin-top:16px">
      <div class="kpi"><div class="label">Visitors today</div><div class="value" id="v-today">—</div><div class="note">unique browsers today</div></div>
      <div class="kpi"><div class="label">Page views today</div><div class="value" id="v-views">—</div><div class="note">all pages</div></div>
      <div class="kpi"><div class="label">Page views total</div><div class="value" id="v-total">—</div><div class="note">since the beacon went live</div></div>
    </section>
    <div class="chart" id="chart2"><div class="empty" id="chart2Empty">No visits counted yet.</div></div>
    <div class="split">
      <table><thead><tr><th>Page</th><th>Views</th></tr></thead><tbody id="pages"><tr><td colspan="2" class="stale">No data yet</td></tr></tbody></table>
      <table><thead><tr><th>Referrer</th><th>Views</th></tr></thead><tbody id="referrers"><tr><td colspan="2" class="stale">No data yet</td></tr></tbody></table>
      <table><thead><tr><th>Country</th><th>Views</th></tr></thead><tbody id="countries"><tr><td colspan="2" class="stale">No data yet</td></tr></tbody></table>
    </div>
  </section>

  <section class="card">
    <h2>Daily active installs</h2>
    <p class="sub">Last 14 days. A bar is how many different installs opened the extension that day.</p>
    <div class="chart" id="chart"><div class="empty" id="chartEmpty">No usage reported yet.</div></div>
  </section>

  <div class="split">
    <section class="card">
      <h2>Browsers</h2>
      <p class="sub">From the install ping.</p>
      <table><thead><tr><th>Browser</th><th>Installs</th></tr></thead><tbody id="browsers"><tr><td colspan="2" class="stale">No data yet</td></tr></tbody></table>
    </section>
    <section class="card">
      <h2>Versions in use</h2>
      <p class="sub">Which build people are actually running.</p>
      <table><thead><tr><th>Version</th><th>Installs</th></tr></thead><tbody id="versions"><tr><td colspan="2" class="stale">No data yet</td></tr></tbody></table>
    </section>
  </div>

  <section class="card">
    <h2>Release downloads</h2>
    <p class="sub" id="relSub">Straight from GitHub. A download is a zip, not necessarily a person who installed it.</p>
    <table><thead><tr><th>Release</th><th>Published</th><th>Downloads</th></tr></thead><tbody id="releases"><tr><td colspan="3" class="stale">GitHub didn't answer</td></tr></tbody></table>
  </section>

  <div class="row">
    <a class="link" href="https://vercel.com/snippetzlabs-8689s-projects/get-squish/analytics" target="_blank" rel="noopener">Website visitors (Vercel Analytics) →</a>
    <a class="link" href="https://github.com/pulakit001/squish/releases" target="_blank" rel="noopener">GitHub releases →</a>
  </div>

  <footer>
    <b>What the extension sends:</b> a random install id, the event (install / active / squish), the UTC day, the version and the browser family. Nothing about your images, pages, prompts or account — Squish has no account.<br>
    <b>What it never sends:</b> image data, file names, URLs, text, ids you can be traced by. Turn it off any time in the popup under Tools.
  </footer>
</main>

<script>
  const fmt = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("en-US"));
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

  function paintChart(series) {
    const wrap = document.getElementById("chart");
    const empty = document.getElementById("chartEmpty");
    const days = [];
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000).toISOString().slice(0, 10);
      const hit = series.find((s) => s.day === d);
      days.push({ day: d, users: hit ? hit.users : 0 });
    }
    const max = Math.max(1, ...days.map((d) => d.users));
    if (!series.length) return;
    if (empty) empty.remove();
    wrap.innerHTML = days.map((d) => {
      const h = Math.round((d.users / max) * 100);
      const label = d.day.slice(5).replace("-", "/");
      return '<div class="bar" title="' + d.day + ': ' + d.users + '">' +
        '<b>' + (d.users || "") + '</b>' +
        '<i style="height:' + Math.max(3, h) + '%;background:' + (d.users ? "var(--lav)" : "rgba(45,36,56,.08)") + '"></i>' +
        '<span>' + label + '</span></div>';
    }).join("");
  }

  function paintVisits(series) {
    const wrap = document.getElementById("chart2");
    if (!series.length) return;
    const empty = document.getElementById("chart2Empty");
    if (empty) empty.remove();
    const days = [];
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000).toISOString().slice(0, 10);
      const hit = series.find((s) => s.day === d);
      days.push({ day: d, views: hit ? hit.views : 0 });
    }
    const max = Math.max(1, ...days.map((d) => d.views));
    wrap.innerHTML = days.map((d) => {
      const h = Math.round((d.views / max) * 100);
      return '<div class="bar" title="' + d.day + ': ' + d.views + ' views">' +
        '<b>' + (d.views || "") + '</b>' +
        '<i style="height:' + Math.max(3, h) + '%;background:' + (d.views ? "var(--mint)" : "rgba(45,36,56,.08)") + '"></i>' +
        '<span>' + d.day.slice(5).replace("-", "/") + '</span></div>';
    }).join("");
  }

  function rows(target, items, key, value) {
    const el = document.getElementById(target);
    if (!items || !items.length) { el.innerHTML = '<tr><td colspan="2" class="stale">No data yet</td></tr>'; return; }
    el.innerHTML = items.map((i) => "<tr><td>" + i[key] + "</td><td>" + fmt(i[value]) + "</td></tr>").join("");
  }

  async function loadStats() {
    try {
      const res = await fetch("/api/stats", { cache: "no-store" });
      const s = await res.json();
      if (s.error) throw new Error(s.error);
      set("k-installs", fmt(s.installs));
      set("k-today", fmt(s.activeToday));
      set("k-month", fmt(s.active30));
      set("k-squishes", fmt(s.squishes));
      paintChart(s.series || []);
      rows("browsers", s.browsers, "browser", "users");
      rows("versions", s.versions, "version", "users");
      if (!s.trackingSince) {
        set("stamp", "no pings yet");
      }
    } catch (err) {
      set("stamp", "stats unavailable");
    }
  }

  async function loadTraffic() {
    try {
      const res = await fetch("/api/traffic", { cache: "no-store" });
      const t = await res.json();
      if (t.error) throw new Error(t.error);
      set("v-today", fmt(t.visitorsToday));
      set("v-views", fmt(t.viewsToday));
      set("v-total", fmt(t.pageviews));
      paintVisits(t.series || []);
      rows("pages", t.pages, "path", "views");
      rows("referrers", t.referrers, "referrer", "views");
      rows("countries", t.countries, "country", "views");
    } catch (err) {}
  }

  async function loadDownloads() {
    try {
      const res = await fetch("/api/downloads", { cache: "no-store" });
      const d = await res.json();
      if (!d.ok) throw new Error(d.error);
      set("k-downloads", fmt(d.total));
      set("n-downloads", d.stars !== null ? fmt(d.stars) + " GitHub stars" : "from GitHub releases");
      const el = document.getElementById("releases");
      if (!d.releases.length) { el.innerHTML = '<tr><td colspan="3" class="stale">No releases yet</td></tr>'; return; }
      el.innerHTML = d.releases.map((r) =>
        "<tr><td>" + r.tag + (r.prerelease ? " (beta)" : "") + "</td><td>" + (r.published ? r.published.slice(0, 10) : "—") + "</td><td>" + fmt(r.downloads) + "</td></tr>"
      ).join("");
    } catch (err) {
      const el = document.getElementById("releases");
      if (el) el.innerHTML = '<tr><td colspan="3" class="stale">GitHub rate-limited this hour — try again later</td></tr>';
    }
  }

  (async function () {
    await Promise.all([loadStats(), loadTraffic(), loadDownloads()]);
    const stamp = document.getElementById("stamp");
    if (stamp.textContent === "loading…") stamp.textContent = "updated " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  })();
</script>
</body>
</html>`;
