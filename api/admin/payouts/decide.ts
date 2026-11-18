import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeAdmin } from '../../_lib/adminHttp.js';
import { readJsonBody, send } from '../../_lib/http.js';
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
  // Read the unsigned body only to pick which signature to verify; authorizeAdmin checks it below.
  const preview = readJsonBody(req);
  const rawId = preview.payoutId;
  const resourceId = typeof rawId === 'number' ? rawId : Number(rawId) || 0;
  const decisionRaw = typeof preview.decision === 'string' ? preview.decision.trim().toLowerCase() : '';
  const action = decisionRaw === 'decline' || decisionRaw === 'declined' ? 'decline' : 'paid';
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
    reason: typeof auth.body.reason === 'string' ? auth.body.reason : null,
  });
  send(res, result.http, result.body);
}
