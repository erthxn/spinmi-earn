import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeAdmin } from '../../_lib/adminHttp.js';
import { send } from '../../_lib/http.js';
import { findPayout } from '../../_lib/payouts.js';
import { getStore } from '../../_lib/store.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, reason: 'METHOD_NOT_ALLOWED', message: 'Use POST.' });
    return;
  }
  const auth = authorizeAdmin(req, 0, 'lookup');
  if (!auth.ok) {
    send(res, auth.http, auth.body);
    return;
  }
  const store = await getStore();
  const payout = await findPayout(store, {
    payoutId: auth.body.payoutId as number | string | undefined,
    ref: typeof auth.body.ref === 'string' ? auth.body.ref : typeof auth.body.payoutId === 'string' ? auth.body.payoutId : undefined,
  });
  if (!payout) {
    send(res, 404, { ok: false, reason: 'NOT_FOUND', message: 'No payout was found for that reference.' });
    return;
  }
  const registration = await store.get(payout.telegramId);
  send(res, 200, { ok: true, payout, registration });
}
