// Business logos and Spotlight photos: signed-in owners upload one (POST), anyone can view it (GET /api/logo/<id>).
import { getStore } from '../lib/blobs.mjs';
import { json, sameSite, signedIn, underDaily } from '../lib/owner.mjs';
import { MAX, imageType, saveLogo, readLogo } from '../lib/logos.mjs';

export default async (req, context) => {
  if (req.method === 'GET') {
    const logo = context.params.id && await readLogo(context.params.id);
    if (!logo) return json(404, { error: 'Not found' });
    return new Response(logo.data, { headers: { 'content-type': logo.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
  }
  if (req.method !== 'POST' || context.params.id) return json(405, { error: 'Not allowed' });
  if (!sameSite(req)) return json(403, { error: 'Not allowed' });
  try {
    const user = await signedIn(req);
    if (!user) return json(401, { error: 'Please sign in again to upload your image.' });
    if (Number(req.headers.get('content-length')) > MAX) return json(413, { error: 'That image is too large.' });
    const buf = await req.arrayBuffer();
    if (buf.byteLength > MAX) return json(413, { error: 'That image is too large.' });
    const type = imageType(new Uint8Array(buf));
    if (!type) return json(415, { error: 'Please use a PNG, JPG or WebP image.' });
    if (!(await underDaily(getStore({ name: 'ai-search', consistency: 'strong' }), `logo-${user.id}`, 40))) return json(429, { error: 'That’s a lot of uploads for one day. Please try again tomorrow.' });
    return json(200, { url: `${new URL(req.url).origin}/api/logo/${await saveLogo(buf, type, user.id)}` });
  } catch (e) { console.error('logo', e.message); return json(502, { error: 'The image couldn’t be saved. Please try again.' }); }
};

export const config = { path: ['/api/logo', '/api/logo/:id'], rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
