/**
 * Copyright (c) 2026 Tomohiko Ariki
 * Licensed under the MIT License. See LICENSE file in the project root for details.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import type { Hono } from 'hono';
import { createApp } from '../../../src/api/app.js';
import { Tokenizer } from '../../../src/domain/tokenizer/Tokenizer.js';

describe('GET /api/docs', () => {
  let app: Hono;

  beforeAll(async () => {
    const tokenizer = await Tokenizer.initialize();
    app = createApp(tokenizer);
  }, 30_000);

  it('200とHTMLを返す', async () => {
    const res = await app.request('/api/docs');

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/html');
  });

  it('エンドポイント名とエラーコードを含む', async () => {
    const res = await app.request('/api/docs');
    const html = await res.text();

    expect(html).toContain('/api/generate');
    expect(html).toContain('429');
  });
});
