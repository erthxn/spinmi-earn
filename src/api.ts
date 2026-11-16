import { getInitData } from './telegram';
import { isMockMode, mockParams } from './mockTelegram';
import type { TelegramUser } from './types';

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
  };
}

export async function fetchMe(): Promise<MeResponse> {
  if (isMockMode()) {
    const user = mockUser();
    const registered = mockParams().get('registered') === '1' || mockParams().get('screen') === 'status';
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
  const response = await fetch('/api/me', { method: 'GET', headers: headers() });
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

