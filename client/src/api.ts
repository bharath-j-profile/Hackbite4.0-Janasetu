export type AppUser = {
  id: string;
  name: string;
  email: string;
  role: 'CITIZEN' | 'GOVERNMENT';
  department: string | null;
  preferredLanguage: 'en' | 'hi' | 'kn';
};

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

async function csrfToken(): Promise<string> {
  const response = await fetch('/api/csrf', { credentials: 'same-origin' });
  if (!response.ok) throw new ApiError('network', response.status);
  const data = (await response.json()) as { token: string };
  return data.token;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('X-CSRF-Token', await csrfToken());
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { ...options, method, headers, credentials: 'same-origin' });
  } catch {
    throw new ApiError('network', 0);
  }
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new ApiError(data.error ?? 'generic', response.status);
  return data as T;
}

export const jsonBody = (value: unknown) => JSON.stringify(value);
