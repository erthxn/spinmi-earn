import { ensureSchema, getSql } from './db.js';
import { money, type AdminAction, type DataStore, type Payout, type PayoutStatus } from './models.js';
import { emptyMemberStats, emptyPayoutStats } from './models.js';
import { normalizeRegistration, type Registration } from './registration.js';

function iso(value: unknown): string {
  return new Date(value as string | Date).toISOString();
}

function isoOrNull(value: unknown): string | null {
  return value ? iso(value) : null;
}

function mapRegistration(row: Record<string, unknown>): Registration {
  const username = String(row.username ?? '');
  return normalizeRegistration({
    telegramId: Number(row.telegram_id),
    fullName: String(row.full_name),
    username,
    tgUsername: username || null,
    isPremium: Boolean(row.is_premium),
    status: row.status as Registration['status'],
    acceptedAt: iso(row.created_at),
    acknowledgedAt: iso(row.acknowledged_at),
    decidedAt: isoOrNull(row.decided_at),
    decidedBy: row.decided_by == null ? null : Number(row.decided_by),
    createdAt: iso(row.created_at),
    tonInput: String(row.ton_input ?? ''),
    tonAddress: String(row.ton_address ?? ''),
  });
}

function mapPayout(row: Record<string, unknown>): Payout {
  return {
    id: Number(row.id),
    ref: String(row.ref),
    telegramId: Number(row.telegram_id),
    amount: money(String(row.amount)),
    currency: String(row.currency || 'USD'),
    status: row.status as PayoutStatus,
    note: row.note == null ? null : String(row.note),
    taskId: row.task_id == null ? null : String(row.task_id),
    taskTitle: row.task_title == null ? null : String(row.task_title),
    proof: row.proof == null ? null : String(row.proof),
    createdAt: iso(row.created_at),
    decidedAt: isoOrNull(row.decided_at),
    decidedBy: row.decided_by == null ? null : Number(row.decided_by),
  };
}

export function postgresStore(): DataStore {
  const sql = () => getSql();

  return {
    async get(telegramId) {
      await ensureSchema();
      const rows = (await sql()`SELECT * FROM registrations WHERE telegram_id = ${telegramId}`) as Record<string, unknown>[];
      return rows[0] ? mapRegistration(rows[0]) : null;
    },
    async create(record) {
      await ensureSchema();
      const rows = (await sql()`
        INSERT INTO registrations (
          telegram_id, full_name, username, is_premium, status, acknowledged_at, created_at, decided_at, decided_by, ton_input, ton_address
        ) VALUES (
          ${record.telegramId},
          ${record.fullName},
          ${record.username ?? ''},
          ${record.isPremium},
          ${record.status},
          ${record.acknowledgedAt ?? record.acceptedAt},
          ${record.createdAt ?? record.acceptedAt},
          ${record.decidedAt ?? null},
          ${record.decidedBy ?? null},
          ${record.tonInput ?? ''},
          ${record.tonAddress ?? ''}
        )
        ON CONFLICT (telegram_id) DO NOTHING
        RETURNING *
      `) as Record<string, unknown>[];
      if (rows[0]) return { created: true, record: mapRegistration(rows[0]) };
      const existing = await this.get(record.telegramId);
      if (!existing) throw new Error('Failed to read existing registration');
      return { created: false, record: existing };
    },
    async update(telegramId, patch) {
      await ensureSchema();
      const existing = await this.get(telegramId);
      if (!existing) return null;
      const next = normalizeRegistration({ ...existing, ...patch, telegramId });
      const rows = (await sql()`
        UPDATE registrations SET
          full_name = ${next.fullName},
          username = ${next.username ?? ''},
          is_premium = ${next.isPremium},
          status = ${next.status},
          acknowledged_at = ${next.acknowledgedAt},
          decided_at = ${next.decidedAt ?? null},
          decided_by = ${next.decidedBy ?? null},
          ton_input = ${next.tonInput ?? ''},
          ton_address = ${next.tonAddress ?? ''}
        WHERE telegram_id = ${telegramId}
        RETURNING *
      `) as Record<string, unknown>[];
      return rows[0] ? mapRegistration(rows[0]) : next;
    },
    async listRegistrations() {
      await ensureSchema();
      const rows = (await sql()`SELECT * FROM registrations ORDER BY created_at ASC`) as Record<string, unknown>[];
      return rows.map(mapRegistration);
    },
    async createPayout(input) {
      await ensureSchema();
      const rows = (await sql()`
        INSERT INTO payouts (ref, telegram_id, amount, currency, status, note, task_id, task_title, proof)
        VALUES (
          'SME-' || lpad(nextval('payout_ref_seq')::text, 5, '0'),
          ${input.telegramId},
          ${input.amount}::numeric,
          ${input.currency || 'USD'},
          'pending',
          ${input.note ?? null},
          ${input.taskId ?? null},
          ${input.taskTitle ?? null},
          ${input.proof ?? null}
        )
        RETURNING *
      `) as Record<string, unknown>[];
      if (!rows[0]) throw new Error('Failed to create payout');
      return mapPayout(rows[0]);
    },
    async getPayoutById(id) {
      await ensureSchema();
      const rows = (await sql()`SELECT * FROM payouts WHERE id = ${id}`) as Record<string, unknown>[];
      return rows[0] ? mapPayout(rows[0]) : null;
    },
    async getPayoutByRef(ref) {
      await ensureSchema();
      const rows = (await sql()`SELECT * FROM payouts WHERE ref = ${ref}`) as Record<string, unknown>[];
      return rows[0] ? mapPayout(rows[0]) : null;
    },
    async listPayouts() {
      await ensureSchema();
      const rows = (await sql()`SELECT * FROM payouts ORDER BY id ASC`) as Record<string, unknown>[];
      return rows.map(mapPayout);
    },
    async updatePayout(id, patch) {
      await ensureSchema();
      const existing = await this.getPayoutById(id);
      if (!existing) return null;
      const status = patch.status ?? existing.status;
      const decidedAt = patch.decidedAt ?? existing.decidedAt;
      const decidedBy = patch.decidedBy ?? existing.decidedBy;
      const note = patch.note === undefined ? existing.note : patch.note;
      const rows = (await sql()`
        UPDATE payouts SET
          status = ${status},
          decided_at = ${decidedAt},
          decided_by = ${decidedBy},
          note = ${note}
        WHERE id = ${id}
        RETURNING *
      `) as Record<string, unknown>[];
      return rows[0] ? mapPayout(rows[0]) : null;
    },
    async stats() {
      await ensureSchema();
      const memberRows = (await sql()`
        SELECT status, count(*)::int AS count FROM registrations GROUP BY status
      `) as { status: string; count: number }[];
      const payoutRows = (await sql()`
        SELECT status, count(*)::int AS count, coalesce(sum(amount), 0)::text AS amount
        FROM payouts GROUP BY status
      `) as { status: PayoutStatus; count: number; amount: string }[];
      const members = emptyMemberStats();
      for (const row of memberRows) {
        members.total += Number(row.count);
        if (row.status === 'approved') members.approved = Number(row.count);
        else if (row.status === 'rejected') members.rejected = Number(row.count);
        else if (row.status === 'pending') members.pending = Number(row.count);
      }
      const payouts = emptyPayoutStats();
      for (const row of payoutRows) {
        if (payouts[row.status]) {
          payouts[row.status] = { count: Number(row.count), amount: money(row.amount) };
        }
      }
      return { members, payouts };
    },
    async logAdminAction(entry: AdminAction) {
      await ensureSchema();
      const payload = entry.payload ? JSON.stringify(entry.payload) : null;
      await sql()`
        INSERT INTO admin_actions (admin_id, action, telegram_id, payload)
        VALUES (${entry.adminId}, ${entry.action}, ${entry.telegramId ?? null}, ${payload}::jsonb)
      `;
    },
  };
}
