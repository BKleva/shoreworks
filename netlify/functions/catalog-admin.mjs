// Catalog admin API. Only the Shoreworks Portal can call it: every request must carry the portal's signature
// (people sign in there with a password and an authenticator app). There is no login for this on the site itself.
//
// Environment (secret): PORTAL_KEY, shared with the portal, and CATALOG_SUPABASE_KEY, the service/secret key of the
// catalog's own Supabase project. SUPABASE_SERVICE_ROLE_KEY on this site belongs to a different project (reviews).
import { verifyPortal } from '../lib/portal-auth.mjs';

export const config = { path: '/api/catalog-admin' };

const DB = (process.env.CATALOG_SUPABASE_URL || 'https://gjhkjtmnpckcpnnnqtbx.supabase.co').replace(/\/$/, '');
const BUCKET = 'listing-photos';
const PUBLIC = `${DB}/storage/v1/object/public/${BUCKET}/`;
const STEP_UP_MS = 10 * 60 * 1000;
const MAX_IMAGE = 5 * 1024 * 1024;
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg' };

class Fail extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }
const reply = (status, data) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

/* ---------- database + storage ---------- */
function auth() {
  const k = process.env.CATALOG_SUPABASE_KEY || '';
  if (k.length < 20) throw new Fail(503, 'The catalog database key isn’t set up yet (CATALOG_SUPABASE_KEY).', { setup: true });
  // older service_role keys are JWTs and also go in Authorization; newer sb_secret_ keys must not
  return k.startsWith('eyJ') ? { apikey: k, authorization: `Bearer ${k}` } : { apikey: k };
}
async function rest(path, { method = 'GET', body } = {}) {
  const r = await fetch(`${DB}/rest/v1/${path}`, {
    method, signal: AbortSignal.timeout(12_000),
    headers: { ...auth(), 'content-type': 'application/json', prefer: 'return=representation' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) { console.error('catalog db', method, path.split('?')[0], r.status, text.slice(0, 300)); throw new Fail(502, r.status === 401 ? 'The catalog database refused the key.' : 'The catalog database didn’t accept that change.'); }
  return text ? JSON.parse(text) : [];
}
async function store(id, slot, bytes, type) {
  const path = `listing-${id}/${Date.now()}-${slot}.${EXT[type]}`;
  const r = await fetch(`${DB}/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST', headers: { ...auth(), 'content-type': type, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' }, body: bytes, signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) { console.error('catalog storage', r.status, (await r.text()).slice(0, 300)); throw new Fail(502, 'The image couldn’t be saved.'); }
  return PUBLIC + path;
}

/* ---------- images: always our own copy, never a link to Google or someone else's site ---------- */
// The type comes from the file itself, not from what the sender claims.
function sniff(b) {
  const s = b.subarray(0, 16).toString('latin1');
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (s.startsWith('\x89PNG')) return 'image/png';
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'image/webp';
  if (s.startsWith('GIF8')) return 'image/gif';
  if (s.slice(4, 12) === 'ftypavif') return 'image/avif';
  return null;
}
async function ownCopy(id, slot, v) {
  const url = String(v ?? '').trim();
  if (!url || url.startsWith(PUBLIC)) return url;
  let bytes;
  if (url.startsWith('data:image/')) {
    bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  } else {
    let u; try { u = new URL(url); } catch { throw new Fail(400, 'That image link isn’t a valid address. Upload the image instead.'); }
    if (u.protocol !== 'https:' || !/\.[a-z]{2,}$/i.test(u.hostname) || u.port || u.username) throw new Fail(400, 'That image link can’t be used. Upload the image instead.');
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'Mozilla/5.0', accept: 'image/*' } });
      if (!r.ok || Number(r.headers.get('content-length') || 0) > MAX_IMAGE) throw new Error(String(r.status));
      bytes = Buffer.from(await r.arrayBuffer());
    } catch { throw new Fail(400, `Couldn’t copy the image from ${u.hostname}. Take a screenshot and upload that instead.`); }
  }
  const type = sniff(bytes);
  if (!type || bytes.length > MAX_IMAGE) throw new Fail(400, 'That isn’t an image we can use. Upload a JPG, PNG or WebP under 5 MB.');
  return store(id, slot, bytes, type);
}

/* ---------- fields ---------- */
const text = (max) => (v) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/g, '').trim().slice(0, max);
const oneOf = (...list) => (v, k) => { if (!list.includes(v)) throw new Fail(400, `Pick a valid ${k}.`); return v; };
const link = (v) => {
  const s = text(600)(v).replace(/["'`\s]/g, (c) => encodeURIComponent(c));
  if (!s) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:\/\//i.test(s)) throw new Fail(400, 'Links need to start with https://');
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const FIELDS = {
  bname: text(120), town: text(80), address: text(200), service: text(100), tagline: text(600), description: text(6000), hours: text(300),
  fname: text(60), lname: text(60), phone: text(40), email: text(160), search_tags: text(500),
  county: oneOf('Atlantic County', 'Cape May County'),
  cat: oneOf('dining', 'home', 'fitness', 'retail', 'auto', 'beauty', 'services'),
  plan: oneOf('featured', 'spotlight'), status: oneOf('active', 'pending', 'hidden'),
  website: link, instagram: link, facebook: link, tiktok: link, order_url: link, reserve_url: link, member_url: link, doordash: link, ubereats: link, toast: link,
  multi_loc: (v) => v === true,
  linked_to: (v) => (/^\d{1,16}$/.test(String(v ?? '')) ? Number(v) : null),
  highlights: (v) => list(v, 3).map((h) => ({ icon: /^ti-[a-z0-9-]{1,40}$/.test(h?.icon) ? h.icon : 'ti-star', title: text(120)(h?.title), text: text(600)(h?.text) })).filter((h) => h.title || h.text),
  extra_locations: (v) => list(v, 12).map((l) => ({ label: text(80)(l?.label), address: text(200)(l?.address), phone: text(40)(l?.phone), order_url: link(l?.order_url) })).filter((l) => l.address || l.phone || l.order_url),
};
async function cleanFields(id, input) {
  const out = {};
  for (const [k, fn] of Object.entries(FIELDS)) if (Object.hasOwn(input, k)) out[k] = fn(input[k], k);
  if ('bname' in out && !out.bname) throw new Fail(400, 'The business needs a name.');
  if ('town' in out && !out.town) throw new Fail(400, 'The business needs a town.');
  if (Object.hasOwn(input, 'logo')) out.logo = await ownCopy(id, 'logo', input.logo);
  if (Object.hasOwn(input, 'photos')) out.photos = await Promise.all([0, 1, 2].map((i) => ownCopy(id, i, input.photos?.[i])));
  return out;
}
const theId = (v) => { if (!/^\d{1,16}$/.test(String(v ?? ''))) throw new Fail(400, 'Unknown listing.'); return Number(v); };
const one = (rows) => { if (!rows.length) throw new Fail(404, 'That listing no longer exists.'); return rows[0]; };

/* ---------- actions ---------- */
const ACTIONS = {
  async get() {
    const [listings, requests] = await Promise.all([
      rest('listings?select=*&order=id'),
      rest('ownership_requests?select=*&status=eq.pending&order=created_at.desc'),
    ]);
    return { listings, requests };
  },
  async save(b) {
    const id = theId(b.id);
    const fields = await cleanFields(id, b.fields || {});
    if (!Object.keys(fields).length) throw new Fail(400, 'Nothing to save.');
    return { listing: one(await rest(`listings?id=eq.${id}`, { method: 'PATCH', body: fields })) };
  },
  async create(b) {
    const id = Date.now();
    const f = b.fields || {};
    const fields = await cleanFields(id, { ...f, bname: f.bname ?? '', town: f.town ?? '', county: f.county, cat: f.cat, plan: f.plan, status: f.status });
    const submitted = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
    return { listing: (await rest('listings', { method: 'POST', body: { ...fields, id, billing: 'comp', price: 0, submitted } }))[0] };
  },
  async delete(b, who) {
    if (Date.now() - who.stepUpAt > STEP_UP_MS) throw new Fail(403, 'Confirm with your authenticator code first.', { stepUp: true });
    return { deleted: one(await rest(`listings?id=eq.${theId(b.id)}`, { method: 'DELETE' })).id };
  },
  async request(b) {
    const id = theId(b.id);
    const [r] = await rest(`ownership_requests?id=eq.${id}&status=eq.pending&select=*`);
    if (!r) throw new Fail(404, 'That request has already been handled.');
    if (b.approve === true) {
      const l = one(await rest(`listings?id=eq.${theId(r.listing_id)}&select=id,owner_id`));
      if (l.owner_id && l.owner_id !== r.user_id) throw new Fail(409, 'Someone else already owns that listing.');
      await rest(`listings?id=eq.${l.id}`, { method: 'PATCH', body: { owner_id: r.user_id } });
    }
    await rest(`ownership_requests?id=eq.${id}`, { method: 'PATCH', body: { status: b.approve === true ? 'approved' : 'denied' } });
    return { ok: true };
  },
};

export default async (req) => {
  const who = await verifyPortal(req);
  if (!who || who.role !== 'owner') return reply(404, { error: 'Not found.' });
  if (req.method !== 'POST') return reply(405, { error: 'POST only.' });
  try {
    const url = new URL(req.url);
    if (url.searchParams.has('upload')) {
      const id = theId(url.searchParams.get('upload'));
      const slot = /^(logo|[0-2])$/.test(url.searchParams.get('slot')) ? url.searchParams.get('slot') : 'photo';
      const bytes = Buffer.from(await req.arrayBuffer());
      const type = sniff(bytes);
      if (!type || bytes.length > MAX_IMAGE) throw new Fail(400, 'Upload a JPG, PNG or WebP under 5 MB.');
      return reply(200, { url: await store(id, slot, bytes, type) });
    }
    let b; try { b = await req.json(); } catch { throw new Fail(400, 'Bad request.'); }
    if (!Object.hasOwn(ACTIONS, b?.action)) throw new Fail(400, 'Unknown action.');
    return reply(200, await ACTIONS[b.action](b, who));
  } catch (e) {
    if (e instanceof Fail) return reply(e.status, { error: e.message, ...e.extra });
    console.error('catalog-admin', e);
    return reply(500, { error: 'Something went wrong. Please try again.' });
  }
};
