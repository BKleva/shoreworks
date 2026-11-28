// Shoreworks Portal request check. Copy this file into a client site's functions folder.
// The site's admin endpoints accept ONLY requests signed by the portal with this site's PORTAL_KEY
// (a long random secret set in the site's Netlify environment and in the portal's as PORTAL_KEY_<CLIENT>).
// There is no login on the site itself any more: people sign in at the portal (password + authenticator).
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const PORTAL_URL = 'https://shoreworks-portal.netlify.app';
const WINDOW_MS = 60 * 1000;
const seen = new Map(); // nonces seen by this function instance (requests are also only valid for 60 s)
const checked = new WeakMap(); // a request checked twice (e.g. a step-up check) isn't a replay

function same(a, b) {
  const x = Buffer.from(String(a ?? ''), 'utf8');
  const y = Buffer.from(String(b ?? ''), 'utf8');
  if (x.length !== y.length) { timingSafeEqual(x, x); return false; }
  return timingSafeEqual(x, y);
}

function key() {
  const k = process.env.PORTAL_KEY || '';
  if (k.length >= 32) return k;
  if (process.env.NETLIFY_DEV === 'true') return 'local-dev-portal-key-not-for-production-use-000000';
  return null;
}

// Returns { username, name, role, stepUpAt } for a valid portal request, otherwise null.
// Reads the body from a clone, so the handler can still read req afterwards.
export async function verifyPortal(req) {
  if (checked.has(req)) return checked.get(req);
  const out = await check(req);
  checked.set(req, out);
  return out;
}

async function check(req) {
  try {
    const k = key();
    if (!k) return null;
    const h = (n) => req.headers.get(n) || '';
    const ts = h('x-portal-ts'), nonce = h('x-portal-nonce'), who = h('x-portal-user'), sig = h('x-portal-sig');
    if (!/^\d{13}$/.test(ts) || !/^[A-Za-z0-9_-]{16,40}$/.test(nonce) || !who || who.length > 600 || !/^[0-9a-f]{64}$/.test(sig)) return null;
    const now = Date.now();
    if (Math.abs(now - Number(ts)) > WINDOW_MS) return null;
    const method = req.method.toUpperCase();
    const body = ['GET', 'HEAD'].includes(method) ? Buffer.alloc(0) : Buffer.from(await req.clone().arrayBuffer());
    const u = new URL(req.url);
    const canonical = ['v1', ts, nonce, method, u.pathname + u.search, createHash('sha256').update(body).digest('hex'), who].join('\n');
    if (!same(createHmac('sha256', k).update(canonical).digest('hex'), sig)) return null;
    for (const [n, t] of seen) if (now - t > WINDOW_MS * 2) seen.delete(n);
    if (seen.has(nonce)) return null;
    seen.set(nonce, now);
    const p = JSON.parse(Buffer.from(who, 'base64url').toString('utf8'));
    if (!p || typeof p.u !== 'string') return null;
    return { username: p.u.slice(0, 40), name: String(p.n || p.u).slice(0, 60), role: p.r === 'owner' ? 'owner' : 'client', stepUpAt: Number(p.su) || 0 };
  } catch {
    return null;
  }
}
