export interface AuthSessionState {
  authenticated: boolean;
  operatorName?: string;
  expiresAt?: number;
  token?: string;
}

const SESSION_FALLBACK_KEY = 'hse_yas_session_fallback_token';

function getStoredFallbackToken(): string | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(SESSION_FALLBACK_KEY) : null;
  } catch {
    return null;
  }
}

function setStoredFallbackToken(token: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (token) {
      window.sessionStorage.setItem(SESSION_FALLBACK_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_FALLBACK_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export async function apiFetch<T = unknown>(
  input: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const fallbackToken = getStoredFallbackToken();
  if (fallbackToken && !headers.has('Authorization') && !input.includes('/api/certificates/verify')) {
    headers.set('Authorization', `Bearer ${fallbackToken}`);
  }

  const response = await fetch(input, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && !input.includes('/api/auth/') && !input.includes('/api/certificates/verify')) {
    setStoredFallbackToken(null);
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
        : null) || `Erreur HTTP ${response.status}`;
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
): Promise<AuthSessionState> {
  const session = await apiFetch<AuthSessionState>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password, operatorName }),
  });
  if (session.authenticated && session.token) {
    setStoredFallbackToken(session.token);
  }
  return session;
}

export async function logoutSession(): Promise<void> {
  setStoredFallbackToken(null);
  await apiFetch('/api/auth/logout', { method: 'POST' });
}
