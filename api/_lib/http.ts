import type { VercelRequest, VercelResponse } from '@vercel/node';

export function readInitData(req: VercelRequest): string | null {
  const header = req.headers.authorization || req.headers.Authorization;
  const auth = Array.isArray(header) ? header[0] : header;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('tma ')) {
    return auth.slice(4).trim() || null;
  }
  const body = req.body;
  if (body && typeof body === 'object' && typeof (body as { initData?: string }).initData === 'string') {
    return (body as { initData: string }).initData;
  }
  return null;
}

export function readJsonBody(req: VercelRequest): Record<string, unknown> {
  const body = req.body;
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (typeof body === 'object') return body as Record<string, unknown>;
  return {};
}

export function botToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

export function send(res: VercelResponse, status: number, body: unknown) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}
