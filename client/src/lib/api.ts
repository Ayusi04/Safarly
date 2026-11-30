import type { ApiResponse } from '@shared/types';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]']);

// A loopback base URL (injected by local dev tooling) is unreachable from a remote
// browser such as a hosted preview, so fall back to same-origin requests, which the
// /api rewrite routes to the server service.
function resolveApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  try {
    const target = new URL(raw);
    const pageIsLoopback = LOOPBACK_HOSTS.has(window.location.hostname);
    if (LOOPBACK_HOSTS.has(target.hostname) && !pageIsLoopback) return '';
    if (target.origin === window.location.origin) return '';
    return raw;
  } catch {
    return raw;
  }
}

const API_BASE_URL = resolveApiBaseUrl();

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number;
}

/**
 * Lightweight API fetch wrapper.
 * Automatically prefixes VITE_API_BASE_URL (empty in same-origin/proxy mode),
 * enforces a request timeout, detects non-JSON/HTML fallbacks, and parses
 * our standard { success, data, error } JSON envelope.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { headers, timeoutMs = 30_000, signal: externalSignal, ...fetchOptions } = options;

  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError(
        'The server took too long to respond. Please try again.',
        504,
        'REQUEST_TIMEOUT',
      );
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Network error while contacting server.',
      0,
      'NETWORK_ERROR',
    );
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', forwardAbort);
    }
  }

  const rawText = await response.text();
  const contentType = response.headers.get('content-type') || '';
  const looksLikeHtml =
    contentType.includes('text/html') || /^\s*</.test(rawText);

  if (looksLikeHtml) {
    throw new ApiError(
      response.ok
        ? 'API endpoint returned an unexpected HTML page instead of JSON. Verify the backend server is handling /api routes.'
        : `Server returned an unexpected response (HTTP ${response.status}).`,
      response.status,
      'INVALID_RESPONSE',
    );
  }

  let body: ApiResponse<T> | null = null;
  if (rawText.trim()) {
    try {
      body = JSON.parse(rawText) as ApiResponse<T>;
    } catch {
      throw new ApiError(
        response.ok
          ? 'Received a malformed JSON response from the server.'
          : `Request failed with status ${response.status}.`,
        response.status,
        'INVALID_RESPONSE',
      );
    }
  }

  const errorMessage =
    typeof body?.error === 'string'
      ? body.error
      : typeof body?.error === 'object' && body?.error?.message
        ? body.error.message
        : `Request failed with status ${response.status}`;

  const errorCode =
    typeof body?.code === 'string'
      ? body.code
      : typeof body?.error === 'object' && body?.error?.code
        ? body.error.code
        : 'REQUEST_FAILED';

  if (!response.ok || !body?.success || body.data === undefined) {
    throw new ApiError(errorMessage, response.status, errorCode);
  }

  return body.data;
}
