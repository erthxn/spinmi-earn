import { ADMIN_CHAT_ID } from './adminAuth.js';
import type { Payout } from './models.js';
import type { Registration } from './registration.js';
import { formatUtc } from './time.js';
import { displayTonAddress } from './tonAddress.js';

export type NotifyResult = { notified: boolean; error?: string };

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function formatTonLines(record: { tonInput?: string | null; tonAddress?: string | null }): string[] {
  const address = (record.tonAddress || '').trim();
  const typed = (record.tonInput || '').trim();
  if (!address && !typed) return ['Gram wallet: —'];
  const friendly = displayTonAddress(address) || address || '—';
  const lines = [`Gram wallet: <code>${escapeHtml(friendly)}</code>`];
  if (typed && typed !== address && typed !== friendly) {
    lines.push(`Entered as: ${escapeHtml(typed)}`);
  }
  return lines;
}

export function formatAdminSignupMessage(record: Registration): string {
  const time = formatUtc(record.acceptedAt);
  const username = record.tgUsername
    ? `@${record.tgUsername}`
    : record.username
      ? `@${record.username}`
      : '—';
  return [
    '<b>New SpinMi Earn sign-up</b>',
    '',
    `Name: ${escapeHtml(record.fullName)}`,
    `Username: ${escapeHtml(username)}`,
    `Telegram ID: <code>${record.telegramId}</code>`,
    `Premium: ${record.isPremium ? 'Yes' : 'No'}`,
    `Download coins: admin enters amount after tapping Approve.`,
    ...formatTonLines(record),
    `Time: ${escapeHtml(time)}`,
  ].join('\n');
}

export async function notifyAdminOfRegistration(
  botToken: string,
  record: Registration,
): Promise<NotifyResult> {
  const token = botToken.trim();
  if (!token) return { notified: false, error: 'missing token' };

  const endpoint = `https://api.telegram.org/bot${token}/sendMessage`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: ADMIN_CHAT_ID,
        text: formatAdminSignupMessage(record),
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              { text: 'Approve', callback_data: `earn:ok:${record.telegramId}` },
              { text: 'Reject', callback_data: `earn:no:${record.telegramId}` },
            ],
          ],
        },
      }),
    });
    const data = (await response.json()) as { ok?: boolean; description?: string; error_code?: number };
    if (!data.ok) {
      const description = data.description || 'Telegram sendMessage failed';
      console.error('admin notify failed:', data.error_code || '', description);
      return { notified: false, error: description };
    }
    return { notified: true };
  } catch {
    console.error('admin notify network error');
    return { notified: false, error: 'network error' };
  }
}

export function formatAdminPayoutMessage(payout: Payout, member: Registration): string {
  const username = member.tgUsername
    ? `@${member.tgUsername}`
    : member.username
      ? `@${member.username}`
      : '—';
  const lines = [
    '<b>New SpinMi Earn payout request</b>',
    '',
    `Ref: <code>${escapeHtml(payout.ref)}</code>`,
    `Name: ${escapeHtml(member.fullName)}`,
    `Username: ${escapeHtml(username)}`,
    `Telegram ID: <code>${member.telegramId}</code>`,
  ];
  if (payout.taskTitle) lines.push(`Task: ${escapeHtml(payout.taskTitle)}`);
  lines.push(`Amount: ${escapeHtml(payout.amount)} ${escapeHtml(payout.currency || 'USD')}`);
  if (member.tag) lines.push(`Member tag: <code>${escapeHtml(member.tag)}</code>`);
  if (payout.details) {
    const d = payout.details;
    lines.push(`Coin: ${escapeHtml(String(d.coinName ?? '—'))}`);
    lines.push(`Buybot message (proof): ${escapeHtml(String(d.buybotLink ?? d.groupLink ?? '—'))}`);
    if (d.buybotLink) lines.push(`Group: ${escapeHtml(String(d.groupLink ?? '—'))}`);
    lines.push(`DexScreener / contract: ${escapeHtml(String(d.dexInput ?? '—'))}`);
    lines.push(d.marketCapChecked
      ? `Market cap at submission: ${escapeHtml(String(d.marketCapUsd))} USD`
      : 'Market cap unverified — admin must confirm 20,000+ USD at submission.');
    lines.push(`Checked: ${escapeHtml(String(d.marketCapCheckedAt ?? '—'))}`);
    lines.push('Approve only after verifying the emoji contains the member tag + coin name and the group adopted it. Missing tag = decline. No farming.');
  }
  if (payout.proof) lines.push(`${payout.details ? 'Spin emoji link' : 'Proof'}: ${escapeHtml(payout.proof)}`);
  if (payout.note) lines.push(`Note: ${escapeHtml(payout.note)}`);
  lines.push(...formatTonLines(member));
  lines.push(`Time: ${escapeHtml(formatUtc(payout.createdAt))}`);
  return lines.join('\n');
}

export async function notifyAdminOfPayout(
  botToken: string,
  payout: Payout,
  member: Registration,
): Promise<NotifyResult> {
  const token = botToken.trim();
  if (!token) return { notified: false, error: 'missing token' };
  const endpoint = `https://api.telegram.org/bot${token}/sendMessage`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: ADMIN_CHAT_ID,
        text: formatAdminPayoutMessage(payout, member),
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              { text: 'Approve', callback_data: `pay:ok:${payout.id}` },
              { text: 'Decline', callback_data: `pay:no:${payout.id}` },
            ],
          ],
        },
      }),
    });
    const data = (await response.json()) as { ok?: boolean; description?: string; error_code?: number };
    if (!data.ok) {
      const description = data.description || 'Telegram sendMessage failed';
      console.error('payout admin notify failed:', data.error_code || '', description);
      return { notified: false, error: description };
    }
    return { notified: true };
  } catch {
    console.error('payout admin notify network error');
    return { notified: false, error: 'network error' };
  }
}
