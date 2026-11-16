import type { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyAdminRequest } from '../_lib/adminAuth.js';
import { decideRegistration, type DecideBody } from '../_lib/decide.js';
import { botToken, readJsonBody, send } from '../_lib/http.js';
import { getStore } from '../_lib/store.js';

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

  const body = readJsonBody(req) as DecideBody;
  const timestampHeader = req.headers['x-spinmi-timestamp'];
  const signatureHeader = req.headers['x-spinmi-signature'];
  const timestamp = Array.isArray(timestampHeader) ? timestampHeader[0] : timestampHeader || '';
  const signature = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader || '';

  const adminId = typeof body.adminId === 'number' ? body.adminId : Number(body.adminId);
  const telegramId = typeof body.telegramId === 'number' ? body.telegramId : Number(body.telegramId);
  const decision = typeof body.decision === 'string' ? body.decision : '';

  const verified = verifyAdminRequest({
    botToken: token,
    timestamp,
    signature,
    adminId: Number.isFinite(adminId) ? adminId : 0,
    telegramId: Number.isFinite(telegramId) ? telegramId : 0,
    decision,
  });
  if (!verified.ok) {
    const http = verified.reason === 'SERVER_MISCONFIGURED' ? 500 : 401;
    send(res, http, { ok: false, reason: verified.reason, message: verified.message });
    return;
  }

  const result = await decideRegistration(body, await getStore());
  send(res, result.http, result.body);
}
