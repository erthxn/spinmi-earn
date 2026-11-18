import type { Registration, RegistrationStatus } from './registration.js';

export type PayoutStatus = 'pending' | 'approved' | 'paid' | 'declined';

export type Payout = {
  id: number;
  ref: string;
  telegramId: number;
  amount: string;
  currency: string;
  status: PayoutStatus;
  note: string | null;
  taskId?: string | null;
  taskTitle?: string | null;
  proof?: string | null;
  /** Task-specific submission fields (coin, links, market cap, tag). */
  details?: Record<string, unknown> | null;
  decisionReason?: string | null;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: number | null;
};

export type MemberStats = {
  pending: number;
  approved: number;
  rejected: number;
  total: number;
};

export type PayoutBucket = {
  count: number;
  amount: string;
};

export type PayoutStats = {
  currency: string;
  paid: PayoutBucket;
  pending: PayoutBucket;
  approved: PayoutBucket;
  declined: PayoutBucket;
};

export type AdminStats = {
  members: MemberStats;
  payouts: PayoutStats;
};

export type AdminAction = {
  adminId: number;
  action: string;
  telegramId?: number | null;
  payload?: Record<string, unknown> | null;
};

export type DataStore = {
  get(telegramId: number): Promise<Registration | null>;
  create(record: Registration): Promise<{ created: boolean; record: Registration }>;
  update(telegramId: number, patch: Partial<Registration>): Promise<Registration | null>;
  listRegistrations(): Promise<Registration[]>;
  createPayout(input: {
    telegramId: number;
    amount: string;
    currency: string;
    note?: string | null;
    taskId?: string | null;
    taskTitle?: string | null;
    proof?: string | null;
    details?: Record<string, unknown> | null;
  }): Promise<Payout>;
  getPayoutById(id: number): Promise<Payout | null>;
  getPayoutByRef(ref: string): Promise<Payout | null>;
  listPayouts(): Promise<Payout[]>;
  updatePayout(
    id: number,
    patch: Partial<Pick<Payout, 'status' | 'decidedAt' | 'decidedBy' | 'note' | 'decisionReason'>>,
  ): Promise<Payout | null>;
  stats(): Promise<AdminStats>;
  logAdminAction(entry: AdminAction): Promise<void>;
  /** Atomically claim a member tag. True when the tag is now (or already) owned by telegramId. */
  claimTag(tag: string, telegramId: number): Promise<boolean>;
  /** Atomically claim a normalized submission link. True only when nobody had it before. */
  claimLink(key: string, owner: { telegramId: number; kind: string }): Promise<boolean>;
  hasLink(key: string): Promise<boolean>;
  releaseLink(key: string): Promise<void>;
  /** Full JSON export of every stored record (for backups). */
  dumpAll(): Promise<Record<string, unknown>>;
  /** Delete every member, payout, tag, link and admin-action record. Sequence counters are kept. */
  wipeAll(): Promise<Record<string, number>>;
};

export function money(value: string | number | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0.00';
  return n.toFixed(2);
}

export { type Registration, type RegistrationStatus };

export function emptyPayoutStats(currency = 'USD'): PayoutStats {
  const zero = { count: 0, amount: '0.00' };
  return { currency, paid: { ...zero }, pending: { ...zero }, approved: { ...zero }, declined: { ...zero } };
}

export function emptyMemberStats(): MemberStats {
  return { pending: 0, approved: 0, rejected: 0, total: 0 };
}
