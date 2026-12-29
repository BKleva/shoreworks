// Writes a listing's search keywords from its details. Signed-in owners only; the page falls back to basic keywords if this fails.
import { getStore } from '../lib/blobs.mjs';
import { json, sameSite, signedIn, underDaily } from '../lib/owner.mjs';
import { writeKeywords } from '../lib/keywords.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!sameSite(req)) return json(403, { error: 'Not allowed' });
  try {
    if (!(await signedIn(req))) return json(401, { error: 'Please sign in.' });
    let b; try { b = JSON.parse((await req.text()).slice(0, 8000)); } catch { return json(400, { error: 'Invalid request' }); }
    if (!b?.bname) return json(400, { error: 'Missing business name' });
    if (!(await underDaily(getStore({ name: 'ai-search', consistency: 'strong' }), 'keywords', 100))) return json(429, { error: 'Daily limit reached.' });
    return json(200, { tags: await writeKeywords(b) });
  } catch (e) { console.error('keywords', e.status || '', e.message); return json(502, { error: 'Could not write keywords.' }); }
};

export const config = { path: '/api/keywords', rateLimit: { windowLimit: 6, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
