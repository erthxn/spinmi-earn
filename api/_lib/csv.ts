import type { Payout } from './models.js';
import type { Registration } from './registration.js';

function cell(value: unknown): string {
  const text = value == null ? '' : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function table(headers: string[], rows: Array<Array<unknown>>): string {
  return [headers.map(cell).join(','), ...rows.map((row) => row.map(cell).join(','))].join('\n') + '\n';
}

export function registrationsCsv(rows: Registration[]): string {
  return table(
    ['telegram_id', 'full_name', 'username', 'is_premium', 'status', 'acknowledged_at', 'created_at', 'decided_at', 'decided_by'],
    rows.map((row) => [
      row.telegramId,
      row.fullName,
      row.username,
      row.isPremium ? 'yes' : 'no',
      row.status,
      row.acknowledgedAt,
      row.createdAt ?? row.acceptedAt,
      row.decidedAt ?? '',
      row.decidedBy ?? '',
    ]),
  );
}

export function payoutsCsv(rows: Payout[]): string {
  return table(
    ['ref', 'id', 'telegram_id', 'amount', 'currency', 'status', 'note', 'created_at', 'decided_at', 'decided_by'],
    rows.map((row) => [
      row.ref,
      row.id,
      row.telegramId,
      row.amount,
      row.currency,
      row.status,
      row.note ?? '',
      row.createdAt,
      row.decidedAt ?? '',
      row.decidedBy ?? '',
    ]),
  );
}
