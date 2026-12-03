/**
 * Copyright (c) 2026 Tomohiko Ariki
 * Licensed under the MIT License. See LICENSE file in the project root for details.
 */

import { Hono } from 'hono';

const API_DOCS = {
  endpoint: 'POST /api/generate',
  request: {
    texts: 'string[] (1件以上、1件あたり10万字、合計30万字まで)',
    maxWords: 'number (任意、1〜5000、デフォルト1000)',
    chainLength: 'number (任意、1〜5、デフォルト2)',
  },
  response: {
    text: 'string (生成された文章)',
    wordCount: 'number (実際に生成された語数)',
  },
  errors: {
    400: 'validation_error - リクエスト内容が不正',
    413: 'リクエストボディが大きすぎる',
    429: 'rate_limited - レート制限超過',
    500: 'internal_error - 予期しないエラー',
  },
  rateLimit: '送信元ごとに1分間10回まで',
};

// エスケープ処理をしていないため、API_DOCSのような静的データのみを渡すこと
// (利用者入力由来の値を渡すとXSSの踏み台になる)
function rows(fields: Record<string, string>): string {
  return Object.entries(fields)
    .map(([key, desc]) => `<tr><td><code>${key}</code></td><td>${desc}</td></tr>`)
    .join('\n');
}

// API_DOCSを単一の情報源として、人間が読めるHTMLページを組み立てる
// (docs/functional-design.mdの「APIドキュメント」を参照)
function renderDocsHtml(docs: typeof API_DOCS): string {
  return `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>API仕様書 - カットアップメーカー</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@400;700;800&family=Shippori+Mincho:wght@400;600&family=Zen+Kaku+Gothic+New:wght@400;500;700;900&family=DotGothic16&display=swap"
    />
    <link rel="stylesheet" href="/styles.css" />
  </head>
  <body>
    <div class="board">
      <nav class="site-nav" aria-label="ページ">
        <a href="/">トップ</a>
        <a href="/about">このアプリについて</a>
        <a href="/api/docs" aria-current="page">API仕様書</a>
      </nav>

      <header class="masthead page-masthead">
        <h1 class="tab-label page-title">API仕様書</h1>
      </header>

      <main>
        <section class="desk-section" aria-labelledby="endpoint-heading">
          <h2 id="endpoint-heading" class="tab-label">エンドポイント</h2>
          <div class="paper-card prose">
            <p><code>${docs.endpoint}</code></p>
            <p>認証は不要です。利用規約は<a href="/about#api-terms">このアプリについて</a>を参照してください。</p>
          </div>
        </section>

        <section class="desk-section" aria-labelledby="request-heading">
          <h2 id="request-heading" class="tab-label">リクエスト(JSON本文)</h2>
          <div class="paper-card prose">
            <table>
              <tbody>
                ${rows(docs.request)}
              </tbody>
            </table>
          </div>
        </section>

        <section class="desk-section" aria-labelledby="response-heading">
          <h2 id="response-heading" class="tab-label">レスポンス(200)</h2>
          <div class="paper-card prose">
            <table>
              <tbody>
                ${rows(docs.response)}
              </tbody>
            </table>
          </div>
        </section>

        <section class="desk-section" aria-labelledby="errors-heading">
          <h2 id="errors-heading" class="tab-label">エラーコード</h2>
          <div class="paper-card prose">
            <table>
              <tbody>
                ${rows(
                  Object.fromEntries(
                    Object.entries(docs.errors).map(([code, desc]) => [`HTTP ${code}`, desc])
                  )
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section class="desk-section" aria-labelledby="rate-limit-heading">
          <h2 id="rate-limit-heading" class="tab-label">レート制限</h2>
          <div class="paper-card prose">
            <p>${docs.rateLimit}。超過時は429(<code>rate_limited</code>)を返します。</p>
          </div>
        </section>
      </main>
    </div>
  </body>
</html>
`;
}

export function createDocsRoute(): Hono {
  const app = new Hono();

  app.get('/', (c) => c.html(renderDocsHtml(API_DOCS)));

  return app;
}
