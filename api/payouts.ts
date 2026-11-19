import type { VercelRequest, VercelResponse } from '@vercel/node';
import { MSG_UNSIGNED } from './_lib/initData.js';
import { botToken, readInitData, readJsonBody, send } from './_lib/http.js';
import { notifyAdminOfPayout } from './_lib/notify.js';
import { getStore } from './_lib/store.js';
import { loadMemberPayouts, submitMemberWork } from './_lib/submitWork.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    send(res, 405, { ok: false, reason: 'METHOD_NOT_ALLOWED', message: 'Use GET or POST.' });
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
  const store = await getStore();
  if (req.method === 'GET') {
    const result = await loadMemberPayouts(initData, token, store);
    send(res, result.http, result.body);
    return;
  }
  const body = readJsonBody(req);
  const result = await submitMemberWork(
    initData,
    token,
    {
      taskId: typeof body.taskId === 'string' ? body.taskId : undefined,
      proof: typeof body.proof === 'string' ? body.proof : undefined,
      note: typeof body.note === 'string' ? body.note : undefined,
      creationLink: typeof body.creationLink === 'string' ? body.creationLink : undefined,
      groupLink: typeof body.groupLink === 'string' ? body.groupLink : undefined,
      buybotLink: typeof body.buybotLink === 'string' ? body.buybotLink : undefined,
      communityLink: typeof body.communityLink === 'string' ? body.communityLink : undefined,
    },
    store,
    new Date(),
    (payout, member) => notifyAdminOfPayout(token, payout, member),
  );
  send(res, result.http, result.body);
}
