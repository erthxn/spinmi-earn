import { describe, expect, it } from 'vitest';
import { computeInitDataHash } from '../api/_lib/initData.js';
import { formatAdminPayoutMessage } from '../api/_lib/notify.js';
import { memoryStore } from '../api/_lib/store.js';
import { MSG_INVALID_PROOF, MSG_NOT_APPROVED, submitMemberWork } from '../api/_lib/submitWork.js';
import type { EarnTask } from '../api/_lib/tasks.js';

// Generic proof-style task (the live list now only has the structured Spin emoji task, covered in spinTask.test.ts).
const PLACEHOLDER_TASKS: EarnTask[] = [
  { id: 'proof-task', title: 'Proof task', description: 'Generic proof task', amount: '1.99', currency: 'USD', kind: 'proof' },
];

const TEST_TOKEN = '123456789:TEST_TOKEN_DO_NOT_USE';
const USER_ID = 424242424;
const NOW = 1_737_000_000;

function signedInitData(premium = true): string {
  const payload: Record<string, unknown> = {
    id: USER_ID,
    first_name: 'Ada',
    last_name: 'Lovelace',
    username: 'ada',
    language_code: 'en',
  };
  if (premium) payload.is_premium = true;
  const fields: Record<string, string> = {
    user: JSON.stringify(payload),
    auth_date: String(NOW),
    query_id: 'AAEAAATEST',
  };
  const dataCheckString = Object.keys(fields)
    .sort()
    .map((key) => `${key}=${fields[key]}`)
    .join('\n');
  const hash = computeInitDataHash(TEST_TOKEN, dataCheckString);
  return new URLSearchParams({ ...fields, hash }).toString();
}

async function member(status: 'pending' | 'approved' | 'rejected' = 'approved') {
  const store = memoryStore();
  await store.create({
    telegramId: USER_ID,
    fullName: 'Ada Lovelace',
    username: 'ada',
    tgUsername: 'ada',
    isPremium: true,
    status,
    acceptedAt: '2026-11-16T14:20:00.000Z',
    acknowledgedAt: '2026-11-16T14:20:00.000Z',
    decidedAt: status === 'pending' ? null : '2026-11-16T15:00:00.000Z',
    tonInput: 'foundation.ton',
    tonAddress: '0:83dfd552e63729b472fcbcc8c45ebcc6691702558b68ec7527e1ba403a0f31a8',
  });
  return store;
}

describe('member work submissions', () => {
  it('creates a pending payout with SME-00001 and notifies the admin', async () => {
    const store = await member('approved');
    const notifications: string[] = [];
    const task = PLACEHOLDER_TASKS[0];
    const result = await submitMemberWork(
      signedInitData(),
      TEST_TOKEN,
      { taskId: task.id, proof: 'https://t.me/ada/12', note: 'first pack' },
      store,
      new Date(NOW * 1000),
      async (payout) => {
        notifications.push(payout.ref);
        return { notified: true };
      },
      PLACEHOLDER_TASKS,
    );
    expect(result.http).toBe(201);
    expect(result.body).toMatchObject({ ok: true });
    const payout = (result.body as { payout: { ref: string; status: string; amount: string; proof: string; taskTitle: string } }).payout;
    expect(payout.ref).toBe('SME-00001');
    expect(payout.status).toBe('pending');
    expect(payout.amount).toBe(task.amount);
    expect(payout.proof).toBe('https://t.me/ada/12');
    expect(payout.taskTitle).toBe(task.title);
    expect(notifications).toEqual(['SME-00001']);
  });

  it('rejects submissions from members who are not approved', async () => {
    const store = await member('pending');
    const result = await submitMemberWork(
      signedInitData(),
      TEST_TOKEN,
      { taskId: PLACEHOLDER_TASKS[0].id, proof: 'https://example.com' },
      store,
      new Date(NOW * 1000),
      undefined,
      PLACEHOLDER_TASKS,
    );
    expect(result.http).toBe(403);
    expect(result.body).toMatchObject({ ok: false, reason: 'NOT_APPROVED', message: MSG_NOT_APPROVED });
  });

  it('rejects empty proof and unknown tasks', async () => {
    const store = await member('approved');
    const empty = await submitMemberWork(
      signedInitData(),
      TEST_TOKEN,
      { taskId: PLACEHOLDER_TASKS[0].id, proof: '   ' },
      store,
      new Date(NOW * 1000),
      undefined,
      PLACEHOLDER_TASKS,
    );
    expect(empty.http).toBe(400);
    expect(empty.body).toMatchObject({ ok: false, reason: 'INVALID_PROOF', message: MSG_INVALID_PROOF });
    const unknown = await submitMemberWork(
      signedInitData(),
      TEST_TOKEN,
      { taskId: 'missing', proof: 'done' },
      store,
      new Date(NOW * 1000),
      undefined,
      PLACEHOLDER_TASKS,
    );
    expect(unknown.http).toBe(400);
    expect(unknown.body).toMatchObject({ ok: false, reason: 'INVALID_TASK' });
  });

  it('formats an admin payout message with the proof, ref and wallet', async () => {
    const store = await member('approved');
    const created = await submitMemberWork(
      signedInitData(),
      TEST_TOKEN,
      { taskId: PLACEHOLDER_TASKS[0].id, proof: 'https://t.me/ada/12' },
      store,
      new Date(NOW * 1000),
      undefined,
      PLACEHOLDER_TASKS,
    );
    const payout = (created.body as { payout: Parameters<typeof formatAdminPayoutMessage>[0] }).payout;
    const memberRecord = await store.get(USER_ID);
    const text = formatAdminPayoutMessage(payout, memberRecord!);
    expect(text).toContain('SME-00001');
    expect(text).toContain('https://t.me/ada/12');
    expect(text).toContain(PLACEHOLDER_TASKS[0].title);
    expect(text).toContain('UQCD39');
    expect(text).toMatch(/\d{1,2} \w{3} \d{4} at/);
    expect(text).not.toContain('WAT');
    expect(text.toLowerCase()).not.toContain('token');
  });
});
