/**
 * Copyright (c) 2026 Tomohiko Ariki
 * Licensed under the MIT License. See LICENSE file in the project root for details.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import type { Hono } from 'hono';
import { createApp } from '../../../src/api/app.js';
import { Tokenizer } from '../../../src/domain/tokenizer/Tokenizer.js';

describe('GET /about', () => {
  let app: Hono;

  beforeAll(async () => {
    const tokenizer = await Tokenizer.initialize();
    app = createApp(tokenizer);
  }, 30_000);

  it('200とHTMLを返す', async () => {
    const res = await app.request('/about');

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/html');
  });

  it('技法の説明・プライバシーポリシーの見出しを含む', async () => {
    const res = await app.request('/about');
    const html = await res.text();

    expect(html).toContain('カットアップ技法とは');
    expect(html).toContain('プライバシーポリシー');
  });
});
