// Shared checks for the tools signed-in business owners use (logo upload, keyword writer).
const SUPABASE_URL = 'https://gjhkjtmnpckcpnnnqtbx.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdqaGtqdG1ucGNrY3Bubm5xdGJ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk5OTc2OTMsImV4cCI6MjA5NTU3MzY5M30.iukNPG3C1hvY6WeLrXta898i5OVNN50A48BbfWej4v8'; // public key

export const json = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

export function sameSite(req) {
  try { return new URL(req.headers.get('origin')).host === new URL(req.url).host; } catch { return false; }
}

// The signed-in user behind the request's access token, or null. Supabase checks the token.
export async function signedIn(req) {
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth)) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, authorization: auth }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const user = await r.json();
  return user?.id ? user : null;
}

// True while a counter is under its limit for today (New Jersey time).
export async function underDaily(store, name, limit) {
  const key = `${name}-${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())}`;
  const n = Number(await store.get(key)) || 0;
  if (n >= limit) return false;
  await store.set(key, String(n + 1));
  return true;
}
