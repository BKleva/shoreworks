// Finds the AI credentials, and works around copies of a function that Netlify starts without them.
// Such a copy never recovers, and quick retries land on it again. While it is busy waiting, though, a request it makes
// to its own address goes to a different copy, so it hands the search on instead of failing.
const HOP = 'x-sw-hop', GEO = 'x-sw-geo', MAX_HOPS = 4;

// Options for new Anthropic(), or null when this copy has no credentials at all.
// Netlify sometimes sets only its general NETLIFY_AI_GATEWAY_* pair and leaves out the ANTHROPIC_* one. Both lead to the same address.
export function aiOptions(env = process.env) {
  if (env.ANTHROPIC_API_KEY) return {}; // set by Netlify's AI Gateway, or our own key
  const url = env.NETLIFY_AI_GATEWAY_BASE_URL || env.NETLIFY_AI_GATEWAY_URL;
  return env.NETLIFY_AI_GATEWAY_KEY && url ? { apiKey: env.NETLIFY_AI_GATEWAY_KEY, baseURL: url.replace(/\/$/, '') } : null;
}

export const hops = (req) => Number(req.headers.get(HOP)) || 0;

// The visitor's rough location. A handed-on request comes from our own server, so it carries the original along.
export function geoOf(req, context) {
  if (!hops(req)) return context?.geo;
  try { return JSON.parse(decodeURIComponent(req.headers.get(GEO) || 'null')) || undefined; } catch { return undefined; }
}

export async function handOn(req, raw, context) {
  const hop = hops(req);
  const failed = () => Response.json({ error: 'The AI is not available right now.' }, { status: 503, headers: { 'cache-control': 'no-store' } });
  console.warn(`no AI credentials in this copy, hop ${hop}`);
  if (hop >= MAX_HOPS) return failed();
  const g = geoOf(req, context);
  const headers = { 'content-type': 'application/json', origin: req.headers.get('origin'), [HOP]: String(hop + 1),
    [GEO]: encodeURIComponent(JSON.stringify(g ? { latitude: g.latitude, longitude: g.longitude, city: g.city } : null)) };
  const auth = req.headers.get('authorization');
  if (auth) headers.authorization = auth;
  try {
    const r = await fetch(req.url, { method: 'POST', headers, body: raw });
    const type = r.headers.get('content-type') || '';
    if (!r.ok && !type.includes('json')) return failed(); // e.g. a rate limit page
    return new Response(r.body, { status: r.status, headers: { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  } catch (e) { console.error('hand on', e.message); return failed(); }
}
