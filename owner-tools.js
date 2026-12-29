/* Logo picker and keyword writer, shared by the sign-up form (index.html) and My Listing (dashboard.html). */
const OwnerTools = (() => {
  // Shrinks a chosen image (600px for logos, larger for photos), which also strips photo location data.
  async function shrink(file, max = 600) {
    if (!/^image\/(png|jpe?g|webp|heic|heif|gif|avif)$/i.test(file.type)) throw new Error('Please choose a PNG, JPG or WebP image.');
    if (file.size > 25e6) throw new Error('That image is over 25 MB. Please choose a smaller one.');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url;
      try { await img.decode(); } catch { throw new Error('This browser can’t open that image. Please try a PNG or JPG.'); }
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, c.width, c.height);
      const save = (type, q) => new Promise(r => c.toBlob(r, type, q));
      let blob = await save('image/webp', max > 600 ? .84 : .9); // Safari hands back a PNG here: fine for logos, too big for photos
      if (max > 600 && blob?.type === 'image/png') {
        g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        blob = await save('image/jpeg', .84);
      }
      if (!blob) throw new Error('That image couldn’t be read. Please try another.');
      return blob;
    } finally { URL.revokeObjectURL(url); }
  }

  async function send(token, blob) {
    const r = await fetch('/api/logo', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: blob });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.url) throw new Error(d.error || 'The image couldn’t be uploaded. Please try again.');
    return d.url;
  }

  // Spotlight page photos: three spots, the first shown largest. Nothing changes on the listing until .upload(token), which returns the addresses in order.
  function photoPicker(box, spots = 3) {
    let items = []; // { url } for saved photos, { blob, view } for new ones
    let err = '';
    const forget = it => it?.view && URL.revokeObjectURL(it.view);
    const btn = (label, fn, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ph-act ' + cls; b.textContent = label; b.addEventListener('click', fn); return b; };
    async function take(files, at) {
      err = '';
      for (const f of files) {
        if (at >= Math.max(spots, items.length)) { err = `Your page has room for ${spots} photos. Change or remove one to add another.`; break; }
        try { const blob = await shrink(f, 1600); forget(items[at]); items[at] = { blob, view: URL.createObjectURL(blob) }; at++; } catch (e) { err = e.message; }
      }
      items = items.filter(Boolean);
      draw();
    }
    function chooser(at, label, many) {
      const l = document.createElement('label'); l.className = 'ph-act'; l.append(label);
      const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = many;
      i.addEventListener('change', () => take([...i.files], at)); l.append(i); return l;
    }
    function draw() {
      box.replaceChildren();
      for (let n = 0; n < Math.max(spots, items.length); n++) {
        const it = items[n], spot = document.createElement('div'); spot.className = 'ph-spot' + (it ? '' : ' empty');
        const pic = document.createElement('div'); pic.className = 'ph-pic';
        if (it) { const im = document.createElement('img'); im.src = it.view || it.url; im.alt = `Photo ${n + 1}`; pic.append(im); } else pic.innerHTML = '<i class="ti ti-photo-plus"></i>';
        if (n === 0) { const t = document.createElement('span'); t.className = 'ph-tag'; t.textContent = 'Main photo'; pic.append(t); }
        const acts = document.createElement('div'); acts.className = 'ph-acts';
        if (it) {
          acts.append(chooser(n, 'Change', false));
          if (n) acts.append(btn('Make main', () => { items.unshift(items.splice(n, 1)[0]); draw(); }));
          acts.append(btn('Remove', () => { forget(items.splice(n, 1)[0]); err = ''; draw(); }, 'rm'));
        } else acts.append(chooser(items.length, 'Add photo', true));
        spot.append(pic, acts);
        spot.addEventListener('dragover', e => { e.preventDefault(); spot.classList.add('over'); });
        spot.addEventListener('dragleave', () => spot.classList.remove('over'));
        spot.addEventListener('drop', e => { e.preventDefault(); spot.classList.remove('over'); take([...e.dataTransfer.files], it ? n : items.length); });
        box.append(spot);
      }
      const p = document.createElement('p'); p.className = 'lp-err ph-err'; p.setAttribute('role', 'alert'); p.textContent = err; box.append(p);
    }
    return {
      set(urls) { items.forEach(forget); items = (urls || []).filter(Boolean).map(url => ({ url })); err = ''; draw(); },
      async upload(token) {
        await Promise.all(items.map(async it => { if (it.blob) { it.url = await send(token, it.blob); it.blob = null; } })); // finished ones aren't sent again on a retry
        return items.map(it => it.url);
      }
    };
  }

  // Turns <div class="logo-pick" id="x"> into a picker. .upload(token) returns the saved address, or the current one if unchanged.
  function logoPicker(box) {
    let blob = null, current = '', preview = '';
    box.innerHTML = `<div class="lp-img"><i class="ti ti-photo-up"></i></div><div class="lp-side"><label class="lp-btn"><input type="file" accept="image/*"><span>Upload logo</span></label> <button type="button" class="lp-x" hidden>Remove</button><p class="lp-note">PNG or JPG. A square logo looks best.</p><p class="lp-err" role="alert"></p></div>`;
    const $ = s => box.querySelector(s), input = $('input');
    function draw() {
      if (preview) { URL.revokeObjectURL(preview); preview = ''; }
      const src = blob ? (preview = URL.createObjectURL(blob)) : current;
      $('.lp-img').innerHTML = src ? '<img alt="Your logo">' : '<i class="ti ti-photo-up"></i>';
      if (src) $('.lp-img img').src = src;
      $('.lp-btn span').textContent = src ? 'Change logo' : 'Upload logo';
      $('.lp-x').hidden = !src;
    }
    async function take(file) {
      if (!file) return;
      $('.lp-err').textContent = '';
      try { blob = await shrink(file); draw(); } catch (e) { $('.lp-err').textContent = e.message; }
      input.value = '';
    }
    input.addEventListener('change', () => take(input.files[0]));
    box.addEventListener('dragover', e => { e.preventDefault(); box.classList.add('over'); });
    box.addEventListener('dragleave', () => box.classList.remove('over'));
    box.addEventListener('drop', e => { e.preventDefault(); box.classList.remove('over'); take(e.dataTransfer.files[0]); });
    $('.lp-x').addEventListener('click', () => { blob = null; current = ''; draw(); });
    return {
      set(url) { blob = null; current = url || ''; $('.lp-err').textContent = ''; draw(); },
      async upload(token) {
        if (!blob) return current;
        current = await send(token, blob); blob = null; draw();
        return current;
      }
    };
  }

  // Search keywords written from the listing. Never blocks a save: basic keywords are used if the writer is slow or unavailable.
  async function keywords(token, b) {
    const basic = [b.service, b.cat, b.town].filter(Boolean).join(', ').toLowerCase();
    try {
      const r = await fetch('/api/keywords', { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
        body: JSON.stringify({ bname: b.bname, cat: b.cat, service: b.service, town: b.town, description: b.description, hours: b.hours }) });
      return (r.ok && (await r.json()).tags) || basic;
    } catch { return basic; }
  }
  // Link boxes come with the start of the address already typed in, so owners only add their page name.
  const isLink = el => el.matches?.('input[inputmode="url"]');
  const STARTS = [
    [/instagram|-ig$/, 'https://instagram.com/'], [/facebook|-fb$/, 'https://facebook.com/'], [/tiktok/, 'https://tiktok.com/@'],
    [/doordash/, 'https://doordash.com/store/'], [/ubereats/, 'https://ubereats.com/store/'], [/toast/, 'https://toasttab.com/']];
  const startOf = el => STARTS.find(([re]) => re.test(el.id))?.[1] || 'https://';
  const noSite = /^https?:\/\/(www\.)?((instagram|facebook|tiktok|toasttab)\.com\/?@?|(doordash|ubereats)\.com(\/store)?\/?)?$/i; // nothing filled in after the start

  // Tidies a typed or pasted link. A box nobody filled in counts as empty.
  function link(v) {
    v = String(v || '').trim().replace(/^https?:\/\/.*?(?=https?:\/\/)/i, m => /[?#]/.test(m) ? m : ''); // a full address pasted after the start
    if (noSite.test(v)) return '';
    return !v || /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : /^[^\s/]+\.[^\s]{2,}$/.test(v) ? 'https://' + v : v;
  }
  // The same, knowing which box it is: "@mybiz", "mybiz" and "instagram.com/mybiz" all become the full address
  function tidy(el) {
    const start = startOf(el), site = start.replace(/^https:\/\/|\/.*$/g, '');
    let v = el.value.trim();
    if (site) {
      const typed = v.toLowerCase().startsWith(start.toLowerCase()) ? v.slice(start.length) : /:\/\//.test(v) ? null : v;
      if (typed !== null && !/https?:\/\//i.test(typed)) {
        const rest = typed.replace(/^\/+/, '');
        v = new RegExp('^(www\\.|m\\.)?' + site.replace('.', '\\.') + '/', 'i').test(rest) ? 'https://' + rest : start + rest.replace(/^@+/, '');
      }
    }
    el.value = link(v) || start;
  }
  function fillLinks(root = document) { root.querySelectorAll('input[inputmode="url"]').forEach(el => { if (!el.value.trim()) el.value = startOf(el); }); }

  document.addEventListener('focusin', e => {
    const el = e.target;
    if (!isLink(el)) return;
    if (!el.value) el.value = startOf(el);
    if (el.value === startOf(el)) requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length)); // ready to type at the end
  });
  document.addEventListener('input', e => { // pasting a full address replaces the start instead of doubling it
    const el = e.target;
    if (isLink(el) && /^https?:\/\/[^?#]*https?:\/\//i.test(el.value)) el.value = el.value.replace(/^https?:\/\/[^?#]*?(?=https?:\/\/)/i, '');
  });
  document.addEventListener('focusout', e => { if (isLink(e.target)) tidy(e.target); });
  document.addEventListener('DOMContentLoaded', () => fillLinks());
  return { logoPicker, photoPicker, keywords, link, fillLinks };
})();
