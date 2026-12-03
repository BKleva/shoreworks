/* Shore Works cookie & privacy notice (shared across client sites).
   Colours come from data-* attributes on this script tag. No tracking,
   no third-party calls; the choice is remembered in localStorage only. */
(function () {
  'use strict';
  var KEY = 'sw-cookie-notice-v1';
  var me = document.currentScript || document.querySelector('script[src*="cookie-notice.js"]');
  var d = (me && me.dataset) || {};
  var policy = d.policy || '/legal.html#cookies';

  function seen() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function remember() { try { localStorage.setItem(KEY, '1'); } catch (e) { /* private mode: show again next visit */ } }
  if (seen()) return;

  function build() {
    var box = document.createElement('div');
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Cookie and privacy notice');
    var s = box.style;
    s.position = 'fixed'; s.left = '12px'; s.right = '12px'; s.bottom = '12px'; s.zIndex = '2147483000';
    s.maxWidth = '680px'; s.margin = '0 auto'; s.padding = '14px 16px'; s.borderRadius = '12px';
    s.background = d.bg || '#111'; s.color = d.fg || '#fff';
    s.boxShadow = '0 10px 30px rgba(0,0,0,.35)'; s.display = 'flex'; s.flexWrap = 'wrap';
    s.alignItems = 'center'; s.gap = '10px 16px'; s.font = '14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif';

    var p = document.createElement('p');
    p.style.margin = '0'; p.style.flex = '1 1 260px';
    p.appendChild(document.createTextNode('This site uses only essential cookies and storage to work. We don’t use advertising or tracking cookies. Embedded maps, fonts and social links come from other companies under their own policies. '));
    var a = document.createElement('a');
    a.href = policy; a.textContent = 'Privacy & cookie details';
    a.style.color = 'inherit'; a.style.textDecoration = 'underline';
    p.appendChild(a);

    var b = document.createElement('button');
    b.type = 'button'; b.textContent = 'OK';
    var bs = b.style;
    bs.background = d.accent || '#fff'; bs.color = d.accentFg || '#111'; bs.border = '0';
    bs.borderRadius = '999px'; bs.padding = '9px 22px'; bs.font = 'inherit'; bs.fontWeight = '700';
    bs.cursor = 'pointer'; bs.minHeight = '40px';
    b.addEventListener('click', function () { remember(); box.remove(); });

    box.appendChild(p); box.appendChild(b);
    document.body.appendChild(box);
  }
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
})();
