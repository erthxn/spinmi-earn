import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeAdmin } from '../_lib/adminHttp.js';
import { payoutsCsv, registrationsCsv } from '../_lib/csv.js';
import { readJsonBody, send } from '../_lib/http.js';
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
  // Pick the kind from the (unsigned) body first, then verify the signature for that exact action.
  const kind = readJsonBody(req).kind === 'payouts' ? 'payouts' : 'registrations';
  const action = kind === 'payouts' ? 'export-payouts' : 'export-registrations';
  const auth = authorizeAdmin(req, 0, action);
  if (!auth.ok) {
    send(res, auth.http, auth.body);
    return;
  }
  const store = await getStore();
  const filename = kind === 'payouts' ? 'spinmi-earn-payouts.csv' : 'spinmi-earn-registrations.csv';
  const members = await store.listRegistrations();
  const csv = kind === 'payouts' ? payoutsCsv(await store.listPayouts(), members) : registrationsCsv(members);
  await store.logAdminAction({ adminId: auth.adminId, action, payload: { filename, bytes: csv.length } });
  send(res, 200, { ok: true, kind, filename, csv });
}
