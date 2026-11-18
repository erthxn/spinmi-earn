import type { VercelRequest, VercelResponse } from '@vercel/node';
import { blobPendingStore, handleUpdate, memoryPendingStore, webhookSecret, type Tg } from './_lib/botWebhook.js';
import { botToken, readJsonBody } from './_lib/http.js';
import { getStore } from './_lib/store.js';

let pendingStore: ReturnType<typeof blobPendingStore> | null = null;

function makeTg(token: string): Tg {
  return async (method, body) => {
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await response.json()) as { ok: boolean; result?: unknown; description?: string };
      if (!data.ok) console.error(`telegram ${method} failed:`, data.description);
      return data;
    } catch {
      console.error(`telegram ${method} network error`);
      return { ok: false, description: 'network error' };
    }
  };
}

/** Telegram webhook. Always answers 200 so Telegram never redelivers an update. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const token = botToken();
  if (req.method !== 'POST' || !token) {
    res.status(200).json({ ok: true });
    return;
  }
  const header = req.headers['x-telegram-bot-api-secret-token'];
  const secret = Array.isArray(header) ? header[0] : header;
  if (secret !== webhookSecret(token)) {
    res.status(401).json({ ok: false });
    return;
  }
  const started = Date.now();
  try {
    if (!pendingStore) {
      pendingStore = (process.env.BLOB_READ_WRITE_TOKEN || '').trim() ? blobPendingStore() : memoryPendingStore();
    }
    const update = readJsonBody(req);
    await handleUpdate({ tg: makeTg(token), store: await getStore(), pending: pendingStore, token }, update);
    const kind = (update as any).callback_query ? `callback ${(update as any).callback_query.data}` : 'message';
    console.log(`update ${kind} handled in ${Date.now() - started}ms`);
  } catch (error) {
    console.error('webhook handler error', error instanceof Error ? error.message : 'unknown');
  }
  res.status(200).json({ ok: true });
}
