import { createHash } from 'node:crypto';
import { del, get, list, put } from '@vercel/blob';
import { money, type AdminAction, type DataStore, type Payout, type PayoutStatus } from './models.js';
import { formatPayoutRef } from './payoutRef.js';
import { normalizeRegistration, type Registration } from './registration.js';
import { emptyMemberStats, emptyPayoutStats } from './models.js';

function registrationPath(telegramId: number): string {
  return `registrations/${telegramId}.json`;
}
function payoutPath(id: number): string {
  return `payouts/${id}.json`;
}

function tagPath(tag: string): string {
  return `tags/${tag.toUpperCase().replace(/[^A-Z0-9]/g, '')}.json`;
}
function linkPath(key: string): string {
  return `links/${createHash('sha256').update(key).digest('hex')}.json`;
}

const WIPE_PREFIXES = ['registrations/', 'payouts/', 'admin_actions/', 'tags/', 'links/'] as const;

async function streamToText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return await new Response(stream).text();
}

async function readJson<T>(pathname: string): Promise<T | null> {
  const result = await get(pathname, { access: 'private', useCache: false });
  if (!result || result.statusCode !== 200) return null;
  return JSON.parse(await streamToText(result.stream)) as T;
}

async function writeJson(pathname: string, value: unknown, overwrite: boolean): Promise<void> {
  await put(pathname, JSON.stringify(value), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: overwrite,
    contentType: 'application/json',
  });
}

async function listPrefix(prefix: string): Promise<string[]> {
  const paths: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    for (const blob of page.blobs) paths.push(blob.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return paths;
}

async function nextCounter(name: string): Promise<number> {
  const pathname = `meta/${name}.json`;
  const current = (await readJson<{ value: number }>(pathname)) ?? { value: 0 };
  const value = current.value + 1;
  await writeJson(pathname, { value }, true);
  return value;
}

export function blobStore(): DataStore {
  return {
    async get(telegramId) {
      const record = await readJson<Registration>(registrationPath(telegramId));
      return record ? normalizeRegistration(record) : null;
    },
    async create(record) {
      try {
        const next = normalizeRegistration(record);
        await writeJson(registrationPath(record.telegramId), next, false);
        return { created: true, record: next };
      } catch (error) {
        const existing = await this.get(record.telegramId);
        if (existing) return { created: false, record: existing };
        throw error;
      }
    },
    async update(telegramId, patch) {
      const existing = await this.get(telegramId);
      if (!existing) return null;
      const next = normalizeRegistration({ ...existing, ...patch, telegramId });
      await writeJson(registrationPath(telegramId), next, true);
      return next;
    },
    async listRegistrations() {
      const paths = await listPrefix('registrations/');
      const rows: Registration[] = [];
      for (const pathname of paths) {
        const record = await readJson<Registration>(pathname);
        if (record) rows.push(normalizeRegistration(record));
      }
      return rows.sort((a, b) => a.acceptedAt.localeCompare(b.acceptedAt));
    },
    async createPayout(input) {
      const member = await this.get(input.telegramId);
      if (!member) throw new Error('NOT_FOUND');
      const id = await nextCounter('payout_id_seq');
      const seq = await nextCounter('payout_ref_seq');
      const payout: Payout = {
        id,
        ref: formatPayoutRef(seq),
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
      await writeJson(payoutPath(id), payout, false);
      return payout;
    },
    async getPayoutById(id) {
      return await readJson<Payout>(payoutPath(id));
    },
    async getPayoutByRef(ref) {
      const all = await this.listPayouts();
      return all.find((row) => row.ref === ref) ?? null;
    },
    async listPayouts() {
      const paths = await listPrefix('payouts/');
      const rows: Payout[] = [];
      for (const pathname of paths) {
        const record = await readJson<Payout>(pathname);
        if (record) rows.push(record);
      }
      return rows.sort((a, b) => a.id - b.id);
    },
    async updatePayout(id, patch) {
      const existing = await this.getPayoutById(id);
      if (!existing) return null;
      const next = { ...existing, ...patch, id, ref: existing.ref };
      await writeJson(payoutPath(id), next, true);
      return next;
    },
    async stats() {
      const registrations = await this.listRegistrations();
      const payouts = await this.listPayouts();
      const members = emptyMemberStats();
      for (const row of registrations) {
        members.total += 1;
        if (row.status === 'approved') members.approved += 1;
        else if (row.status === 'rejected') members.rejected += 1;
        else members.pending += 1;
      }
      const sums = emptyPayoutStats();
      const totals: Record<PayoutStatus, number> = { pending: 0, approved: 0, paid: 0, declined: 0 };
      for (const row of payouts) {
        if (!sums[row.status]) continue;
        sums[row.status].count += 1;
        totals[row.status] += Number(row.amount) || 0;
      }
      for (const key of ['paid', 'pending', 'approved', 'declined'] as const) {
        sums[key].amount = money(totals[key]);
      }
      return { members, payouts: sums };
    },
    async logAdminAction(entry: AdminAction) {
      const id = Date.now();
      const suffix = Math.random().toString(36).slice(2, 8);
      await writeJson(`admin_actions/${id}-${suffix}.json`, { ...entry, createdAt: new Date().toISOString() }, false);
    },
    async claimTag(tag, telegramId) {
      const pathname = tagPath(tag);
      try {
        await writeJson(pathname, { tag: tag.toUpperCase(), telegramId, createdAt: new Date().toISOString() }, false);
        return true;
      } catch {
        const existing = await readJson<{ telegramId: number }>(pathname);
        return Boolean(existing && Number(existing.telegramId) === telegramId);
      }
    },
    async claimLink(key, owner) {
      try {
        await writeJson(linkPath(key), { key, ...owner, createdAt: new Date().toISOString() }, false);
        return true;
      } catch {
        return false;
      }
    },
    async hasLink(key) {
      return Boolean(await readJson(linkPath(key)));
    },
    async releaseLink(key) {
      try {
        await del(linkPath(key));
      } catch {
        console.error('releaseLink failed');
      }
    },
    async dumpAll() {
      const out: Record<string, unknown> = {};
      for (const prefix of [...WIPE_PREFIXES, 'meta/']) {
        const rows: Record<string, unknown> = {};
        for (const pathname of await listPrefix(prefix)) {
          rows[pathname] = await readJson(pathname);
        }
        out[prefix.replace(/\/$/, '')] = rows;
      }
      return out;
    },
    async wipeAll() {
      const counts: Record<string, number> = {};
      for (const prefix of WIPE_PREFIXES) {
        const paths = await listPrefix(prefix);
        for (let i = 0; i < paths.length; i += 100) {
          await del(paths.slice(i, i + 100));
        }
        counts[prefix.replace(/\/$/, '')] = paths.length;
      }
      return counts;
    },
  };
}
