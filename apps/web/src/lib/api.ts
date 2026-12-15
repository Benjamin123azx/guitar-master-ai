/** Klient för backend. Appen fungerar helt utan server; med konto synkas pass och topplistan blir tillgänglig. */
const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
let token: string | null = localStorage.getItem('gma-token');
export const hasAccount = () => !!token;
export function setToken(t: string | null) { token = t; if (t) localStorage.setItem('gma-token', t); else localStorage.removeItem('gma-token') }

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(BASE + '/api' + path, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: { ...(opts.body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && token) setToken(null);
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Fel ${res.status}`);
  return data as T;
}
