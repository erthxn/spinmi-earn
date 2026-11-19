import { getInitData } from './telegram';
import { isMockMode, mockParams } from './mockTelegram';
import type { TelegramUser } from './types';
import { MSG_COMMUNITY_LINK, normalizeCommunityLink } from '../api/_lib/communityLink';
import { findTask, PLACEHOLDER_TASKS } from './tasks';

export type PublicUser = {
  id: number;
  firstName: string;
  lastName: string;
  username: string | null;
  isPremium: boolean;
};

export type RegistrationStatus = 'pending' | 'approved' | 'rejected';

export type Registration = {
  telegramId: number;
  fullName: string;
  username: string;
  tgUsername: string | null;
  isPremium: boolean;
  status: RegistrationStatus;
  acceptedAt: string;
  acknowledgedAt: string;
  decidedAt?: string | null;
  tonInput: string;
  tonAddress: string;
  tonAddressFriendly?: string;
  tag?: string | null;
  downloadCoins?: number;
  decisionReason?: string | null;
};

export type MeResponse = {
  ok: boolean;
  reason?: string;
  message?: string;
  user?: PublicUser;
  registered?: boolean;
  registration?: Registration | null;
};

function headers(): HeadersInit {
  return {
    Authorization: `tma ${getInitData()}`,
    'Content-Type': 'application/json',
  };
}

function mockUser(): PublicUser {
  const user = window.Telegram?.WebApp.initDataUnsafe.user as TelegramUser | undefined;
  return {
    id: user?.id ?? 424242424,
    firstName: user?.first_name ?? 'Ada',
    lastName: user?.last_name ?? 'Lovelace',
    username: user?.username ?? 'ada',
    isPremium: user?.is_premium === true,
  };
}

function mockStatus(): RegistrationStatus {
  const value = mockParams().get('status');
  if (value === 'approved' || value === 'rejected' || value === 'pending') return value;
  return 'pending';
}

function mockRegistration(user: PublicUser): Registration {
  return {
    telegramId: user.id,
    fullName: `${user.firstName} ${user.lastName}`.trim() || 'Ada Lovelace',
    username: user.username || '',
    tgUsername: user.username,
    isPremium: true,
    status: mockStatus(),
    acceptedAt: '2026-11-16T14:20:00.000Z',
    acknowledgedAt: '2026-11-16T14:20:00.000Z',
    tonInput: 'foundation.ton',
    tonAddress: '0:83dfd552e63729b472fcbcc8c45ebcc6691702558b68ec7527e1ba403a0f31a8',
    tag: mockStatus() === 'approved' ? 'ADA' : null,
    downloadCoins: mockStatus() === 'approved' ? 50 : 0,
  };
}

export const ME_TIMEOUT_MS = 11_000;

/** fetch with an abort timeout so the app never waits forever. Rejects with an AbortError on timeout. */
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchMe(timeoutMs = ME_TIMEOUT_MS): Promise<MeResponse> {
  if (isMockMode()) {
    const user = mockUser();
    const registered =
      mockParams().get('registered') === '1' ||
      mockParams().get('screen') === 'status' ||
      mockParams().get('screen') === 'dashboard' ||
      Boolean(mockParams().get('tab'));
    if (!user.isPremium) {
      return { ok: true, user, registered: false, registration: null };
    }
    return {
      ok: true,
      user,
      registered,
      registration: registered ? mockRegistration(user) : null,
    };
  }
  const response = await fetchWithTimeout('/api/me', { method: 'GET', headers: headers() }, timeoutMs);
  return (await response.json()) as MeResponse;
}

export async function submitRegistration(input: {
  fullName: string;
  acknowledged: boolean;
  tonInput: string;
}): Promise<MeResponse> {
  if (isMockMode()) {
    const user = mockUser();
    if (!user.isPremium) {
      return {
        ok: false,
        reason: 'NOT_PREMIUM',
        message:
          'Telegram Premium is required to join SpinMi Earn. Upgrade this account to Telegram Premium, then open the app again.',
        user,
      };
    }
    if (!input.acknowledged) {
      return {
        ok: false,
        reason: 'ACK_REQUIRED',
        message: 'Please confirm that you understand and agree before you sign up.',
        user,
      };
    }
    const now = new Date().toISOString();
    return {
      ok: true,
      registered: true,
      user,
      registration: {
        telegramId: user.id,
        fullName: input.fullName,
        username: user.username || '',
        tgUsername: user.username,
        isPremium: true,
        status: 'pending',
        acceptedAt: now,
        acknowledgedAt: now,
        tonInput: input.tonInput,
        tonAddress: input.tonInput,
      },
    };
  }
  const response = await fetch('/api/register', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(input),
  });
  return (await response.json()) as MeResponse;
}

export async function updateWallet(tonInput: string): Promise<MeResponse & { unchanged?: boolean }> {
  if (isMockMode()) {
    const user = mockUser();
    const registration = mockRegistration(user);
    registration.tonInput = tonInput.trim();
    registration.tonAddress = tonInput.trim();
    return { ok: true, user, registered: true, registration };
  }
  const response = await fetch('/api/wallet', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ tonInput }),
  });
  return (await response.json()) as MeResponse & { unchanged?: boolean };
}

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
  details?: Record<string, unknown> | null;
  decisionReason?: string | null;
  createdAt: string;
  decidedAt?: string | null;
};

export type PayoutTotals = {
  earned: string;
  pending: string;
  approved: string;
  declined: string;
  currency: string;
};

export type PayoutsResponse = {
  ok: boolean;
  reason?: string;
  message?: string;
  payouts?: Payout[];
  totals?: PayoutTotals;
  payout?: Payout;
};

function money(value: string | number): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0.00';
  return n.toFixed(2);
}

function tallyPayouts(rows: Payout[], currency = 'USD'): PayoutTotals {
  const sums = { earned: 0, pending: 0, approved: 0, declined: 0 };
  for (const row of rows) {
    const amount = Number(row.amount) || 0;
    if (row.status === 'paid') sums.earned += amount;
    else if (row.status === 'pending') sums.pending += amount;
    else if (row.status === 'approved') sums.approved += amount;
    else if (row.status === 'declined') sums.declined += amount;
  }
  return {
    earned: money(sums.earned),
    pending: money(sums.pending),
    approved: money(sums.approved),
    declined: money(sums.declined),
    currency,
  };
}

function seedMockPayouts(userId: number): Payout[] {
  return [
    {
      id: 1,
      ref: 'SME-00001',
      telegramId: userId,
      amount: '1.99',
      currency: 'USD',
      status: 'paid',
      note: null,
      taskId: 'spin-emoji-buybot',
      taskTitle: 'Create a Spin emoji for a meme coin community',
      proof: 'https://t.me/ada/12',
      createdAt: '2026-11-16T12:00:00.000Z',
      decidedAt: '2026-11-16T12:10:00.000Z',
    },
    {
      id: 2,
      ref: 'SME-00002',
      telegramId: userId,
      amount: '1.99',
      currency: 'USD',
      status: 'pending',
      note: null,
      taskId: 'spin-emoji-buybot',
      taskTitle: 'Create a Spin emoji for a meme coin community',
      proof: 'https://t.me/ada/18',
      createdAt: '2026-11-16T14:20:00.000Z',
      decidedAt: null,
    },
    {
      id: 3,
      ref: 'SME-00003',
      telegramId: userId,
      amount: '1.99',
      currency: 'USD',
      status: 'declined',
      note: null,
      decisionReason: 'Tag missing from the emoji.',
      taskId: 'spin-emoji-buybot',
      taskTitle: 'Create a Spin emoji for a meme coin community',
      proof: 'WIP link',
      createdAt: '2026-11-15T16:00:00.000Z',
      decidedAt: '2026-11-15T16:30:00.000Z',
    },
  ];
}

let mockPayouts: Payout[] | null = null;

function mockPayoutStore(userId: number): Payout[] {
  if (!mockPayouts) mockPayouts = seedMockPayouts(userId);
  return mockPayouts;
}

export async function fetchPayouts(): Promise<PayoutsResponse> {
  if (isMockMode()) {
    const user = mockUser();
    const payouts = mockPayoutStore(user.id);
    return { ok: true, payouts, totals: tallyPayouts(payouts) };
  }
  const response = await fetch('/api/payouts', { method: 'GET', headers: headers() });
  return (await response.json()) as PayoutsResponse;
}

export type SubmitWorkInput = {
  taskId: string;
  proof?: string;
  note?: string;
  creationLink?: string;
  groupLink?: string;
  buybotLink?: string;
  communityLink?: string;
};

export async function submitWork(input: SubmitWorkInput): Promise<PayoutsResponse> {
  if (isMockMode()) {
    const user = mockUser();
    const task = findTask(input.taskId, PLACEHOLDER_TASKS);
    const proof = (input.creationLink ?? input.proof ?? '').trim();
    if (!task) return { ok: false, reason: 'INVALID_TASK', message: 'Choose a task from the list.' };
    if (!proof) return { ok: false, reason: 'INVALID_CREATION_LINK', message: 'Paste the Spin emoji link from @spinmibot.' };
    if (!(input.buybotLink ?? input.groupLink ?? '').trim()) return { ok: false, reason: 'INVALID_GROUP_LINK', message: 'Paste the buybot message link that shows your Spin emoji.' };
    if (!normalizeCommunityLink(input.communityLink)) return { ok: false, reason: 'INVALID_COMMUNITY_LINK', message: MSG_COMMUNITY_LINK };
    const rows = mockPayoutStore(user.id);
    const id = rows.length + 1;
    const payout: Payout = {
      id,
      ref: `SME-${String(id).padStart(5, '0')}`,
      telegramId: user.id,
      amount: task.amount,
      currency: task.currency,
      status: 'pending',
      note: input.note?.trim() || null,
      taskId: task.id,
      taskTitle: task.title,
      proof,
      details: { buybotLink: input.buybotLink ?? input.groupLink, communityLink: normalizeCommunityLink(input.communityLink) },
      createdAt: new Date().toISOString(),
      decidedAt: null,
    };
    rows.push(payout);
    return { ok: true, payout, payouts: rows, totals: tallyPayouts(rows) };
  }
  const response = await fetch('/api/payouts', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(input),
  });
  return (await response.json()) as PayoutsResponse;
}
