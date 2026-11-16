import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeAdmin } from '../../_lib/adminHttp.js';
import { send } from '../../_lib/http.js';
import { decidePayout } from '../../_lib/payouts.js';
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
  const bodyPreview = authorizeAdmin(req, 0, 'paid');
  const rawId = bodyPreview.ok ? bodyPreview.body.payoutId : undefined;
  const resourceId = typeof rawId === 'number' ? rawId : Number(rawId) || 0;
  const decisionRaw = bodyPreview.ok && typeof bodyPreview.body.decision === 'string' ? bodyPreview.body.decision : '';
  const action = decisionRaw.trim().toLowerCase() === 'decline' || decisionRaw.trim().toLowerCase() === 'declined' ? 'decline' : 'paid';
  const auth = authorizeAdmin(req, resourceId, action);
  if (!auth.ok) {
    send(res, auth.http, auth.body);
    return;
  }
  const result = await decidePayout(await getStore(), {
    adminId: auth.adminId,
    payoutId: auth.body.payoutId as number | string | undefined,
    ref: typeof auth.body.ref === 'string' ? auth.body.ref : undefined,
    decision: typeof auth.body.decision === 'string' ? auth.body.decision : action,
  });
  send(res, result.http, result.body);
}
