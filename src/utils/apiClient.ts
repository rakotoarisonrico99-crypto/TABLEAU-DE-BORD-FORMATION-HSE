export interface AuthSessionState {
  authenticated: boolean;
  operatorName?: string;
  expiresAt?: number;
  token?: string;
}

const LEGACY_SESSION_FALLBACK_KEY = 'hse_yas_session_fallback_token';

// Keep fallback Bearer token strictly in JS memory (persistent session relies on HttpOnly cookie)
let inMemorySessionToken: string | null = null;

function clearLegacyStoredToken(): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(LEGACY_SESSION_FALLBACK_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

clearLegacyStoredToken();

export function getSessionAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (inMemorySessionToken) {
    headers.Authorization = `Bearer ${inMemorySessionToken}`;
  }
  return headers;
}

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

function formatHttpFallbackError(status: number): string {
  if (status === 403) {
    return 'Accès temporairement bloqué par le proxy (HTTP 403). Actualisez la page puis réessayez.';
  }
  if (status === 404) {
    return 'Service d’authentification momentanément indisponible (HTTP 404). Patientez quelques secondes puis réessayez.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return `Serveur en cours de démarrage (HTTP ${status}). Réessayez dans un instant.`;
  }
  return `Erreur HTTP ${status}`;
}

export async function apiFetch<T = unknown>(
  input: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  if (inMemorySessionToken && !headers.has('Authorization') && !input.includes('/api/certificates/verify')) {
    headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
  }

  const executeFetch = async () =>
    fetch(input, {
      ...init,
      headers,
      credentials: 'include',
    });

  let response: Response;
  const method = (init.method || 'GET').toUpperCase();
  const canAutoRetry = method === 'GET' || input === '/api/auth/login';

  try {
    response = await executeFetch();
    if (canAutoRetry && (response.status === 502 || response.status === 503 || response.status === 504)) {
      await new Promise((resolve) => setTimeout(resolve, 450));
      response = await executeFetch();
    }
  } catch (networkErr) {
    if (!canAutoRetry) {
      throw networkErr;
    }
    await new Promise((resolve) => setTimeout(resolve, 450));
    response = await executeFetch();
  }

  if (response.status === 401 && !input.includes('/api/auth/') && !input.includes('/api/certificates/verify')) {
    inMemorySessionToken = null;
    if (unauthorizedHandler) {
      unauthorizedHandler();
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : await response.text().catch(() => '');

  if (!response.ok) {
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null) || formatHttpFallbackError(response.status);
    throw new Error(message);
  }

  return data as T;
}

export async function fetchSessionState(): Promise<AuthSessionState> {
  return apiFetch<AuthSessionState>('/api/auth/session', { method: 'GET' });
}

export async function loginWithPasscode(
  password: string,
  operatorName?: string,
  rememberMe: boolean = true,
): Promise<AuthSessionState> {
  const session = await apiFetch<AuthSessionState>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password, operatorName, rememberMe }),
  });
  if (session.authenticated && session.token) {
    inMemorySessionToken = session.token;
  }
  return session;
}

export async function logoutSession(): Promise<void> {
  inMemorySessionToken = null;
  clearLegacyStoredToken();
  await apiFetch('/api/auth/logout', { method: 'POST' });
}
