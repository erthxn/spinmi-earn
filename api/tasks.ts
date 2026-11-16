import type { VercelRequest, VercelResponse } from '@vercel/node';
import { MSG_UNSIGNED, validateInitData } from './_lib/initData.js';
import { botToken, readInitData, send } from './_lib/http.js';
import { PLACEHOLDER_TASKS } from './_lib/tasks.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    send(res, 405, { ok: false, reason: 'METHOD_NOT_ALLOWED', message: 'Use GET.' });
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
  const validated = validateInitData(initData, token);
  if (!validated.ok) {
    send(res, 401, { ok: false, reason: validated.reason, message: validated.message });
    return;
  }
  send(res, 200, { ok: true, tasks: PLACEHOLDER_TASKS });
}
