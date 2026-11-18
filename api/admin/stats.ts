import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeAdmin } from '../_lib/adminHttp.js';
import { readJsonBody, send } from '../_lib/http.js';
import { getStore } from '../_lib/store.js';

/** Admin stats. Also hosts the signed maintenance ops `backup-all` and `wipe-all`
 *  (kept here so the project stays within the Vercel function limit). */
export const WIPE_CONFIRMATION = 'WIPE SPINMI EARN';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST' && req.method !== 'GET') {
    send(res, 405, { ok: false, reason: 'METHOD_NOT_ALLOWED', message: 'Use POST.' });
    return;
  }
  const preview = readJsonBody(req);
  const op = preview.op === 'backup-all' || preview.op === 'wipe-all' ? preview.op : 'stats';
  const auth = authorizeAdmin(req, 0, op);
  if (!auth.ok) {
    send(res, auth.http, auth.body);
    return;
  }
  const store = await getStore();
  if (op === 'backup-all') {
    const data = await store.dumpAll();
    send(res, 200, { ok: true, exportedAt: new Date().toISOString(), data });
    return;
  }
  if (op === 'wipe-all') {
    if (auth.body.confirm !== WIPE_CONFIRMATION) {
      send(res, 400, { ok: false, reason: 'CONFIRM_REQUIRED', message: `Send confirm: "${WIPE_CONFIRMATION}".` });
      return;
    }
    const deleted = await store.wipeAll();
    const stats = await store.stats();
    send(res, 200, { ok: true, deleted, stats });
    return;
  }
  const stats = await store.stats();
  await store.logAdminAction({ adminId: auth.adminId, action: 'stats' });
  send(res, 200, { ok: true, stats });
}
