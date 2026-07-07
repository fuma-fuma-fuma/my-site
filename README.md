# 小さな庭 — 軽量セルフホストブログ

GitHub Pagesで動く、依存ゼロ・最軽量の個人サイトエンジンです。
記事はMarkdownファイル、公開ページはHTML+CSSのみ(JSなし)で高速表示。
スマホの管理ページから投稿・編集・AI整形ができます。

## 構成

```
posts/       記事(Markdown)。1ファイル = 1ページ
assets/      公開サイトのCSS
admin/       スマホ用管理ページ(投稿・編集・AI整形)
build.js     ビルドスクリプト(Node標準機能のみ、npm install不要)
.github/     push時に自動ビルド&デプロイするActions
dist/        ビルド成果物(自動生成。コミット不要)
```

## セットアップ(初回のみ・約10分)

### 1. このリポジトリをpushする

```bash
git init
git add .
git commit -m "initial commit"
git branch -M main
git remote add origin https://github.com/<ユーザー名>/<リポジトリ名>.git
git push -u origin main
```

### 2. GitHub Pagesを有効化する

リポジトリの **Settings → Pages → Build and deployment → Source** を
**「GitHub Actions」** に変更します。

pushすると自動でビルドが走り、数分後に
`https://<ユーザー名>.github.io/<リポジトリ名>/` で公開されます。

### 3. スマホ編集用のトークンを作る

1. GitHubの **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
2. 設定:
   - **Repository access**: Only select repositories → このリポジトリだけを選択
   - **Permissions → Repository permissions → Contents**: **Read and write**
   - 有効期限はお好みで(切れたら再発行して管理ページに入れ直すだけです)
3. 発行されたトークン(`github_pat_...`)をコピー

### 4. 管理ページを設定する

スマホで `https://<ユーザー名>.github.io/<リポジトリ名>/admin/` を開き、
ユーザー名・リポジトリ名・トークンを入力して保存します。
ホーム画面に追加しておくとアプリのように使えます。

> トークンは端末のブラウザ内(localStorage)にのみ保存され、外部には送信されません。
> このリポジトリ限定の権限なので、万一漏れても影響範囲は最小です。
> 共用端末では使わないでください。

### 5. AI整形を使う場合(任意)

1. [Google AI Studio](https://aistudio.google.com/) で無料のAPIキーを発行
2. 管理ページの設定に `AIza...` を入力

エディタの「AI整形」ボタンで、書きなぐった本文に見出し・太字・箇条書きが付きます。
内容は書き換えない指示にしていますが、保存前に必ず確認してください。

## 日常の使い方

- **スマホから**: 管理ページ → 新しい記事を書く → (AI整形) → 保存して公開する
- **PCから**: `posts/2026-07-08-xxx.md` を追加してpushするだけ
- 反映まで1〜2分(GitHub Actionsのビルド時間)

記事ファイルの形式:

```markdown
---
title: 記事タイトル
date: 2026-07-08
description: 一覧に出る説明(省略可)
---

本文をMarkdownで書きます。
```

## ローカルで確認する

```bash
node build.js
# dist/index.html をブラウザで開く
```

## カスタマイズの入口

- サイト名・説明: `build.js` 冒頭の `SITE`
- 配色・書体: `assets/style.css` の `:root` 変数
- ページ構造: `build.js` の `page()` テンプレート

対応Markdownは軽量なサブセットです(見出し#〜###、太字、斜体、リンク、画像、
リスト、引用、コードブロック、区切り線)。表やネストしたリストが必要になったら、
`build.js` のパーサを拡張するか `marked` 等の導入を検討してください。
