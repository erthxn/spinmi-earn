import { validateInitData } from './initData.js';
import {
  MSG_ALREADY_REGISTERED,
  evaluateRegistration,
  normalizeName,
  publicUser,
  type Registration,
} from './registration.js';
import type { RegistrationStore } from './store.js';
import type { NotifyResult } from './notify.js';
import { resolveTonInput, type TonFetcher } from './tonResolve.js';

export type RegisterBody = {
  fullName?: string;
  acknowledged?: boolean;
  tonInput?: string;
};

export type AdminNotifier = (record: Registration) => Promise<NotifyResult>;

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
  notifyAdmin?: AdminNotifier,
  fetcher?: TonFetcher,
) {
  const validated = validateInitData(initData, botToken, Math.floor(now.getTime() / 1000));
  if (!validated.ok) {
    return { http: 401 as const, body: { ok: false, reason: validated.reason, message: validated.message } };
  }

  const fullName = normalizeName(body.fullName ?? '');
  const existing = await store.get(validated.user.id);
  const decision = evaluateRegistration({
    isPremiumFlag: validated.user.is_premium,
    alreadyRegistered: Boolean(existing),
    fullName,
    acknowledged: body.acknowledged === true,
  });

  const resolved = decision.allowed
    ? await resolveTonInput(body.tonInput ?? '', fetcher)
    : null;
  if (decision.allowed && resolved && !resolved.ok) {
    return {
      http: 400 as const,
      body: {
        ok: false,
        reason: resolved.reason,
        message: resolved.message,
        user: publicUser(validated.user),
        registration: existing ?? null,
      },
    };
  }

  if (!decision.allowed) {
    const http =
      decision.reason === 'ALREADY_REGISTERED'
        ? 409
        : decision.reason === 'NOT_PREMIUM'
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
    username: validated.user.username ?? '',
    tgUsername: validated.user.username ?? null,
    isPremium: true,
    status: 'pending',
    acceptedAt: now.toISOString(),
    acknowledgedAt: now.toISOString(),
    decidedAt: null,
    tonInput: resolved && resolved.ok ? resolved.input : '',
    tonAddress: resolved && resolved.ok ? resolved.address : '',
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

  if (notifyAdmin) {
    try {
      await notifyAdmin(saved.record);
    } catch {
      console.error('admin notify threw');
    }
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
