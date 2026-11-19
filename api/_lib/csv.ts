import type { Payout } from './models.js';
import type { Registration } from './registration.js';
import { displayTonAddress } from './tonAddress.js';

function cell(value: unknown): string {
  let text = value == null ? '' : String(value);
  // Keep spreadsheet apps from treating user text as a formula.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function table(headers: string[], rows: Array<Array<unknown>>): string {
  return [headers.map(cell).join(','), ...rows.map((row) => row.map(cell).join(','))].join('\n') + '\n';
}

export function registrationsCsv(rows: Registration[]): string {
  return table(
    [
      'telegram_id',
      'full_name',
      'username',
      'is_premium',
      'status',
      'ton_input',
      'ton_address',
      'ton_address_friendly',
      'acknowledged_at',
      'created_at',
      'decided_at',
      'decided_by',
    ],
    rows.map((row) => [
      row.telegramId,
      row.fullName,
      row.username,
      row.isPremium ? 'yes' : 'no',
      row.status,
      row.tonInput ?? '',
      row.tonAddress ?? '',
      displayTonAddress(row.tonAddress) || row.tonAddress || '',
      row.acknowledgedAt,
      row.createdAt ?? row.acceptedAt,
      row.decidedAt ?? '',
      row.decidedBy ?? '',
    ]),
  );
}

function detail(row: Payout, key: string): string {
  const value = row.details?.[key];
  return value === undefined || value === null ? '' : String(value);
}

export function payoutsCsv(rows: Payout[], registrations: Registration[] = []): string {
  const wallets = new Map(registrations.map((row) => [row.telegramId, row]));
  return table(
    [
      'ref',
      'id',
      'telegram_id',
      'amount',
      'currency',
      'status',
      'note',
      'task',
      'buybot_message_link',
      'group',
      'group_channel_link',
      'spin_emoji_link',
      'ton_input',
      'ton_address',
      'ton_address_friendly',
      'created_at',
      'decided_at',
      'decided_by',
    ],
    rows.map((row) => {
      const member = wallets.get(row.telegramId);
      return [
        row.ref,
        row.id,
        row.telegramId,
        row.amount,
        row.currency,
        row.status,
        row.note ?? '',
        row.taskTitle ?? '',
        detail(row, 'buybotLink'),
        detail(row, 'groupLink'),
        detail(row, 'communityLink'),
        row.details ? row.proof ?? '' : '',
        member?.tonInput ?? '',
        member?.tonAddress ?? '',
        displayTonAddress(member?.tonAddress) || member?.tonAddress || '',
        row.createdAt,
        row.decidedAt ?? '',
        row.decidedBy ?? '',
      ];
    }),
  );
}
