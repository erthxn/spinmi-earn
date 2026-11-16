import type { VercelRequest, VercelResponse } from '@vercel/node';
import { submitRegistration, type RegisterBody } from './_lib/register.ts';
import { blobStore } from './_lib/store.ts';
import { botToken, readInitData, readJsonBody, send } from './_lib/http.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, reason: 'METHOD_NOT_ALLOWED', message: 'Use POST.' });
    return;
  }
  const token = botToken();
  if (!token) {
    send(res, 500, { ok: false, reason: 'SERVER_MISCONFIGURED', message: 'The server is missing its Telegram token.' });
    return;
  }
  const body = readJsonBody(req) as RegisterBody;
  const result = await submitRegistration(readInitData(req), token, body, blobStore());
  send(res, result.http, result.body);
}
