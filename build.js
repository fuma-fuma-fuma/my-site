#!/usr/bin/env node
/**
 * build.js — 依存ゼロの静的サイトビルダー
 *
 * posts/*.md を読み取り、dist/ に HTML を生成します。
 *   node build.js
 *
 * 記事ファイルの形式:
 *   ---
 *   title: 記事タイトル
 *   date: 2026-07-07
 *   description: 一覧に表示される説明(省略可)
 *   ---
 *   本文(Markdown)
 *
 * 対応しているMarkdown(シンプルなサブセット):
 *   # 見出し1〜3 / **太字** / *斜体* / `コード` / ```コードブロック```
 *   - 箇条書き / 1. 番号リスト / > 引用 / --- 区切り線
 *   [リンク](url) / ![画像](url)
 */

const fs = require("fs");
const path = require("path");

const SITE = {
  title: "小さな庭",            // ← サイト名(自由に変更してください)
  description: "植物・料理・音楽・コードの記録",
  lang: "ja",
};

const ROOT = __dirname;
const DIST = path.join(ROOT, "dist");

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
  let list = null;      // "ul" | "ol" | null
  let para = [];

  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  const closePara = () => {
    if (para.length) { out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; }
  };
  const closeAll = () => { closePara(); closeList(); };

  while (i < lines.length) {
    const line = lines[i];

    // コードブロック
    if (/^```/.test(line)) {
      closeAll();
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) { buf.push(lines[i]); i++; }
      out.push(`<pre><code>${escapeHtml(buf.join("\n"))}</code></pre>`);
      i++;
      continue;
    }
    // 空行
    if (/^\s*$/.test(line)) { closeAll(); i++; continue; }
    // 見出し
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) { closeAll(); const n = h[1].length; out.push(`<h${n + 1}>${inline(h[2])}</h${n + 1}>`); i++; continue; }
    // 区切り線
    if (/^(---|\*\*\*)\s*$/.test(line)) { closeAll(); out.push("<hr>"); i++; continue; }
    // 引用
    if (/^>\s?/.test(line)) {
      closeAll();
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, "")); i++; }
      out.push(`<blockquote><p>${buf.map(inline).join("<br>")}</p></blockquote>`);
      continue;
    }
    // 箇条書き
    const ul = line.match(/^[-*]\s+(.*)$/);
    if (ul) { closePara(); if (list !== "ul") { closeList(); out.push("<ul>"); list = "ul"; } out.push(`<li>${inline(ul[1])}</li>`); i++; continue; }
    // 番号リスト
    const ol = line.match(/^\d+\.\s+(.*)$/);
    if (ol) { closePara(); if (list !== "ol") { closeList(); out.push("<ol>"); list = "ol"; } out.push(`<li>${inline(ol[1])}</li>`); i++; continue; }
    // 通常の段落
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
  return {
    slug,
    title: meta.title || slug,
    date: meta.date || slug.slice(0, 10),
    description: meta.description || "",
    html: markdownToHtml(body),
  };
}

/* ---------- テンプレート ---------- */

function page({ title, description, body, cssPath, homePath }) {
  return `<!doctype html>
<html lang="${SITE.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description || SITE.description)}">
<link rel="stylesheet" href="${cssPath}">
</head>
<body>
<header class="site-head">
  <a class="site-title" href="${homePath}"><span class="dot"></span>${escapeHtml(SITE.title)}</a>
</header>
<main>
${body}
</main>
<footer class="site-foot">
  <p>${escapeHtml(SITE.title)} — ${escapeHtml(SITE.description)}</p>
</footer>
</body>
</html>
`;
}

/* ---------- ビルド ---------- */

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, "posts"), { recursive: true });

  // 記事を読み込み
  const postsDir = path.join(ROOT, "posts");
  const files = fs.existsSync(postsDir)
    ? fs.readdirSync(postsDir).filter((f) => f.endsWith(".md"))
    : [];
  const posts = files
    .map((f) => parsePost(fs.readFileSync(path.join(postsDir, f), "utf8"), f))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  // 各記事ページ
  for (const p of posts) {
    const body = `<article>
<p class="post-date">${escapeHtml(p.date)}</p>
<h1>${escapeHtml(p.title)}</h1>
${p.html}
<p class="back"><a href="../index.html">← 一覧へ戻る</a></p>
</article>`;
    fs.writeFileSync(
      path.join(DIST, "posts", `${p.slug}.html`),
      page({ title: `${p.title} — ${SITE.title}`, description: p.description, body, cssPath: "../assets/style.css", homePath: "../index.html" })
    );
  }

  // トップページ(記事一覧)
  const items = posts
    .map(
      (p) => `<li>
  <a class="post-link" href="posts/${p.slug}.html">
    <span class="post-date">${escapeHtml(p.date)}</span>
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
    page({ title: SITE.title, description: SITE.description, body: indexBody, cssPath: "assets/style.css", homePath: "index.html" })
  );

  // アセットと管理ページをコピー
  fs.cpSync(path.join(ROOT, "assets"), path.join(DIST, "assets"), { recursive: true });
  fs.cpSync(path.join(ROOT, "admin"), path.join(DIST, "admin"), { recursive: true });

  // Jekyll処理を無効化(Pagesで必要)
  fs.writeFileSync(path.join(DIST, ".nojekyll"), "");

  console.log(`✔ built ${posts.length} post(s) → dist/`);
}

build();
