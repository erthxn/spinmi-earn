import { createHash } from 'node:crypto';
import { get, put } from '@vercel/blob';
import { isAdmin as isAdminId } from './adminAuth.js';
import { payoutsCsv, registrationsCsv } from './csv.js';
import { cleanReason, decideRegistration, MAX_DOWNLOAD_COINS } from './decide.js';
import type { DataStore, Payout } from './models.js';
import { createPayout, decidePayout, findPayout } from './payouts.js';
import { formatAdminPayoutMessage } from './notify.js';

/** Telegram webhook bot. Runs on Vercel so buttons answer instantly (the old long-polling bot
 *  lived on a machine that pauses while idle, so taps arrived minutes late). */

export const APP_URL = 'https://spinmi-earn.vercel.app';
export const BALANCE_LABEL = 'SpinMi bots balance';

export type Tg = (method: string, body: Record<string, unknown>) => Promise<{ ok: boolean; result?: any; description?: string }>;

export type Pending = {
  kind: 'approve' | 'reject' | 'pay_decline';
  id: number;
  chatId?: number | null;
  messageId?: number | null;
  original?: string;
  promptId?: number | null;
};

/** One open prompt per admin, so two admins never overwrite each other's answer. */
export type PendingStore = {
  get(adminId: number): Promise<Pending | null>;
  set(adminId: number, value: Pending | null): Promise<void>;
};

export function webhookSecret(token: string): string {
  return createHash('sha256').update(`spinmi-earn-webhook:${token}`).digest('hex').slice(0, 48);
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const WELCOME_BODY = [
  'Welcome to SpinMi Earn.',
  '',
  'SpinMi is a studio for creating, animating, and rendering animated Telegram emojis and meme coin emojis. Learn more at <a href="https://spinmi.xyz">spinmi.xyz</a>.',
  '',
  "Sign up in the Mini App. Rewards go live instantly once you're approved. Pay is instant but manual: each payout is approved first, then paid.",
  '',
  'Tap Open SpinMi Earn to begin.',
].join('\n');

export function welcomeText(premium: boolean): string {
  return premium
    ? `${WELCOME_BODY}\n\nYou're eligible to start earning.`
    : `${WELCOME_BODY}\n\n${NOT_PREMIUM}\n\nStay tuned for more opportunities.`;
}

export function welcomeKeyboard(premium: boolean) {
  return {
    inline_keyboard: [
      [{ text: 'Open SpinMi Earn', web_app: { url: APP_URL } }],
      ...(premium ? [] : [[{ text: 'Get Telegram Premium', url: 'https://t.me/getpremium' }]]),
      [{ text: 'Join SpinMi Community', url: 'https://t.me/spinmicommunity' }, { text: 'SpinMi News', url: 'https://t.me/spinminews' }],
    ],
  };
}

/** Banner: static URL first, then Telegram's cached file_id while this instance is warm. */
export const WELCOME_PHOTO_URL = `${APP_URL}/welcome.jpg`;
let welcomePhotoFileId: string | null = null;

export const NOT_PREMIUM =
  'Telegram Premium is required to join SpinMi Earn. Please upgrade this account to Telegram Premium, then send /start again.';
export const REJECTED_DM = 'Your SpinMi Earn sign-up was not approved.';

export function approvedDm(coins: number): string {
  return `You are approved.\n\n${Math.floor(coins)} download coins added to your <b>${BALANCE_LABEL}</b>.\n\nStart earning.`;
}

export function withReason(text: string, reason: string | null | undefined): string {
  const r = (reason || '').trim();
  return r ? `${text}\n\nReason: ${escapeHtml(r)}` : text;
}

export function parseCoins(text: string): number | null {
  const raw = text.trim().replace(/,/g, '');
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return n <= MAX_DOWNLOAD_COINS ? n : null;
}

const appKeyboard = (label = 'Open SpinMi Earn') => ({ inline_keyboard: [[{ text: label, web_app: { url: APP_URL } }]] });
const promptKeyboard = (allowSkip: boolean) => ({
  inline_keyboard: [[...(allowSkip ? [{ text: 'Skip', callback_data: 'adm:skip' }] : []), { text: 'Cancel', callback_data: 'adm:cancel' }]],
});
const payoutKeyboard = (id: number) => ({
  inline_keyboard: [[{ text: 'Approve', callback_data: `pay:ok:${id}` }, { text: 'Decline', callback_data: `pay:no:${id}` }]],
});

export function blobPendingStore(): PendingStore {
  const pathFor = (adminId: number) => `admin_state/pending-${adminId}.json`;
  return {
    async get(adminId) {
      const r = await get(pathFor(adminId), { access: 'private', useCache: false }).catch(() => null);
      if (!r || r.statusCode !== 200) return null;
      const v = JSON.parse(await new Response(r.stream).text());
      return v && v.kind ? (v as Pending) : null;
    },
    async set(adminId, value) {
      await put(pathFor(adminId), JSON.stringify(value ?? {}), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
    },
  };
}

export function memoryPendingStore(): PendingStore {
  const v = new Map<number, Pending | null>();
  return { async get(id) { return v.get(id) ?? null; }, async set(id, x) { v.set(id, x); } };
}

type Ctx = { tg: Tg; store: DataStore; pending: PendingStore; token: string };

async function say(ctx: Ctx, chatId: number, text: string, extra: Record<string, unknown> = {}) {
  return ctx.tg('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
}

async function editOriginal(ctx: Ctx, p: Pending, suffix: string) {
  if (!p.chatId || !p.messageId) return;
  const text = p.original ? `${p.original}\n\n${suffix}` : suffix;
  await ctx.tg('editMessageText', { chat_id: p.chatId, message_id: p.messageId, text, parse_mode: 'HTML', reply_markup: { inline_keyboard: [] } });
}

function messageHtml(message: any): string {
  // Rebuild minimal HTML from the admin card text (Telegram returns plain text + entities).
  return escapeHtml(String(message?.text || ''));
}

export async function finishRegistration(ctx: Ctx, p: Pending, adminId: number, chatId: number, coins: number | null, reason: string | null) {
  const decision = p.kind === 'approve' ? 'approve' : 'reject';
  const result = await decideRegistration({ adminId, telegramId: p.id, decision, downloadCoins: coins ?? 0, reason } as any, ctx.store);
  const body = result.body as any;
  if (!body.ok && body.reason === 'ALREADY_DECIDED') {
    const status = body.registration?.status || 'decided';
    const note = `<b>Already handled</b> — this sign-up was already ${escapeHtml(status)} by an admin. Nothing changed.`;
    await Promise.all([editOriginal(ctx, p, note), say(ctx, chatId, note)]);
    return;
  }
  if (!body.ok) {
    await say(ctx, chatId, escapeHtml(body.message || 'Could not save that decision.'));
    return;
  }
  const reg = body.registration || {};
  if (body.alreadyDecided) {
    const note = `<b>Already handled</b> — this sign-up was already ${escapeHtml(reg.status)} by an admin. Nothing changed.`;
    await Promise.all([editOriginal(ctx, p, note), say(ctx, chatId, note)]);
    return;
  }
  if (reg.status === 'approved') {
    const added = Number(body.downloadCoinsAdded ?? coins ?? 0);
    const summary = body.alreadyDecided
      ? `<b>Already approved.</b> Tag <code>${escapeHtml(reg.tag || '—')}</code> · balance ${reg.downloadCoins}.`
      : `<b>Approved.</b> Tag <code>${escapeHtml(reg.tag || '—')}</code> · ${added} download coins added (balance ${reg.downloadCoins}).`;
    const tasks: Promise<unknown>[] = [editOriginal(ctx, p, summary), say(ctx, chatId, summary)];
    if (!body.alreadyDecided) {
      tasks.push(say(ctx, p.id, approvedDm(added), { reply_markup: appKeyboard(`View ${BALANCE_LABEL}`) }).then(async (r) => {
        if (!r.ok) await say(ctx, chatId, 'Saved, but I could not message the user.');
      }));
    }
    await Promise.all(tasks);
  } else {
    const summary = '<b>Rejected.</b>' + (reason ? ` Reason sent: ${escapeHtml(reason)}` : ' No reason given.');
    const tasks: Promise<unknown>[] = [editOriginal(ctx, p, summary), say(ctx, chatId, summary)];
    if (!body.alreadyDecided) {
      tasks.push(say(ctx, p.id, withReason(REJECTED_DM, reason)).then(async (r) => {
        if (!r.ok) await say(ctx, chatId, 'Saved, but I could not message the user.');
      }));
    }
    await Promise.all(tasks);
  }
}

async function notifyMemberPayout(ctx: Ctx, payout: Payout, reason?: string | null) {
  const amount = `${payout.amount} ${payout.currency || 'USD'}`;
  let text: string;
  if (payout.status === 'paid') text = `Payout ${escapeHtml(payout.ref)} for ${amount} has been paid.`;
  else if (payout.status === 'declined') text = withReason(`Payout ${escapeHtml(payout.ref)} for ${amount} was declined.`, reason ?? payout.decisionReason);
  else return;
  await say(ctx, payout.telegramId, text);
}

async function finishPayout(ctx: Ctx, p: Pending, adminId: number, chatId: number, decision: 'paid' | 'decline', reason: string | null) {
  const result = await decidePayout(ctx.store, { adminId, payoutId: p.id, decision, reason });
  const body = result.body as any;
  if ((!body.ok && body.reason === 'ALREADY_DECIDED') || body.alreadyDecided) {
    const note = `<b>Already handled</b> — payout ${escapeHtml(body.payout?.ref || '')} was already ${escapeHtml(body.payout?.status || 'decided')} by an admin. Nothing changed.`;
    await Promise.all([editOriginal(ctx, p, note), say(ctx, chatId, note)]);
    return;
  }
  if (!body.ok) {
    await say(ctx, chatId, escapeHtml(body.message || 'Could not save that decision.'));
    return;
  }
  const payout = body.payout as Payout;
  const verb = payout.status === 'paid' ? 'Paid' : 'Declined';
  const summary = `<b>${verb} — ${escapeHtml(payout.ref)}</b>` + (reason ? `\nReason sent: ${escapeHtml(reason)}` : '');
  const tasks: Promise<unknown>[] = [editOriginal(ctx, p, summary), say(ctx, chatId, summary)];
  if (!body.alreadyDecided) tasks.push(notifyMemberPayout(ctx, payout, reason));
  await Promise.all(tasks);
}

function statsText(s: any): string {
  const m = s.members || {};
  const p = s.payouts || {};
  const c = p.currency || 'USD';
  return [
    '<b>SpinMi Earn stats</b>', '', '<b>Members</b>',
    `Pending: ${m.pending ?? 0}`, `Approved: ${m.approved ?? 0}`, `Rejected: ${m.rejected ?? 0}`, `Total: ${m.total ?? 0}`, '',
    '<b>Payouts</b>',
    `Paid: ${p.paid?.amount ?? '0.00'} ${c} (${p.paid?.count ?? 0})`,
    `Pending: ${p.pending?.amount ?? '0.00'} ${c} (${p.pending?.count ?? 0})`,
    `Declined: ${p.declined?.count ?? 0} totalling ${p.declined?.amount ?? '0.00'} ${c}`,
  ].join('\n');
}

async function sendCsv(ctx: Ctx, chatId: number, filename: string, csv: string) {
  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('document', new Blob([csv], { type: 'text/csv' }), filename);
  await fetch(`https://api.telegram.org/bot${ctx.token}/sendDocument`, { method: 'POST', body: form }).catch(() => null);
}

async function onCallback(ctx: Ctx, q: any) {
  const data: string = q.data || '';
  const from = q.from || {};
  const msg = q.message;
  const isAdmin = isAdminId(from.id);
  const adminOnly = /^(earn|pay|adm):/.test(data);
  // Answer first, always, so the button never spins.
  if (adminOnly && !isAdmin) {
    await ctx.tg('answerCallbackQuery', { callback_query_id: q.id, text: 'You are not allowed to do this.', show_alert: true });
    return;
  }
  const chatId: number = msg?.chat?.id ?? from.id;
  const clearCard = () => msg ? ctx.tg('editMessageReplyMarkup', { chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: { inline_keyboard: [] } }) : null;

  // A card another admin already handled: say so on the tap itself and drop its buttons.
  const decided = /^earn:(ok|no):(\d+)$/.exec(data)
    ? (await ctx.store.get(Number(data.split(':')[2])))?.status
    : /^pay:(ok|no):(\d+)$/.exec(data)
      ? (await ctx.store.getPayoutById(Number(data.split(':')[2])))?.status
      : null;
  if (decided && decided !== 'pending') {
    await Promise.all([
      ctx.tg('answerCallbackQuery', { callback_query_id: q.id, text: `Already handled: this was already ${decided} by an admin.`, show_alert: true }),
      clearCard(),
    ]);
    return;
  }
  const answer = ctx.tg('answerCallbackQuery', { callback_query_id: q.id });

  let m = /^earn:(ok|no):(\d+)$/.exec(data);
  if (m) {
    const approve = m[1] === 'ok';
    const id = Number(m[2]);
    const prompt = approve
      ? `How many <b>download coins</b> should I add to the ${BALANCE_LABEL} of <code>${id}</code>?\n\nReply with a whole number (0 for none).`
      : `Rejecting <code>${id}</code>.\n\nSend a short reason to forward to the user, or tap Skip.`;
    const pending: Pending = { kind: approve ? 'approve' : 'reject', id, chatId: msg?.chat?.id, messageId: msg?.message_id, original: messageHtml(msg) };
    await Promise.all([
      answer,
      say(ctx, chatId, prompt, { reply_markup: promptKeyboard(!approve) }),
      ctx.pending.set(from.id, pending),
    ]);
    return;
  }
  m = /^pay:(ok|no):(\d+)$/.exec(data);
  if (m) {
    const id = Number(m[2]);
    const p: Pending = { kind: 'pay_decline', id, chatId: msg?.chat?.id, messageId: msg?.message_id, original: messageHtml(msg) };
    if (m[1] === 'no') {
      await Promise.all([
        answer,
        say(ctx, chatId, 'Declining this submission.\n\nSend a short reason to forward to the user, or tap Skip.', { reply_markup: promptKeyboard(true) }),
        ctx.pending.set(from.id, p),
      ]);
      return;
    }
    await answer;
    await finishPayout(ctx, p, from.id, chatId, 'paid', null);
    return;
  }
  m = /^adm:(skip|cancel)$/.exec(data);
  if (m) {
    const [, pending] = await Promise.all([answer, ctx.pending.get(from.id)]);
    const clearButtons = clearCard();
    if (!pending) {
      await Promise.all([clearButtons, say(ctx, chatId, 'Nothing is waiting for an answer. Tap the buttons on the request again.')]);
      return;
    }
    if (m[1] === 'cancel') {
      await Promise.all([clearButtons, ctx.pending.set(from.id, null), say(ctx, chatId, 'Cancelled. Nothing was saved. Tap the buttons on the request again when ready.')]);
      return;
    }
    if (pending.kind === 'approve') {
      await say(ctx, chatId, 'Please reply with the number of download coins.');
      return;
    }
    await Promise.all([clearButtons, ctx.pending.set(from.id, null)]);
    if (pending.kind === 'reject') await finishRegistration(ctx, pending, from.id, chatId, null, null);
    else await finishPayout(ctx, pending, from.id, chatId, 'decline', null);
    return;
  }
  // Legacy in-chat sign-up buttons: sign-up now happens in the Mini App.
  await answer;
  await say(ctx, chatId, 'Sign-up now happens in the SpinMi Earn app. Tap below to open it.', { reply_markup: appKeyboard() });
}

async function onAdminText(ctx: Ctx, chatId: number, adminId: number, text: string): Promise<boolean> {
  const pending = await ctx.pending.get(adminId);
  if (!pending) return false;
  if (pending.kind === 'approve') {
    const coins = parseCoins(text);
    if (coins === null) {
      await say(ctx, chatId, `Please reply with a whole number of download coins from 0 to ${MAX_DOWNLOAD_COINS}, or tap Cancel.`, { reply_markup: promptKeyboard(false) });
      return true;
    }
    await ctx.pending.set(adminId, null);
    await finishRegistration(ctx, pending, adminId, chatId, coins, null);
    return true;
  }
  await ctx.pending.set(adminId, null);
  const reason = cleanReason(text);
  if (pending.kind === 'reject') await finishRegistration(ctx, pending, adminId, chatId, null, reason);
  else await finishPayout(ctx, pending, adminId, chatId, 'decline', reason);
  return true;
}

async function onPayoutCommand(ctx: Ctx, chatId: number, adminId: number, args: string[]) {
  if (!args.length) {
    await say(ctx, chatId, 'Usage:\n<code>/payout &lt;telegram_id&gt; &lt;amount&gt; [note]</code>\n<code>/payout SME-00002</code>\n<code>/payout SME-00002 paid</code>\n<code>/payout SME-00002 decline</code>');
    return;
  }
  if (/^SME-0*[1-9]\d*$/i.test(args[0])) {
    const payout = await findPayout(ctx.store, { ref: args[0] });
    if (!payout) { await say(ctx, chatId, 'Payout not found.'); return; }
    if (args.length === 1) {
      const member = await ctx.store.get(payout.telegramId);
      await say(ctx, chatId, member ? formatAdminPayoutMessage(payout, member) : `Payout <code>${escapeHtml(payout.ref)}</code> · ${payout.status}`,
        payout.status === 'pending' ? { reply_markup: payoutKeyboard(payout.id) } : {});
      return;
    }
    const decision = args[1].toLowerCase().startsWith('dec') ? 'decline' : 'paid';
    await finishPayout(ctx, { kind: 'pay_decline', id: payout.id }, adminId, chatId, decision, args.slice(2).join(' ') || null);
    return;
  }
  if (args.length < 2 || !/^\d+$/.test(args[0])) {
    await say(ctx, chatId, 'Use /payout &lt;telegram_id&gt; &lt;amount&gt; [note], or /payout SME-00002.');
    return;
  }
  const result = await createPayout(ctx.store, { adminId, telegramId: Number(args[0]), amount: args[1], note: args.slice(2).join(' ') || null });
  const body = result.body as any;
  if (!body.ok) { await say(ctx, chatId, escapeHtml(body.message || 'Could not create that payout.')); return; }
  const payout = body.payout as Payout;
  await Promise.all([
    say(ctx, chatId, formatAdminPayoutMessage(payout, body.registration), { reply_markup: payoutKeyboard(payout.id) }),
    say(ctx, payout.telegramId, `A payout request ${escapeHtml(payout.ref)} for ${payout.amount} ${payout.currency || 'USD'} is pending approval.`),
  ]);
}

async function onMessage(ctx: Ctx, message: any) {
  const chat = message.chat || {};
  const from = message.from || {};
  const text: string = (message.text || '').trim();
  if (chat.type !== 'private') {
    if (text.startsWith('/')) await say(ctx, chat.id, 'Please message me directly (open @spinmiebot) to use SpinMi Earn.');
    return;
  }
  const isAdmin = isAdminId(from.id);
  if (isAdmin && text && !text.startsWith('/')) {
    if (await onAdminText(ctx, chat.id, from.id, text)) return;
  }
  const [cmdRaw, ...args] = text.split(/\s+/);
  const cmd = (cmdRaw || '').toLowerCase().replace(/@\w+$/, '');
  if (cmd === '/start') {
    // Instant: no store or upload work before replying.
    const premium = Boolean(from.is_premium);
    const caption = welcomeText(premium);
    const reply_markup = welcomeKeyboard(premium);
    const r = await ctx.tg('sendPhoto', { chat_id: chat.id, photo: welcomePhotoFileId || WELCOME_PHOTO_URL, caption, parse_mode: 'HTML', reply_markup });
    const sizes = r.ok ? r.result?.photo : null;
    if (Array.isArray(sizes) && sizes.length) welcomePhotoFileId = sizes[sizes.length - 1].file_id;
    else if (!r.ok) await say(ctx, chat.id, caption, { reply_markup });
    return;
  }
  if (cmd === '/status') {
    const reg = await ctx.store.get(from.id);
    if (!reg) { await say(ctx, chat.id, 'You are not registered yet. Send /start and open the Mini App to sign up.', { reply_markup: appKeyboard() }); return; }
    await say(ctx, chat.id, [
      '<b>Your SpinMi Earn registration</b>', '',
      `Name: ${escapeHtml(reg.fullName)}`,
      `Username: @${escapeHtml(reg.username || reg.tgUsername || '')}`,
      `Telegram ID: <code>${reg.telegramId}</code>`,
      `Status: ${escapeHtml(reg.status)}`,
      ...(reg.tag ? [`Tag: <code>${escapeHtml(reg.tag)}</code>`] : []),
      `${BALANCE_LABEL}: ${reg.downloadCoins ?? 0} download coins`,
    ].join('\n'), { reply_markup: appKeyboard() });
    return;
  }
  if (cmd === '/terms') {
    await say(ctx, chat.id, 'The Terms & Conditions are in the SpinMi Earn app (step 1 of sign-up and the Help tab).', { reply_markup: appKeyboard() });
    return;
  }
  if (cmd === '/cancel') {
    if (isAdmin && (await ctx.pending.get(from.id))) {
      await ctx.pending.set(from.id, null);
      await say(ctx, chat.id, 'Cancelled the pending admin prompt. Nothing was saved.');
      return;
    }
    await say(ctx, chat.id, "There's nothing in progress to cancel. Send /start to sign up.");
    return;
  }
  if (isAdmin && (cmd === '/members' || cmd === '/stats')) {
    const [stats, members, payouts] = await Promise.all([ctx.store.stats(), ctx.store.listRegistrations(), ctx.store.listPayouts()]);
    await say(ctx, chat.id, statsText(stats));
    await Promise.all([
      sendCsv(ctx, chat.id, 'spinmi-earn-registrations.csv', registrationsCsv(members)),
      sendCsv(ctx, chat.id, 'spinmi-earn-payouts.csv', payoutsCsv(payouts, members)),
    ]);
    return;
  }
  if (isAdmin && cmd === '/payout') {
    await onPayoutCommand(ctx, chat.id, from.id, args);
    return;
  }
  // Unrecognised text or commands: stay silent.
}

export async function handleUpdate(ctx: Ctx, update: any): Promise<void> {
  if (update?.callback_query) return onCallback(ctx, update.callback_query);
  if (update?.message) return onMessage(ctx, update.message);
}

