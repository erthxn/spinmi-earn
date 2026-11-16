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

export type Registration = {
  telegramId: number;
  fullName: string;
  username: string;
  tgUsername: string | null;
  isPremium: boolean;
  acceptedAt: string;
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

function mockRegistration(user: PublicUser): Registration {
  return {
    telegramId: user.id,
    fullName: `${user.firstName} ${user.lastName}`.trim() || 'Ada Lovelace',
    username: user.username || 'ada',
    tgUsername: user.username,
    isPremium: true,
    acceptedAt: '2026-11-16T14:20:00.000Z',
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
  username: string;
  telegramId: string;
  termsAccepted: boolean;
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
    if (String(input.telegramId).trim() !== String(user.id)) {
      return {
        ok: false,
        reason: 'ID_MISMATCH',
        message:
          'The Telegram account ID you submitted does not match the account you are signed in with. You must register from the same Telegram account whose ID you submit.',
        user,
      };
    }
    if (!input.termsAccepted) {
      return {
        ok: false,
        reason: 'TERMS_REQUIRED',
        message: 'You must read and accept the Terms & Conditions before you can register.',
        user,
      };
    }
    return {
      ok: true,
      registered: true,
      user,
      registration: {
        telegramId: user.id,
        fullName: input.fullName,
        username: input.username.replace(/^@/, ''),
        tgUsername: user.username,
        isPremium: true,
        acceptedAt: new Date().toISOString(),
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
