import { normalizeRegistration, type Registration } from './registration.js';
import { formatPayoutRef } from './payoutRef.js';
import {
  emptyMemberStats,
  emptyPayoutStats,
  money,
  type AdminAction,
  type AdminStats,
  type DataStore,
  type Payout,
  type PayoutStatus,
} from './models.js';
import { databaseUrl } from './db.js';
import { postgresStore } from './postgresStore.js';
import { blobStore } from './blobStore.js';

export type { DataStore } from './models.js';
export type RegistrationStore = Pick<DataStore, 'get' | 'create' | 'update'>;
export { emptyMemberStats, emptyPayoutStats } from './models.js';

function tallyMembers(rows: Registration[]): AdminStats['members'] {
  const members = emptyMemberStats();
  for (const row of rows) {
    members.total += 1;
    if (row.status === 'approved') members.approved += 1;
    else if (row.status === 'rejected') members.rejected += 1;
    else members.pending += 1;
  }
  return members;
}

function tallyPayouts(rows: Payout[], currency = 'USD'): AdminStats['payouts'] {
  const payouts = emptyPayoutStats(currency);
  const sums: Record<PayoutStatus, number> = { pending: 0, approved: 0, paid: 0, declined: 0 };
  for (const row of rows) {
    const bucket = payouts[row.status];
    if (!bucket) continue;
    bucket.count += 1;
    sums[row.status] += Number(row.amount) || 0;
  }
  for (const key of ['paid', 'pending', 'approved', 'declined'] as const) {
    payouts[key].amount = money(sums[key]);
  }
  return payouts;
}

export function memoryStore(seed: Iterable<Registration> = []): DataStore {
  const registrations = new Map<number, Registration>();
  const payouts = new Map<number, Payout>();
  const actions: AdminAction[] = [];
  const tags = new Map<string, number>();
  const links = new Map<string, { telegramId: number; kind: string; createdAt: string }>();
  let payoutSeq = 0;
  let payoutId = 0;
  for (const record of seed) registrations.set(record.telegramId, normalizeRegistration(record));

  return {
    async get(telegramId) {
      const record = registrations.get(telegramId);
      return record ? normalizeRegistration(record) : null;
    },
    async create(record) {
      const existing = registrations.get(record.telegramId);
      if (existing) return { created: false, record: existing };
      const next = normalizeRegistration(record);
      registrations.set(record.telegramId, next);
      return { created: true, record: next };
    },
    async update(telegramId, patch) {
      const existing = registrations.get(telegramId);
      if (!existing) return null;
      const next = normalizeRegistration({ ...existing, ...patch, telegramId });
      registrations.set(telegramId, next);
      return next;
    },
    async listRegistrations() {
      return [...registrations.values()].map((row) => normalizeRegistration(row));
    },
    async createPayout(input) {
      if (!registrations.has(input.telegramId)) {
        throw new Error('NOT_FOUND');
      }
      payoutSeq += 1;
      payoutId += 1;
      const payout: Payout = {
        id: payoutId,
        ref: formatPayoutRef(payoutSeq),
        telegramId: input.telegramId,
        amount: money(input.amount),
        currency: (input.currency || 'USD').toUpperCase(),
        status: 'pending',
        note: input.note?.trim() || null,
        taskId: input.taskId ?? null,
        taskTitle: input.taskTitle ?? null,
        proof: input.proof ?? null,
        details: input.details ?? null,
        decisionReason: null,
        createdAt: new Date().toISOString(),
        decidedAt: null,
        decidedBy: null,
      };
      payouts.set(payout.id, payout);
      return payout;
    },
    async getPayoutById(id) {
      return payouts.get(id) ?? null;
    },
    async getPayoutByRef(ref) {
      return [...payouts.values()].find((row) => row.ref === ref) ?? null;
    },
    async listPayouts() {
      return [...payouts.values()].sort((a, b) => a.id - b.id);
    },
    async updatePayout(id, patch) {
      const existing = payouts.get(id);
      if (!existing) return null;
      const next = { ...existing, ...patch, id, ref: existing.ref };
      payouts.set(id, next);
      return next;
    },
    async stats() {
      const list = await this.listPayouts();
      return {
        members: tallyMembers([...registrations.values()]),
        payouts: tallyPayouts(list),
      };
    },
    async logAdminAction(entry) {
      actions.push(entry);
    },
    async claimTag(tag, telegramId) {
      const key = tag.toUpperCase();
      const owner = tags.get(key);
      if (owner === undefined) {
        tags.set(key, telegramId);
        return true;
      }
      return owner === telegramId;
    },
    async claimLink(key, owner) {
      if (links.has(key)) return false;
      links.set(key, { ...owner, createdAt: new Date().toISOString() });
      return true;
    },
    async hasLink(key) {
      return links.has(key);
    },
    async releaseLink(key) {
      links.delete(key);
    },
    async dumpAll() {
      return {
        registrations: [...registrations.values()],
        payouts: [...payouts.values()],
        adminActions: [...actions],
        tags: Object.fromEntries(tags),
        links: Object.fromEntries(links),
      };
    },
    async wipeAll() {
      const counts = {
        registrations: registrations.size,
        payouts: payouts.size,
        adminActions: actions.length,
        tags: tags.size,
        links: links.size,
      };
      registrations.clear();
      payouts.clear();
      actions.length = 0;
      tags.clear();
      links.clear();
      return counts;
    },
  };
}

let cached: DataStore | null = null;

export async function getStore(): Promise<DataStore> {
  if (cached) return cached;
  if (databaseUrl()) {
    cached = postgresStore();
    return cached;
  }
  if ((process.env.BLOB_READ_WRITE_TOKEN || '').trim()) {
    cached = blobStore();
    return cached;
  }
  cached = memoryStore();
  return cached;
}

export function resetStoreCache(): void {
  cached = null;
}
