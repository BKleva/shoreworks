import { getStore } from './blobs.mjs';
export const MAX = 2 * 1024 * 1024;
const store = () => getStore({ name: 'listing-logos', consistency: 'strong' });

// Trust the bytes, not the file name. SVG is left out because it can carry scripts.
export function imageType(u8) {
  const s = (a, b) => String.fromCharCode(...u8.subarray(a, b));
  if (s(1, 4) === 'PNG' && u8[0] === 0x89) return 'image/png';
  if (u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return 'image/jpeg';
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') return 'image/webp';
  return null;
}
export async function saveLogo(buf, type, owner) {
  const id = `${crypto.randomUUID()}.${type.split('/')[1]}`;
  await store().set(id, buf, { metadata: { type, owner } });
  return id;
}
export async function readLogo(id) {
  if (!/^[0-9a-f-]{36}\.(png|jpeg|webp)$/.test(id)) return null;
  const data = await store().get(id, { type: 'arrayBuffer' });
  return data && { data, type: `image/${id.split('.')[1]}` };
}
