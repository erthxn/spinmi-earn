import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeAdmin } from '../_lib/adminHttp.js';
import { send } from '../_lib/http.js';
import { getStore } from '../_lib/store.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST' && req.method !== 'GET') {
    send(res, 405, { ok: false, reason: 'METHOD_NOT_ALLOWED', message: 'Use POST.' });
    return;
  }
  const auth = authorizeAdmin(req, 0, 'stats');
  if (!auth.ok) {
    send(res, auth.http, auth.body);
    return;
  }
  const store = await getStore();
  const stats = await store.stats();
  await store.logAdminAction({ adminId: auth.adminId, action: 'stats' });
  send(res, 200, { ok: true, stats });
}
