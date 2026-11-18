import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeAdmin } from '../../_lib/adminHttp.js';
import { send } from '../../_lib/http.js';
import { createPayout } from '../../_lib/payouts.js';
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
  const preview = authorizeAdmin(req, 0, 'payout-create');
  if (!preview.ok) {
    send(res, preview.http, preview.body);
    return;
  }
  const telegramId = Number(preview.body.telegramId);
  const auth = authorizeAdmin(req, Number.isFinite(telegramId) ? telegramId : 0, 'payout-create');
  if (!auth.ok) {
    send(res, auth.http, auth.body);
    return;
  }
  const result = await createPayout(await getStore(), {
    adminId: auth.adminId,
    telegramId,
    amount: auth.body.amount as string | number,
    currency: typeof auth.body.currency === 'string' ? auth.body.currency : undefined,
    note: typeof auth.body.note === 'string' ? auth.body.note : null,
  });
  send(res, result.http, result.body);
}
