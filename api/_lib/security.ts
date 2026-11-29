export interface SecurityRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
  rawBodyBytes?: number;
  socket?: { remoteAddress?: string };
}

export interface SecurityResponse {
  status: (code: number) => SecurityResponse;
  json: (payload: unknown) => void;
}

const ALLOWED_PROD_ORIGIN = 'https://worklore.vercel.app';
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 150;
export const MAX_BODY_BYTES = 20 * 1024;
export const MAX_LABEL_CHARS = 300;
export const MAX_EARLIER_ANSWER_CHARS = 1000;
export const MAX_EARLIER_ANSWERS_COUNT = 6;
export const MAX_ELEMENT_ANSWER_CHARS = 2000;

const rateLimitStore = new Map<string, number[]>();

function getHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string,
): string | undefined {
  if (!headers) return undefined;
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(direct)) return direct[0];
  if (typeof direct === 'string') return direct;

  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

function isAllowedOriginHeader(value: string | undefined, isDev: boolean): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    if (parsed.origin === ALLOWED_PROD_ORIGIN) {
      return true;
    }
    if (
      isDev &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function getClientIp(req: SecurityRequest): string {
  const xff = getHeader(req.headers, 'x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = getHeader(req.headers, 'x-real-ip')?.trim();
  if (realIp) return realIp;
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;

  if (rateLimitStore.size > 500) {
    for (const [key, timestamps] of rateLimitStore.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        rateLimitStore.delete(key);
      } else {
        rateLimitStore.set(key, fresh);
      }
    }
  }

  const existing = rateLimitStore.get(ip) ?? [];
  const recent = existing.filter((ts) => ts > cutoff);

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitStore.set(ip, recent);
    return false;
  }

  recent.push(now);
  rateLimitStore.set(ip, recent);
  return true;
}

export function enforceApiSecurity(
  req: SecurityRequest,
  res: SecurityResponse,
): boolean {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return false;
  }

  const isDev = process.env.NODE_ENV === 'development';
  const origin = getHeader(req.headers, 'origin');
  const referer = getHeader(req.headers, 'referer');

  const originAllowed = origin
    ? isAllowedOriginHeader(origin, isDev)
    : isAllowedOriginHeader(referer, isDev);

  if (!originAllowed) {
    res.status(403).json({ error: 'Forbidden' });
    return false;
  }

  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    res.status(429).json({
      error: 'Too many requests. Try again in a few minutes.',
    });
    return false;
  }

  const contentLengthHeader = getHeader(req.headers, 'content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_BODY_BYTES) {
      res.status(413).json({ error: 'Request body too large' });
      return false;
    }
  }

  if (typeof req.rawBodyBytes === 'number' && req.rawBodyBytes > MAX_BODY_BYTES) {
    res.status(413).json({ error: 'Request body too large' });
    return false;
  }

  try {
    const serializedBytes = Buffer.byteLength(
      JSON.stringify(req.body ?? {}),
      'utf8',
    );
    if (serializedBytes > MAX_BODY_BYTES) {
      res.status(413).json({ error: 'Request body too large' });
      return false;
    }
  } catch {
    res.status(400).json({ error: 'Invalid request payload' });
    return false;
  }

  return true;
}

export function exceedsMaxChars(value: unknown, maxChars: number): boolean {
  return typeof value === 'string' && value.length > maxChars;
}
