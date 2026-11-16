import type { VercelRequest, VercelResponse } from '@vercel/node';
import { MSG_UNSIGNED } from './_lib/initData.js';
import { notifyAdminOfRegistration } from './_lib/notify.js';
import { submitRegistration, type RegisterBody } from './_lib/register.js';
import { getStore } from './_lib/store.js';
import { botToken, readInitData, readJsonBody, send } from './_lib/http.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, reason: 'METHOD_NOT_ALLOWED', message: 'Use POST.' });
    return;
  }
  const initData = readInitData(req);
  if (!initData) {
    send(res, 401, { ok: false, reason: 'MISSING_INIT_DATA', message: MSG_UNSIGNED });
    return;
  }
  const token = botToken();
  if (!token) {
    send(res, 500, { ok: false, reason: 'SERVER_MISCONFIGURED', message: 'The server is missing its Telegram token.' });
    return;
  }
  const body = readJsonBody(req) as RegisterBody;
  const result = await submitRegistration(initData, token, body, await getStore(), new Date(), (record) =>
    notifyAdminOfRegistration(token, record),
  );
  send(res, result.http, result.body);
}
