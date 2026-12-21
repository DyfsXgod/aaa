#!/usr/bin/env node
/**
 * Generate docs/storage-gallery.html from team-crest-manifest.json.
 *
 * The page is fully static and self-contained:
 *  - each tile tries the Supabase Storage URL first,
 *  - falls back to the original CDN URL if the object is missing,
 *  - shows which source was used and the public URL.
 *
 * Usage:
 *   node backend/scripts/generate-storage-gallery.mjs
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..', '..')
const MANIFEST_FILE = path.join(__dirname, 'team-crest-manifest.json')
const OUT_DIR = path.join(ROOT, 'docs')
const OUT_FILE = path.join(OUT_DIR, 'storage-gallery.html')

const LEAGUES = {
  'premier-league': 'Premier League · Англия',
  'la-liga': 'La Liga · Испания',
  'serie-a': 'Serie A · Италия',
  bundesliga: 'Bundesliga · Германия',
  'ligue-1': 'Ligue 1 · Франция',
}
const LEAGUE_ORDER = ['premier-league', 'la-liga', 'serie-a', 'bundesliga', 'ligue-1']

function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function card(team, base) {
  const storageUrl = `${base}/storage/v1/object/public/${team.bucketPath}`
  return `
      <article class="card" data-team="${esc(team.id)}">
        <div class="crest">
          <img
            src="${esc(storageUrl)}"
            data-storage="${esc(storageUrl)}"
            data-fallback="${esc(team.sourceUrl)}"
            alt="${esc(team.name)}"
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer" />
        </div>
        <div class="meta">
          <h3>${esc(team.name)}</h3>
          <p class="id">${esc(team.id)}</p>
          <p class="path">footly-images/${esc(team.path)}</p>
          <span class="badge" data-badge>проверка…</span>
        </div>
      </article>`
}

async function main() {
  const manifest = JSON.parse(await fs.readFile(MANIFEST_FILE, 'utf8'))
  const base = (manifest.supabaseUrl || '').replace(/\/+$/, '')
  if (!base) throw new Error('manifest.supabaseUrl is missing')
  if (manifest.teams.length !== 30) throw new Error(`expected 30 crests, got ${manifest.teams.length}`)

  const teams = manifest.teams.map((t) => ({ ...t, bucketPath: `${manifest.bucket}/${t.path}` }))

  const sections = LEAGUE_ORDER.map((leagueId) => {
    const list = teams
      .filter((t) => t.leagueId === leagueId)
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    return `
    <section class="league">
      <div class="league-head">
        <h2>${esc(LEAGUES[leagueId] || leagueId)}</h2>
        <span class="count">${list.length}</span>
      </div>
      <div class="grid">${list.map((t) => card(t, base)).join('')}</div>
    </section>`
  }).join('')

  const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>FOOTLY · Storage Gallery</title>
<style>
  :root {
    --bg: #070b10;
    --panel: #0d141c;
    --panel-2: #111b26;
    --line: rgba(255,255,255,.08);
    --text: #e8eef6;
    --muted: #8b9bb0;
    --green: #22c55e;
    --amber: #f59e0b;
    --red: #ef4444;
    --blue: #60a5fa;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: radial-gradient(1200px 600px at 20% -10%, #10202e 0%, var(--bg) 55%);
    color: var(--text);
    font: 15px/1.5 "Inter", "Segoe UI", system-ui, sans-serif;
    min-height: 100vh;
  }
  .wrap { max-width: 1180px; margin: 0 auto; padding: 42px 24px 80px; }
  header { display: flex; flex-wrap: wrap; gap: 18px; align-items: flex-end; justify-content: space-between; margin-bottom: 26px; }
  .eyebrow { color: var(--green); font-weight: 700; letter-spacing: .14em; text-transform: uppercase; font-size: 11px; }
  h1 { margin: 6px 0 6px; font-size: 34px; line-height: 1.1; letter-spacing: -.02em; }
  .sub { color: var(--muted); margin: 0; max-width: 720px; }
  .sub code { color: var(--blue); }
  .stats { display: flex; gap: 10px; flex-wrap: wrap; }
  .stat { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 10px 14px; min-width: 120px; }
  .stat b { display: block; font-size: 22px; line-height: 1.2; }
  .stat span { color: var(--muted); font-size: 12px; }
  .legend { display: flex; gap: 16px; flex-wrap: wrap; align-items: center; margin: 0 0 28px; color: var(--muted); font-size: 13px; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; }
  .league { margin: 30px 0 8px; }
  .league-head { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
  .league-head h2 { font-size: 15px; text-transform: uppercase; letter-spacing: .1em; margin: 0; color: #cfe0f2; }
  .count { background: var(--panel-2); border: 1px solid var(--line); border-radius: 999px; padding: 1px 9px; font-size: 12px; color: var(--muted); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(172px, 1fr)); gap: 14px; }
  .card {
    background: linear-gradient(180deg, var(--panel) 0%, #0a1118 100%);
    border: 1px solid var(--line);
    border-radius: 18px;
    padding: 14px;
    display: flex; flex-direction: column; gap: 12px;
    min-height: 232px;
  }
  .crest {
    height: 104px; border-radius: 14px;
    background: radial-gradient(circle at 30% 10%, rgba(96,165,250,.22), transparent 60%), #0b131c;
    border: 1px solid var(--line);
    display: grid; place-items: center; overflow: hidden;
  }
  .crest img { width: 74%; height: 74%; object-fit: contain; filter: drop-shadow(0 4px 10px rgba(0,0,0,.45)); }
  .crest img.missing { display: none; }
  .meta h3 { margin: 0; font-size: 14px; letter-spacing: -.01em; }
  .id { margin: 1px 0 0; color: var(--muted); font-size: 12px; font-family: ui-monospace, "Cascadia Code", Consolas, monospace; }
  .path { margin: 3px 0 8px; color: #5f7288; font-size: 10.5px; word-break: break-all; font-family: ui-monospace, "Cascadia Code", Consolas, monospace; }
  .badge { display: inline-block; font-size: 11px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--line); color: var(--muted); }
  .badge.storage { color: #86efac; border-color: rgba(34,197,94,.35); background: rgba(34,197,94,.08); }
  .badge.fallback { color: #fcd34d; border-color: rgba(245,158,11,.35); background: rgba(245,158,11,.08); }
  .badge.fail { color: #fca5a5; border-color: rgba(239,68,68,.35); background: rgba(239,68,68,.08); }
  .note {
    margin-top: 40px; background: var(--panel); border: 1px solid var(--line);
    border-left: 3px solid var(--amber); border-radius: 14px; padding: 18px 20px;
  }
  .note h2 { margin: 0 0 8px; font-size: 15px; }
  .note p { margin: 6px 0; color: var(--muted); }
  .note strong { color: var(--text); }
  footer { margin-top: 34px; color: #5f7288; font-size: 12px; display: flex; flex-wrap: wrap; gap: 10px 22px; }
  a { color: var(--blue); text-decoration: none; }
  a:hover { text-decoration: underline; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <div class="eyebrow">FOOTLY · Supabase Storage</div>
      <h1>Галерея загруженных эмблем</h1>
      <p class="sub">Bucket <code>footly-images</code> · папка <code>teams/</code>. Основной источник — Supabase Storage, резервный — исходный CDN.</p>
    </div>
    <div class="stats">
      <div class="stat"><b id="stat-total">30</b><span>эмблем</span></div>
      <div class="stat"><b id="stat-storage">—</b><span>из Storage</span></div>
      <div class="stat"><b id="stat-fallback">—</b><span>из резерва</span></div>
    </div>
  </header>

  <div class="legend">
    <span><span class="dot" style="background:var(--green)"></span>загружено в Storage и совпадает</span>
    <span><span class="dot" style="background:var(--amber)"></span>показан резервный CDN</span>
    <span><span class="dot" style="background:var(--red)"></span>недоступно</span>
  </div>

  ${sections}

  <section class="note">
    <h2>Фотографии игроков пока не загружены</h2>
    <p><strong>58 фото</strong> намеренно не переносились в Storage: текущий набор — матчевые, тренировочные и мероприятийные кадры, а не официальные портреты сезона 2025/26 на белом или нейтральном фоне.</p>
    <p>В приложении они продолжают работать как временный fallback с внешнего CDN. После подбора корректных портретов они будут загружены в <code>footly-images/players/&lt;player.id&gt;.&lt;ext&gt;</code> и добавлены на эту страницу.</p>
  </section>

  <footer>
    <span>Объектов в галерее: 30</span>
    <span>Манифест: <code>backend/scripts/team-crest-manifest.json</code></span>
    <a href="https://supabase.com/dashboard/project/tuyljmtlvqubtdwhgkaj/storage/buckets/footly-images" target="_blank" rel="noreferrer">Открыть bucket в Supabase Dashboard →</a>
  </footer>
</div>

<script>
  var stats = { total: 0, storage: 0, fallback: 0, fail: 0 };
  function setBadge(card, kind, text) {
    var badge = card.querySelector('[data-badge]');
    if (!badge) return;
    badge.className = 'badge ' + kind;
    badge.textContent = text;
  }
  function mark(kind) {
    stats[kind]++;
    var el = document.getElementById('stat-' + kind);
    if (el) el.textContent = String(stats[kind]);
  }
  document.querySelectorAll('.card').forEach(function (card) {
    stats.total++;
    var img = card.querySelector('img');
    img.addEventListener('load', function () {
      if (img.dataset.source === 'storage') { setBadge(card, 'storage', 'Storage ✓'); mark('storage'); }
      else { setBadge(card, 'fallback', 'резервный CDN'); mark('fallback'); }
    });
    img.addEventListener('error', function () {
      if (img.dataset.source !== 'fallback' && img.dataset.fallback) {
        img.dataset.source = 'fallback';
        img.src = img.dataset.fallback;
        return;
      }
      img.classList.add('missing');
      setBadge(card, 'fail', 'недоступно');
      mark('fail');
    });
    img.dataset.source = 'storage';
  });
  document.getElementById('stat-total').textContent = String(stats.total);
</script>
</body>
</html>
`

  await fs.mkdir(OUT_DIR, { recursive: true })
  await fs.writeFile(OUT_FILE, html)
  console.log('wrote', OUT_FILE)
  console.log('teams=' + teams.length + ' bytes=' + Buffer.byteLength(html))
}

main().catch((error) => {
  console.error('[abort]', error.message)
  process.exit(1)
})
