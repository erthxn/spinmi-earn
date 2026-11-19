import { describe, expect, it } from 'vitest';
import { ADMIN_CHAT_ID } from '../api/_lib/adminAuth.js';
import { handleUpdate, memoryPendingStore, welcomeKeyboard, welcomeText } from '../api/_lib/botWebhook.js';
import { isTelegramMessageLink } from '../api/_lib/spinTask.js';
import { memoryStore } from '../api/_lib/store.js';
import type { Registration } from '../api/_lib/registration.js';

function reg(id: number): Registration {
  return { telegramId: id, fullName: 'Ada', username: 'ada', tgUsername: 'ada', isPremium: true, status: 'pending',
    acceptedAt: '2026-11-18T10:00:00.000Z', acknowledgedAt: '2026-11-18T10:00:00.000Z', tonInput: '', tonAddress: '' } as Registration;
}

function setup() {
  const calls: { method: string; body: any }[] = [];
  const tg = async (method: string, body: Record<string, unknown>) => { calls.push({ method, body }); return { ok: true, result: {} }; };
  const store = memoryStore([reg(42)]);
  const ctx = { tg, store, pending: memoryPendingStore(), token: 'x' };
  return { calls, store, ctx };
}
const tap = (data: string) => ({ callback_query: { id: 'q1', data, from: { id: ADMIN_CHAT_ID }, message: { message_id: 9, chat: { id: ADMIN_CHAT_ID, type: 'private' }, text: 'New sign-up' } } });
const say = (text: string) => ({ message: { text, chat: { id: ADMIN_CHAT_ID, type: 'private' }, from: { id: ADMIN_CHAT_ID } } });

describe('telegram webhook', () => {
  it('answers the callback first, then prompts for a reject reason; Skip rejects and notifies the user', async () => {
    const { calls, store, ctx } = setup();
    await handleUpdate(ctx, tap('earn:no:42'));
    expect(calls[0].method).toBe('answerCallbackQuery');
    expect(calls[1].body.text).toContain('Rejecting');
    expect(JSON.stringify(calls[1].body.reply_markup)).toContain('adm:skip');
    calls.length = 0;
    await handleUpdate(ctx, tap('adm:skip'));
    expect(calls[0].method).toBe('answerCallbackQuery');
    expect((await store.get(42))?.status).toBe('rejected');
    expect(calls.some((c) => c.body.chat_id === 42 && /not approved/.test(c.body.text))).toBe(true);
  });

  it('reject with a typed reason forwards it', async () => {
    const { calls, store, ctx } = setup();
    await handleUpdate(ctx, tap('earn:no:42'));
    await handleUpdate(ctx, say('Account too new'));
    expect((await store.get(42))?.decisionReason).toBe('Account too new');
    expect(calls.some((c) => c.body.chat_id === 42 && /Reason: Account too new/.test(c.body.text))).toBe(true);
  });

  it('approve asks for coins, then approves with the exact DM', async () => {
    const { calls, store, ctx } = setup();
    await handleUpdate(ctx, tap('earn:ok:42'));
    expect(calls[0].method).toBe('answerCallbackQuery');
    expect(calls[1].body.text).toContain('download coins');
    await handleUpdate(ctx, say('abc'));
    expect((await store.get(42))?.status).toBe('pending');
    await handleUpdate(ctx, say('150'));
    const r = await store.get(42);
    expect(r?.status).toBe('approved');
    expect(r?.downloadCoins).toBe(150);
    const dm = calls.find((c) => c.body.chat_id === 42);
    expect(dm?.body.text).toBe('You are approved.\n\n150 download coins added to your <b>SpinMi bots balance</b>.\n\nStart earning.');
  });

  it('/start sends the banner with the short caption and only the four kept buttons', async () => {
    const { calls, ctx } = setup();
    await handleUpdate(ctx, { message: { text: '/start', chat: { id: 5, type: 'private' }, from: { id: 5, is_premium: true } } });
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('sendPhoto');
    expect(calls[0].body.photo).toBe('https://spinmi-earn.vercel.app/welcome.jpg');
    expect(calls[0].body.caption).toContain("You're eligible to start earning.");
    expect(calls[0].body.caption).not.toContain('How you earn');
    const labels = calls[0].body.reply_markup.inline_keyboard.flat().map((b: { text: string }) => b.text);
    expect(labels).toEqual(['Open SpinMi Earn', 'Join SpinMi Community', 'SpinMi News']);
    expect(JSON.stringify(calls[0].body.reply_markup)).toContain('https://spinmi-earn.vercel.app');
    expect(welcomeText(false)).toContain('Please upgrade this account to Telegram Premium');
    expect(welcomeKeyboard(false).inline_keyboard.flat().map((b) => b.text)).toEqual(['Open SpinMi Earn', 'Get Telegram Premium', 'Join SpinMi Community', 'SpinMi News']);
  });

  it('detects buybot message links', () => {
    expect(isTelegramMessageLink('https://t.me/pepecoin/1234')).toBe(true);
    expect(isTelegramMessageLink('t.me/c/123456/789')).toBe(true);
    expect(isTelegramMessageLink('https://t.me/pepecoin')).toBe(false);
    expect(isTelegramMessageLink('https://example.com/a/1')).toBe(false);
  });
});

describe('submit endpoint wiring', () => {
  it('passes buybotLink from the request body to submitMemberWork', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('api/payouts.ts', 'utf8')).toMatch(/buybotLink:\s*typeof body\.buybotLink/);
  });
});

describe('private-group buybot links', () => {
  it('accepts t.me/c links with or without scheme, topic or telegram.me', async () => {
    const { normalizeGroupLink } = await import('../api/_lib/spinTask.js');
    for (const link of [
      'https://t.me/c/4227694911/55053',
      't.me/c/4227694911/55053',
      'telegram.me/c/4227694911/55053',
      'https://t.me/c/4227694911/12/55053',
      'http://www.t.me/c/4227694911/55053?single',
      'https://t.me/pepecoin/1234',
    ]) {
      expect(isTelegramMessageLink(link), link).toBe(true);
    }
    expect(normalizeGroupLink('telegram.me/c/4227694911/55053')).toBe('t.me/c/4227694911');
    expect(isTelegramMessageLink('https://t.me/c/4227694911')).toBe(false);
    expect(isTelegramMessageLink('t.me/c/4227694911/abc')).toBe(false);
  });

  it('treats the same private chat + message as a duplicate', async () => {
    const { submitMemberWork } = await import('../api/_lib/submitWork.js');
    const { computeInitDataHash } = await import('../api/_lib/initData.js');
    const TOKEN = '123:abc';
    const now = new Date();
    const initData = (id: number) => {
      const p = new URLSearchParams({ auth_date: String(Math.floor(now.getTime() / 1000)), user: JSON.stringify({ id, first_name: 'A', username: `u${id}`, is_premium: true }) });
      const dcs = [...p.entries()].sort(([x], [y]) => x.localeCompare(y)).map(([k, v]) => `${k}=${v}`).join('\n');
      p.set('hash', computeInitDataHash(TOKEN, dcs));
      return p.toString();
    };
    const store = memoryStore([{ ...reg(1), status: 'approved' }, { ...reg(2), username: 'bob', tgUsername: 'bob', status: 'approved' }]);
    const base = { taskId: 'spin-emoji-buybot' };
    const a = await submitMemberWork(initData(1), TOKEN, { ...base, buybotLink: 'https://t.me/c/4227694911/55053', creationLink: 'https://t.me/addemoji/one', communityLink: 't.me/+AbCdEfGhIjK1' }, store, now);
    expect(a.http).toBe(201);
    const b = await submitMemberWork(initData(2), TOKEN, { ...base, buybotLink: 'telegram.me/c/4227694911/55053', creationLink: 'https://t.me/addemoji/two', communityLink: 't.me/+AbCdEfGhIjK1' }, store, now);
    expect(b.body.reason).toBe('DUPLICATE_GROUP_LINK');
  });
});

describe('silent unrecognised messages', () => {
  it('sends nothing for random text or unknown commands', async () => {
    const { calls, ctx } = setup();
    for (const text of ['hello', 'ok thanks', '/unknown']) {
      await handleUpdate(ctx, { message: { text, chat: { id: 123, type: 'private' }, from: { id: 123 } } });
    }
    expect(calls).toEqual([]);
  });
});

describe('two admins', () => {
  const SECOND = 8201544912;
  const tapAs = (who: number, data: string) => ({ callback_query: { id: `q-${who}`, data, from: { id: who }, message: { message_id: who % 1000, chat: { id: who, type: 'private' }, text: 'New sign-up' } } });
  const sayAs = (who: number, text: string) => ({ message: { text, chat: { id: who, type: 'private' }, from: { id: who } } });

  it('lists both admin IDs', async () => {
    const { adminIds, isAdmin } = await import('../api/_lib/adminAuth.js');
    expect(adminIds()).toEqual([7608551523, SECOND]);
    expect(isAdmin(SECOND)).toBe(true);
    expect(isAdmin(123)).toBe(false);
  });

  it('the second admin can approve; the first admin then gets "already handled" and nothing is applied twice', async () => {
    const { calls, store, ctx } = setup();
    await handleUpdate(ctx, tapAs(SECOND, 'earn:ok:42'));
    await handleUpdate(ctx, sayAs(SECOND, '40'));
    expect((await store.get(42))?.downloadCoins).toBe(40);
    calls.length = 0;
    await handleUpdate(ctx, tapAs(ADMIN_CHAT_ID, 'earn:no:42'));
    expect(calls[0].method).toBe('answerCallbackQuery');
    expect(calls[0].body.text).toMatch(/Already handled/);
    expect(calls.some((c) => c.body.chat_id === 42)).toBe(false);
    expect((await store.get(42))?.status).toBe('approved');
  });

  it('both admins mid-prompt: only the first answer counts, the second is told it is handled', async () => {
    const { calls, store, ctx } = setup();
    await handleUpdate(ctx, tapAs(ADMIN_CHAT_ID, 'earn:ok:42'));
    await handleUpdate(ctx, tapAs(SECOND, 'earn:ok:42'));
    await handleUpdate(ctx, sayAs(ADMIN_CHAT_ID, '10'));
    calls.length = 0;
    await handleUpdate(ctx, sayAs(SECOND, '99'));
    expect((await store.get(42))?.downloadCoins).toBe(10);
    expect(calls.some((c) => /Already handled/.test(String(c.body.text)))).toBe(true);
    expect(calls.some((c) => c.body.chat_id === 42)).toBe(false);
  });

  it('refuses a non-admin on buttons, commands and the decide API', async () => {
    const { calls, store, ctx } = setup();
    await handleUpdate(ctx, tapAs(555, 'earn:ok:42'));
    expect(calls[0].body.text).toMatch(/not allowed/);
    expect(calls).toHaveLength(1);
    calls.length = 0;
    await handleUpdate(ctx, sayAs(555, '/members'));
    await handleUpdate(ctx, sayAs(555, '/payout 42 5'));
    expect(calls).toEqual([]);
    const { decideRegistration } = await import('../api/_lib/decide.js');
    const r = await decideRegistration({ telegramId: 42, decision: 'approve', adminId: 555, downloadCoins: 5 }, store);
    expect(r.http).toBe(403);
    expect((await store.get(42))?.status).toBe('pending');
  });
});
