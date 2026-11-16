import { validateInitData } from '../../shared/initData';
import {
  MSG_ALREADY_REGISTERED,
  evaluateRegistration,
  normalizeName,
  normalizeUsername,
  parseTelegramId,
  publicUser,
  type Registration,
} from '../../shared/registration';
import type { RegistrationStore } from './store';

export type RegisterBody = {
  fullName?: string;
  username?: string;
  telegramId?: string | number;
  termsAccepted?: boolean;
};

export async function lookupRegistration(
  initData: string | null,
  botToken: string,
  store: RegistrationStore,
  nowSeconds?: number,
) {
  const validated = validateInitData(initData, botToken, nowSeconds);
  if (!validated.ok) {
    return { http: 401 as const, body: { ok: false, reason: validated.reason, message: validated.message } };
  }
  const registration = await store.get(validated.user.id);
  return {
    http: 200 as const,
    body: {
      ok: true,
      user: publicUser(validated.user),
      registered: Boolean(registration),
      registration: registration ?? null,
    },
  };
}

export async function submitRegistration(
  initData: string | null,
  botToken: string,
  body: RegisterBody,
  store: RegistrationStore,
  now: Date = new Date(),
) {
  const validated = validateInitData(initData, botToken, Math.floor(now.getTime() / 1000));
  if (!validated.ok) {
    return { http: 401 as const, body: { ok: false, reason: validated.reason, message: validated.message } };
  }

  const fullName = normalizeName(body.fullName ?? '');
  const username = normalizeUsername(body.username ?? '');
  const submittedId = parseTelegramId(body.telegramId);
  const existing = await store.get(validated.user.id);
  const decision = evaluateRegistration({
    submittedId,
    fromUserId: validated.user.id,
    isPremiumFlag: validated.user.is_premium,
    alreadyRegistered: Boolean(existing),
    termsAccepted: body.termsAccepted === true,
    fullName,
    username,
  });

  if (!decision.allowed) {
    const http =
      decision.reason === 'ALREADY_REGISTERED'
        ? 409
        : decision.reason === 'NOT_PREMIUM' || decision.reason === 'ID_MISMATCH'
          ? 403
          : 400;
    return {
      http: http as 400 | 403 | 409,
      body: {
        ok: false,
        reason: decision.reason,
        message: decision.message,
        user: publicUser(validated.user),
        registration: existing ?? null,
      },
    };
  }

  const record: Registration = {
    telegramId: validated.user.id,
    fullName: fullName as string,
    username: username as string,
    tgUsername: validated.user.username ?? null,
    isPremium: true,
    acceptedAt: now.toISOString(),
  };

  const saved = await store.create(record);
  if (!saved.created) {
    return {
      http: 409 as const,
      body: {
        ok: false,
        reason: 'ALREADY_REGISTERED',
        message: MSG_ALREADY_REGISTERED,
        user: publicUser(validated.user),
        registration: saved.record,
      },
    };
  }

  return {
    http: 201 as const,
    body: {
      ok: true,
      registered: true,
      user: publicUser(validated.user),
      registration: saved.record,
    },
  };
}
