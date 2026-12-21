// src/shared/api/apiRequest.ts
// S-06: einheitlicher API-Transport.
//
// Eine Stelle für fetch, Cookies und Fehlermodell – getrennt von der
// Fehleranzeige (ApiErrorAlert) und vom Render-Fallback (ErrorBoundary):
// - Fehler sind ApiError mit HTTP-Status + i18n-Key (kein Rohtext).
// - Key-Priorität: Body (error/message) → fallbackKey → Status-Default.
// - Netzwerkfehler → status 0 + 'api.error.network'.
// - 200 mit kaputtem JSON → 'api.error.server'.
import { API_URL } from './env';

export const SESSION_UNAUTHORIZED_EVENT = 'session-unauthorized';
export type UnauthorizedRoute = { route: string; historyKey: string | undefined };

/** Einheitlicher API-Fehler: Status + i18n-Key statt Rohtext. */
export class ApiError extends Error {
  readonly status: number;
  readonly messageKey: string;

  constructor(status: number, messageKey: string) {
    // message = Key, damit bestehende t(err.message)-Aufrufe weiter funktionieren.
    super(messageKey);
    this.name = 'ApiError';
    this.status = status;
    this.messageKey = messageKey;
  }
}

export interface ApiRequestOptions extends RequestInit {
  /** i18n-Key, wenn die Response selbst keinen Fehler-Key liefert. */
  fallbackKey?: string;
  responseType?: 'json' | 'blob';
}

/** Absolute URL oder Pfad relativ zur API-Basis. */
function resolveUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  return `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** Liest den i18n-Key aus {error} bzw. {message} einer Fehlerantwort. */
function errorKeyFromBody(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) {
    return undefined;
  }

  const { error, message } = data as { error?: unknown; message?: unknown };

  if (typeof error === 'string' && error !== '') {
    return error;
  }
  if (typeof message === 'string' && message !== '') {
    return message;
  }

  return undefined;
}

/** Letzte Eskalationsstufe, wenn Body und fallbackKey keinen Key liefern. */
function defaultKeyForStatus(status: number): string {
  if (status === 401 || status === 403) {
    return 'api.error.token_required';
  }

  return 'api.error.server';
}

/**
 * Führt einen API-Abruf aus und wirft bei jedem Fehler einen ApiError.
 *
 * @param path Pfad (z. B. '/me') oder absolute URL
 * @param init Request-Init; `fallbackKey` liefert den i18n-Key, falls die
 *   Response keinen eigenen Fehler-Key enthält
 */
export async function apiRequest<T>(path: string, init: ApiRequestOptions = {}): Promise<T> {
  const { fallbackKey, responseType = 'json', ...requestInit } = init;
  // Attribute a response to the route that initiated it, not a later navigation.
  const requestRoute: UnauthorizedRoute = {
    route: window.location.pathname + window.location.search,
    historyKey: window.history.state?.key,
  };

  let response: Response;

  try {
    response = await fetch(resolveUrl(path), { credentials: 'include', ...requestInit });
  } catch {
    // DNS/Offline/Timeout – es gab nie eine HTTP-Antwort.
    throw new ApiError(0, 'api.error.network');
  }

  if (response.ok && responseType === 'blob') {
    return (await response.blob()) as T;
  }

  const text = await response.text();

  let data: unknown;
  let parsable = true;

  try {
    data = text === '' ? undefined : JSON.parse(text);
  } catch {
    parsable = false;
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      new URL(resolveUrl(path), window.location.origin).origin ===
        new URL(API_URL || '/', window.location.origin).origin
    ) {
      window.dispatchEvent(new CustomEvent(SESSION_UNAUTHORIZED_EVENT, { detail: requestRoute }));
    }
    throw new ApiError(
      response.status,
      errorKeyFromBody(data) ?? fallbackKey ?? defaultKeyForStatus(response.status)
    );
  }

  if (!parsable) {
    // Status 200, aber die Antwort ist kein JSON (Proxy-/HTML-Fehlerseite).
    throw new ApiError(response.status, 'api.error.server');
  }

  return data as T;
}
