import { validateInitData } from './initData.js';
import { money, type DataStore, type Payout } from './models.js';
import { publicUser, type Registration } from './registration.js';
import { findTask, PLACEHOLDER_TASKS, type EarnTask } from './tasks.js';

export const MSG_NOT_APPROVED = 'Your SpinMi Earn sign-up must be approved before you can submit work.';
export const MSG_INVALID_TASK = 'Choose a task from the list.';
export const MSG_INVALID_PROOF = 'Add a link or a short description of the work.';
export const MSG_NOT_REGISTERED = 'No registration was found for this Telegram account.';

export type SubmitWorkBody = {
  taskId?: string;
  proof?: string;
  note?: string;
};

export type WorkNotifier = (payout: Payout, member: Registration) => Promise<unknown>;

function tally(rows: Payout[], currency = 'USD') {
  const sums = { earned: 0, pending: 0, approved: 0, declined: 0 };
  for (const row of rows) {
    const amount = Number(row.amount) || 0;
    if (row.status === 'paid') sums.earned += amount;
    else if (row.status === 'pending') sums.pending += amount;
    else if (row.status === 'approved') sums.approved += amount;
    else if (row.status === 'declined') sums.declined += amount;
  }
  return {
    earned: money(sums.earned),
    pending: money(sums.pending),
    approved: money(sums.approved),
    declined: money(sums.declined),
    currency,
  };
}

export function listMemberPayouts(all: Payout[], telegramId: number) {
  const payouts = all.filter((row) => row.telegramId === telegramId).sort((a, b) => b.id - a.id);
  return { payouts, totals: tally(payouts) };
}

export async function loadMemberPayouts(
  initData: string | null,
  botToken: string,
  store: DataStore,
  nowSeconds?: number,
) {
  const validated = validateInitData(initData, botToken, nowSeconds);
  if (!validated.ok) {
    return { http: 401 as const, body: { ok: false, reason: validated.reason, message: validated.message } };
  }
  const member = await store.get(validated.user.id);
  if (!member) {
    return { http: 404 as const, body: { ok: false, reason: 'NOT_FOUND', message: MSG_NOT_REGISTERED } };
  }
  if (member.status !== 'approved') {
    return { http: 403 as const, body: { ok: false, reason: 'NOT_APPROVED', message: MSG_NOT_APPROVED } };
  }
  const listed = listMemberPayouts(await store.listPayouts(), member.telegramId);
  return { http: 200 as const, body: { ok: true, user: publicUser(validated.user), ...listed } };
}

export async function submitMemberWork(
  initData: string | null,
  botToken: string,
  body: SubmitWorkBody,
  store: DataStore,
  now: Date = new Date(),
  notifyAdmin?: WorkNotifier,
  tasks: EarnTask[] = PLACEHOLDER_TASKS,
) {
  const validated = validateInitData(initData, botToken, Math.floor(now.getTime() / 1000));
  if (!validated.ok) {
    return { http: 401 as const, body: { ok: false, reason: validated.reason, message: validated.message } };
  }
  const member = await store.get(validated.user.id);
  if (!member) {
    return { http: 404 as const, body: { ok: false, reason: 'NOT_FOUND', message: MSG_NOT_REGISTERED } };
  }
  if (member.status !== 'approved') {
    return { http: 403 as const, body: { ok: false, reason: 'NOT_APPROVED', message: MSG_NOT_APPROVED } };
  }
  const task = findTask(body.taskId, tasks);
  if (!task) {
    return { http: 400 as const, body: { ok: false, reason: 'INVALID_TASK', message: MSG_INVALID_TASK } };
  }
  const proof = (body.proof ?? '').trim();
  if (proof.length < 1 || proof.length > 2000) {
    return { http: 400 as const, body: { ok: false, reason: 'INVALID_PROOF', message: MSG_INVALID_PROOF } };
  }
  const note = (body.note ?? '').trim() || null;
  if (note && note.length > 500) {
    return { http: 400 as const, body: { ok: false, reason: 'INVALID_NOTE', message: 'Keep the note under 500 characters.' } };
  }

  const payout = await store.createPayout({
    telegramId: member.telegramId,
    amount: task.amount,
    currency: task.currency,
    note,
    taskId: task.id,
    taskTitle: task.title,
    proof,
  });

  if (notifyAdmin) {
    try {
      await notifyAdmin(payout, member);
    } catch {
      console.error('payout admin notify threw');
    }
  }

  const listed = listMemberPayouts(await store.listPayouts(), member.telegramId);
  return {
    http: 201 as const,
    body: {
      ok: true,
      user: publicUser(validated.user),
      payout,
      registration: member,
      ...listed,
    },
  };
}
