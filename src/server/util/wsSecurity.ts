import type { IncomingMessage } from 'node:http';

/** Default maximum incoming WebSocket message size (64 KiB). */
export const DEFAULT_WS_MAX_PAYLOAD_BYTES = 64 * 1024;
/** Default maximum concurrent WebSocket jam connections. */
export const DEFAULT_MAX_JAM_CONNECTIONS = 32;

export function getWsMaxPayloadBytes(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.WS_MAX_PAYLOAD_BYTES);
  return Number.isFinite(raw) && raw >= 1024 ? Math.floor(raw) : DEFAULT_WS_MAX_PAYLOAD_BYTES;
}

export function getMaxJamConnections(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.MAX_JAM_CONNECTIONS);
  return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : DEFAULT_MAX_JAM_CONNECTIONS;
}

/**
 * Safely parse the request path/query without trusting the client-supplied
 * Host header (a malformed Host header like `bad:host:port` otherwise throws
 * ERR_INVALID_URL and crashes the process during WS upgrade).
 */
export function parseWsRequestUrl(req: Pick<IncomingMessage, 'url'>): URL | null {
  try {
    return new URL(req.url || '/', 'http://localhost');
  } catch {
    return null;
  }
}

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '').toLowerCase();
}

/**
 * Enforce WebSocket Origin checks against ALLOWED_ORIGIN (matching HTTP CORS).
 * Non-browser clients that omit the Origin header are allowed; browser clients
 * sending a cross-origin Origin header not in the allowlist are rejected.
 */
export function isAllowedWsOrigin(
  originHeader: string | string[] | undefined,
  allowedOriginEnv: string | undefined = process.env.ALLOWED_ORIGIN,
): boolean {
  const rawOrigin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  if (!rawOrigin || rawOrigin.trim() === '') return true;
  const normalized = normalizeOrigin(rawOrigin);
  const configured = (allowedOriginEnv || 'http://localhost:4321')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);
  return configured.includes(normalized);
}

/** Simple per-connection fixed-window message rate limiter for WS endpoints. */
export function createWsRateLimiter(maxMessages = 120, windowMs = 10_000): () => boolean {
  let windowStart = Date.now();
  let count = 0;
  return () => {
    const now = Date.now();
    if (now - windowStart >= windowMs) {
      windowStart = now;
      count = 0;
    }
    count++;
    return count <= maxMessages;
  };
}
