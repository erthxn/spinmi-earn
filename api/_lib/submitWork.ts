import { validateInitData } from './initData.js';
import { MSG_COMMUNITY_LINK, normalizeCommunityLink } from './communityLink.js';
import { money, type DataStore, type Payout } from './models.js';
import { publicUser, type Registration } from './registration.js';
import { findTask, PLACEHOLDER_TASKS, type EarnTask } from './tasks.js';
import {
  allocateTag,
  isTelegramMessageLink,
  normalizeCreationLink,
  normalizeGroupLink,
} from './spinTask.js';

export const MSG_NOT_APPROVED = 'Your SpinMi Earn sign-up must be approved before you can submit work.';
export const MSG_INVALID_TASK = 'Choose a task from the list.';
export const MSG_INVALID_PROOF = 'Add a link or a short description of the work.';
export const MSG_NOT_REGISTERED = 'No registration was found for this Telegram account.';

export const MSG_CREATION_LINK = 'Paste the Spin emoji link from @spinmibot.';
export const MSG_GROUP_LINK = 'Paste the link to the buybot message in the group that shows your Spin emoji (e.g. t.me/c/4227694911/55053).';
export const MSG_DUP_GROUP = 'A Spin emoji for this group was already submitted. Copied or duplicate groups do not count.';
export const MSG_DUP_CREATION = 'This Spin emoji link was already submitted. Copied or duplicate links do not count.';

export type SubmitWorkBody = {
  taskId?: string;
  proof?: string;
  note?: string;
  creationLink?: string;
  groupLink?: string;
  /** Link to the buybot message in the group that shows the Spin emoji (proof it was added). */
  buybotLink?: string;
  /** Public or invite link of the coin's Telegram group or channel. */
  communityLink?: string;
};


function fail(http: 400 | 409, reason: string, message: string, extra: Record<string, unknown> = {}) {
  return { http, body: { ok: false, reason, message, ...extra } };
}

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
  const note = (body.note ?? '').trim() || null;
  if (note && note.length > 500) {
    return { http: 400 as const, body: { ok: false, reason: 'INVALID_NOTE', message: 'Keep the note under 500 characters.' } };
  }

  let proof = (body.proof ?? '').trim();
  let details: Record<string, unknown> | null = null;
  let memberForNotify: Registration = member;

  if (task.kind === 'spin-emoji') {
    const creationRaw = (body.creationLink ?? body.proof ?? '').trim();
    const groupRaw = (body.buybotLink ?? body.groupLink ?? '').trim();
    const creationKey = creationRaw.length <= 500 ? normalizeCreationLink(creationRaw) : null;
    if (!creationKey) return fail(400, 'INVALID_CREATION_LINK', MSG_CREATION_LINK);
    const groupKey = groupRaw.length <= 300 && isTelegramMessageLink(groupRaw) ? normalizeGroupLink(groupRaw) : null;
    if (!groupKey) return fail(400, 'INVALID_GROUP_LINK', MSG_GROUP_LINK);
    const communityRaw = (body.communityLink ?? '').trim();
    const communityLink = normalizeCommunityLink(communityRaw);
    if (!communityLink) return fail(400, 'INVALID_COMMUNITY_LINK', MSG_COMMUNITY_LINK);

    if (await store.hasLink(`group:${groupKey}`)) return fail(409, 'DUPLICATE_GROUP_LINK', MSG_DUP_GROUP);
    if (await store.hasLink(`creation:${creationKey}`)) return fail(409, 'DUPLICATE_CREATION_LINK', MSG_DUP_CREATION);

    if (!member.tag) {
      const tag = await allocateTag(member, (t, id) => store.claimTag(t, id));
      memberForNotify = (await store.update(member.telegramId, { tag })) ?? { ...member, tag };
    }

    if (!(await store.claimLink(`group:${groupKey}`, { telegramId: member.telegramId, kind: 'group' }))) {
      return fail(409, 'DUPLICATE_GROUP_LINK', MSG_DUP_GROUP);
    }
    if (!(await store.claimLink(`creation:${creationKey}`, { telegramId: member.telegramId, kind: 'creation' }))) {
      await store.releaseLink(`group:${groupKey}`);
      return fail(409, 'DUPLICATE_CREATION_LINK', MSG_DUP_CREATION);
    }

    proof = creationRaw;
    details = {
      creationLink: creationRaw,
      creationKey,
      groupLink: groupKey,
      buybotLink: groupRaw,
      communityLink,
      communityLinkInput: communityRaw,
      groupKey,
      tag: memberForNotify.tag ?? null,
      submittedAt: now.toISOString(),
    };
  } else if (proof.length < 1 || proof.length > 2000) {
    return { http: 400 as const, body: { ok: false, reason: 'INVALID_PROOF', message: MSG_INVALID_PROOF } };
  }

  const payout = await store.createPayout({
    telegramId: member.telegramId,
    amount: task.amount,
    currency: task.currency,
    note,
    taskId: task.id,
    taskTitle: task.title,
    proof,
    details,
  });

  if (notifyAdmin) {
    try {
      await notifyAdmin(payout, memberForNotify);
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
      registration: memberForNotify,
      ...listed,
    },
  };
}
