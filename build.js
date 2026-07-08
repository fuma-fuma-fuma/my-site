#!/usr/bin/env node
/**
 * build.js — 依存ゼロの静的サイトビルダー
 * 機能: 記事HTML / ライフサイクル / 庭ページ / OGP / RSS / sitemap /
 *       404 / 二十四節気テーマ / 下書き / 画像 / ライトボックス
 */

const fs = require("fs");
const path = require("path");

const SITE = {
  title: "小さな庭",
  description: "植物・料理・音楽・コードの記録",
  lang: "ja",
  // ★公開URL(末尾スラッシュなし)。リポジトリ名を変えたらここも変更
  url: "https://fuma-fuma-fuma.github.io/my-site",
};

/* ---------- ライフサイクル ---------- */
const LIFECYCLES = {
  plant: [
    { until: 7,        label: "🌱 芽" },
    { until: 60,       label: "🌿 育ちざかり" },
    { until: 180,      label: "🌸 見ごろ" },
    { until: 365,      label: "🍂 うつろい" },
    { until: Infinity, label: "🥀 枯れ" },
  ],
  ice: [
    { until: 3,        label: "🍨 できたて" },
    { until: 14,       label: "🍦 溶けかけ" },
    { until: 60,       label: "🥤 とろとろ" },
    { until: Infinity, label: "💧 溶けきった" },
  ],
  coffee: [
    { until: 3,        label: "☕ 淹れたて" },
    { until: 30,       label: "🫖 ぬるめ" },
    { until: Infinity, label: "🧊 冷めた" },
  ],
};
const DEFAULT_LIFECYCLE = "plant";

/* ---------- 二十四節気(近似日付とテーマ色) ---------- */
const SEKKI = [
  { m: 1,  d: 5,  name: "小寒", a: "#3a6b6e", ad: "#7fb6b9" },
  { m: 1,  d: 20, name: "大寒", a: "#3a6b6e", ad: "#7fb6b9" },
  { m: 2,  d: 4,  name: "立春", a: "#4c7f46", ad: "#8fc989" },
  { m: 2,  d: 19, name: "雨水", a: "#4c7f46", ad: "#8fc989" },
  { m: 3,  d: 5,  name: "啓蟄", a: "#8a5a68", ad: "#d6a5b5" },
  { m: 3,  d: 20, name: "春分", a: "#b0607a", ad: "#e0a0b4" },
  { m: 4,  d: 4,  name: "清明", a: "#55903f", ad: "#9ccd85" },
  { m: 4,  d: 20, name: "穀雨", a: "#55903f", ad: "#9ccd85" },
  { m: 5,  d: 5,  name: "立夏", a: "#3e8c4a", ad: "#86cf94" },
  { m: 5,  d: 21, name: "小満", a: "#3e8c4a", ad: "#86cf94" },
  { m: 6,  d: 5,  name: "芒種", a: "#2f7d54", ad: "#7ac49a" },
  { m: 6,  d: 21, name: "夏至", a: "#2f7d54", ad: "#7ac49a" },
  { m: 7,  d: 7,  name: "小暑", a: "#2e7d84", ad: "#7cc4cb" },
  { m: 7,  d: 22, name: "大暑", a: "#2e7d84", ad: "#7cc4cb" },
  { m: 8,  d: 7,  name: "立秋", a: "#8a7a2e", ad: "#cbbd76" },
  { m: 8,  d: 23, name: "処暑", a: "#8a7a2e", ad: "#cbbd76" },
  { m: 9,  d: 7,  name: "白露", a: "#5d5f96", ad: "#a3a5d6" },
  { m: 9,  d: 22, name: "秋分", a: "#5d5f96", ad: "#a3a5d6" },
  { m: 10, d: 8,  name: "寒露", a: "#a3562f", ad: "#d99a72" },
  { m: 10, d: 23, name: "霜降", a: "#a3562f", ad: "#d99a72" },
  { m: 11, d: 7,  name: "立冬", a: "#96455a", ad: "#d18ba0" },
  { m: 11, d: 22, name: "小雪", a: "#96455a", ad: "#d18ba0" },
  { m: 12, d: 7,  name: "大雪", a: "#2f5d46", ad: "#7aa98f" },
  { m: 12, d: 21, name: "冬至", a: "#2f5d46", ad: "#7aa98f" },
];

function currentSekki(now = new Date()) {
  const jst = new Date(now.getTime() + 9 * 3600 * 1000);
  const m = jst.getUTCMonth() + 1;
  const d = jst.getUTCDate();
  let cur = SEKKI[SEKKI.length - 1]; // 1/1〜1/4は前年の冬至扱い
  for (const s of SEKKI) if (m > s.m || (m === s.m && d >= s.d)) cur = s;
  return cur;
}

const ROOT = __dirname;
const DIST = path.join(ROOT, "dist");

/* ---------- ライフサイクル判定 ---------- */
function parseCustomLifecycle(s) {
  const parts = s.split(">").map((t) => t.trim());
  if (parts.length < 3 || parts.length % 2 === 0) return null;
  const stages = [];
  for (let i = 0; i < parts.length; i += 2) {
    const label = parts[i];
    const until = i + 1 < parts.length ? Number(parts[i + 1]) : Infinity;
    if (!label || Number.isNaN(until)) return null;
    stages.push({ until, label });
  }
  return stages;
}

function resolveLifecycle(value) {
  const v = (value || "").trim();
  if (v === "none") return null;
  if (!v) return LIFECYCLES[DEFAULT_LIFECYCLE];
  if (LIFECYCLES[v]) return LIFECYCLES[v];
  return parseCustomLifecycle(v) || LIFECYCLES[DEFAULT_LIFECYCLE];
}

function stageFor(dateStr, stages) {
  if (!stages) return null;
  const posted = new Date(dateStr + "T00:00:00+09:00").getTime();
  const ageDays = Math.max(0, Math.floor((Date.now() - posted) / 86400000));
  let idx = stages.findIndex((s) => ageDays <= s.until);
  if (idx === -1) idx = stages.length - 1;
  const fade = stages.length > 1 ? idx / (stages.length - 1) : 0;
  return { label: stages[idx].label, ageDays, fade: Math.round(fade * 100) / 100 };
}

/* ---------- Markdown → HTML (最小パーサ) ---------- */
function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inline(s) {
  s = escapeHtml(s);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy">');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return s;
}

function markdownToHtml(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  let list = null;
  let para = [];

  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  const closePara = () => {
    if (para.length) { out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; }
  };
  const closeAll = () => { closePara(); closeList(); };

  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      closeAll();
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) { buf.push(lines[i]); i++; }
      out.push(`<pre><code>${escapeHtml(buf.join("\n"))}</code></pre>`);
      i++;
      continue;
    }
    if (/^\s*$/.test(line)) { closeAll(); i++; continue; }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) { closeAll(); const n = h[1].length; out.push(`<h${n + 1}>${inline(h[2])}</h${n + 1}>`); i++; continue; }
    if (/^(---|\*\*\*)\s*$/.test(line)) { closeAll(); out.push("<hr>"); i++; continue; }
    if (/^>\s?/.test(line)) {
      closeAll();
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, "")); i++; }
      out.push(`<blockquote><p>${buf.map(inline).join("<br>")}</p></blockquote>`);
      continue;
    }
    const ul = line.match(/^[-*]\s+(.*)$/);
    if (ul) { closePara(); if (list !== "ul") { closeList(); out.push("<ul>"); list = "ul"; } out.push(`<li>${inline(ul[1])}</li>`); i++; continue; }
    const ol = line.match(/^\d+\.\s+(.*)$/);
    if (ol) { closePara(); if (list !== "ol") { closeList(); out.push("<ol>"); list = "ol"; } out.push(`<li>${inline(ol[1])}</li>`); i++; continue; }
    closeList();
    para.push(line);
    i++;
  }
  closeAll();
  return out.join("\n");
}

/* ---------- フロントマター ---------- */
function parsePost(raw, filename) {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  let body = raw;
  if (m) {
    body = m[2];
    for (const line of m[1].split("\n")) {
      const kv = line.match(/^(\w+):\s*(.*)$/);
      if (kv) meta[kv[1]] = kv[2].trim();
    }
  }
  const slug = filename.replace(/\.md$/, "");
  const date = meta.date || slug.slice(0, 10);
  const html = markdownToHtml(body);
  const firstImg = (html.match(/<img src="([^"]+)"/) || [])[1] || "";
  return {
    slug,
    title: meta.title || slug,
    date,
    description: meta.description || "",
    draft: meta.draft === "true",
    stage: stageFor(date, resolveLifecycle(meta.lifecycle)),
    ogImage: firstImg
      ? SITE.url + "/" + firstImg.replace(/^(\.\.\/)+/, "")
      : SITE.url + "/assets/ogp.png",
    html,
  };
}

/* ---------- テンプレート ---------- */
const sekki = currentSekki();

function page({ title, description, body, prefix, og = {}, extra = "" }) {
  const desc = description || SITE.description;
  return `<!doctype html>
<html lang="${SITE.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(desc)}">
<meta property="og:site_name" content="${escapeHtml(SITE.title)}">
<meta property="og:title" content="${escapeHtml(og.title || title)}">
<meta property="og:description" content="${escapeHtml(desc)}">
<meta property="og:type" content="${og.type || "website"}">
<meta property="og:url" content="${og.url || SITE.url + "/"}">
<meta property="og:image" content="${og.image || SITE.url + "/assets/ogp.png"}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${prefix}assets/icon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${escapeHtml(SITE.title)}" href="${SITE.url}/feed.xml">
<link rel="stylesheet" href="${prefix}assets/style.css">
<style>:root{--accent:${sekki.a}}@media (prefers-color-scheme: dark){:root{--accent:${sekki.ad}}}</style>
</head>
<body>
<header class="site-head">
  <a class="site-title" href="${prefix}index.html"><span class="dot"></span>${escapeHtml(SITE.title)}</a>
  <nav class="site-nav">
    <a href="${prefix}garden.html">庭</a>
    <a href="${SITE.url}/feed.xml">RSS</a>
  </nav>
</header>
<main>
${body}
</main>
<footer class="site-foot">
  <p>${escapeHtml(SITE.title)} — ${escapeHtml(SITE.description)}</p>
  <p class="sekki">二十四節気「${sekki.name}」のころ</p>
</footer>
${extra}</body>
</html>
`;
}

const badge = (stage) =>
  stage ? `<span class="stage">${escapeHtml(stage.label)}</span>` : "";

const LIGHTBOX = `<script>
document.addEventListener("click",function(e){
  var t=e.target;
  if(t.matches&&t.matches("article img")){
    var o=document.createElement("div");o.className="lightbox";
    var i=new Image();i.src=t.src;i.alt=t.alt||"";
    o.appendChild(i);o.onclick=function(){o.remove()};
    document.body.appendChild(o);
  }
});
</script>`;

/* ---------- XMLエスケープ ---------- */
const xmlEsc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
   .replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/* ---------- ビルド ---------- */
function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, "posts"), { recursive: true });

  const postsDir = path.join(ROOT, "posts");
  const files = fs.existsSync(postsDir)
    ? fs.readdirSync(postsDir).filter((f) => f.endsWith(".md"))
    : [];
  const all = files.map((f) =>
    parsePost(fs.readFileSync(path.join(postsDir, f), "utf8"), f)
  );
  const drafts = all.filter((p) => p.draft);
  const posts = all
    .filter((p) => !p.draft)
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  /* 記事ページ */
  for (const p of posts) {
    const stageLine = p.stage
      ? `<p class="stage-line">${badge(p.stage)}<span class="stage-age">投稿から${p.stage.ageDays}日</span></p>`
      : "";
    const body = `<article style="--age:${p.stage ? p.stage.fade : 0}">
<p class="post-date">${escapeHtml(p.date)}</p>
<h1>${escapeHtml(p.title)}</h1>
${stageLine}
${p.html}
<p class="back"><a href="../index.html">← 一覧へ戻る</a></p>
</article>`;
    fs.writeFileSync(
      path.join(DIST, "posts", `${p.slug}.html`),
      page({
        title: `${p.title} — ${SITE.title}`,
        description: p.description,
        body,
        prefix: "../",
        og: { title: p.title, type: "article", url: `${SITE.url}/posts/${p.slug}.html`, image: p.ogImage },
        extra: LIGHTBOX,
      })
    );
  }

  /* トップページ */
  const items = posts
    .map(
      (p) => `<li style="--age:${p.stage ? p.stage.fade : 0}">
  <a class="post-link" href="posts/${p.slug}.html">
    <span class="post-date">${escapeHtml(p.date)} ${badge(p.stage)}</span>
    <span class="post-title">${escapeHtml(p.title)}</span>
    ${p.description ? `<span class="post-desc">${escapeHtml(p.description)}</span>` : ""}
  </a>
</li>`
    )
    .join("\n");
  const indexBody = posts.length
    ? `<ul class="post-list">\n${items}\n</ul>`
    : `<p>まだ記事がありません。<code>posts/</code> にMarkdownを追加するか、<a href="admin/index.html">管理ページ</a>から投稿してください。</p>`;
  fs.writeFileSync(
    path.join(DIST, "index.html"),
    page({ title: SITE.title, description: SITE.description, body: indexBody, prefix: "" })
  );

  /* 庭ページ */
  const plots = posts
    .filter((p) => p.stage)
    .map(
      (p) => `<li style="--age:${p.stage.fade}">
  <a href="posts/${p.slug}.html">
    <span class="plot-stage">${escapeHtml(p.stage.label)}</span>
    <span class="plot-title">${escapeHtml(p.title)}</span>
    <span class="plot-date">${escapeHtml(p.date)} · ${p.stage.ageDays}日目</span>
  </a>
</li>`
    )
    .join("\n");
  const gardenBody = `<h1 class="page-title">庭</h1>
<p class="garden-note">記事たちのいまの姿。時間とともに移ろいます。</p>
${plots ? `<ul class="garden">\n${plots}\n</ul>` : "<p>まだ何も植わっていません。</p>"}`;
  fs.writeFileSync(
    path.join(DIST, "garden.html"),
    page({
      title: `庭 — ${SITE.title}`,
      description: "記事たちのいまの姿",
      body: gardenBody,
      prefix: "",
      og: { title: "庭", url: `${SITE.url}/garden.html` },
    })
  );

  /* 404ページ */
  fs.writeFileSync(
    path.join(DIST, "404.html"),
    page({
      title: `ページが見つかりません — ${SITE.title}`,
      description: SITE.description,
      body: `<article><h1>404</h1><p>お探しのページは見つかりませんでした。移動したか、枯れて土に還ったのかもしれません。</p><p><a href="${SITE.url}/">← トップへ戻る</a></p></article>`,
      prefix: SITE.url + "/",
    })
  );

  /* RSSフィード */
  const rssItems = posts
    .slice(0, 20)
    .map((p) => `<item>
<title>${xmlEsc(p.title)}</title>
<link>${SITE.url}/posts/${p.slug}.html</link>
<guid>${SITE.url}/posts/${p.slug}.html</guid>
<pubDate>${new Date(p.date + "T09:00:00+09:00").toUTCString()}</pubDate>
<description>${xmlEsc(p.description || p.title)}</description>
</item>`)
    .join("\n");
  fs.writeFileSync(
    path.join(DIST, "feed.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
<title>${xmlEsc(SITE.title)}</title>
<link>${SITE.url}/</link>
<description>${xmlEsc(SITE.description)}</description>
<language>ja</language>
${rssItems}
</channel>
</rss>
`
  );

  /* sitemap.xml と robots.txt */
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${SITE.url}/`, lastmod: today },
    { loc: `${SITE.url}/garden.html`, lastmod: today },
    ...posts.map((p) => ({ loc: `${SITE.url}/posts/${p.slug}.html`, lastmod: p.date })),
  ]
    .map((u) => `<url><loc>${xmlEsc(u.loc)}</loc><lastmod>${u.lastmod}</lastmod></url>`)
    .join("\n");
  fs.writeFileSync(
    path.join(DIST, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
  );
  fs.writeFileSync(path.join(DIST, "robots.txt"), `Sitemap: ${SITE.url}/sitemap.xml\n`);

  /* アセット類 */
  fs.cpSync(path.join(ROOT, "assets"), path.join(DIST, "assets"), { recursive: true });
  fs.cpSync(path.join(ROOT, "admin"), path.join(DIST, "admin"), { recursive: true });
  const imagesDir = path.join(ROOT, "images");
  if (fs.existsSync(imagesDir)) {
    fs.cpSync(imagesDir, path.join(DIST, "images"), { recursive: true });
  }
  fs.writeFileSync(path.join(DIST, ".nojekyll"), "");

  console.log(
    `✔ built ${posts.length} post(s)` +
      (drafts.length ? ` (+ 下書き${drafts.length}件は非公開)` : "") +
      ` | 節気: ${sekki.name} → dist/`
  );
}

build();
