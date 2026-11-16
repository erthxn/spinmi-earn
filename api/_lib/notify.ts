import { ADMIN_CHAT_ID } from './adminAuth.js';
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
