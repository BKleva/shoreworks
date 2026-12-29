/* Shore Works cookie notice. Microsoft Clarity (visitor analytics) loads only after someone taps "Allow analytics".
   The Clarity project id comes from data-clarity on this script tag. Browsers sending Global Privacy Control are treated as "no". */
(function () {
  'use strict';
  var KEY = 'sw-consent-v1', me = document.currentScript, id = me.dataset.clarity;
  var gpc = navigator.globalPrivacyControl === true, choice = null, box = null;
  try { choice = localStorage.getItem(KEY); } catch (e) {}

  function clearClarity() {
    var base = location.hostname.replace(/^www\./, '');
    ['_clck', '_clsk'].forEach(function (n) {
      ['', ';domain=' + location.hostname, ';domain=.' + base].forEach(function (d) {
        document.cookie = n + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/' + d;
      });
    });
  }
  function loadClarity() {
    if (!id || window.clarity) return;
    window.clarity = function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    var t = document.createElement('script');
    t.async = true; t.src = 'https://www.clarity.ms/tag/' + id;
    document.head.appendChild(t);
    window.clarity('consent');
  }
  function choose(v) {
    choice = v;
    try { localStorage.setItem(KEY, v); } catch (e) {}
    if (box) { box.remove(); box = null; }
    if (v === 'all') { loadClarity(); return; }
    var running = !!window.clarity;
    clearClarity();
    if (running) location.reload();
  }
  function open() {
    if (box) return;
    box = document.createElement('div');
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Cookie choices');
    box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:9995;max-width:760px;margin:0 auto;padding:16px 18px;border-radius:16px;background:#0D3D54;color:#fff;border:1px solid #4BB8B8;box-shadow:0 10px 34px rgba(0,0,0,.35);display:flex;flex-wrap:wrap;align-items:center;gap:12px 18px;font:400 14px/1.55 Geist,system-ui,sans-serif';
    box.innerHTML = '<p style="margin:0;flex:1 1 300px;color:#fff;font-size:14px;line-height:1.55">We use essential storage to run this site. With your OK, we also use Microsoft Clarity, which records clicks, scrolling and page views, to improve it. <a href="/privacy.html#cookies" style="color:#8fdcdc;text-decoration:underline">Cookie details</a></p><div style="display:flex;gap:8px;flex-wrap:wrap"></div>';
    [['No thanks', 'essential'], ['Allow analytics', 'all']].forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = o[0];
      b.style.cssText = 'min-height:44px;padding:10px 18px;border-radius:999px;border:0;background:#fff;color:#0D3D54;font:600 14px Geist,system-ui,sans-serif;cursor:pointer';
      b.addEventListener('click', function () { choose(o[1]); });
      box.lastChild.appendChild(b);
    });
    document.body.appendChild(box);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-cookie-settings]');
    if (a) { e.preventDefault(); open(); }
  });

  if (choice === 'all' && !gpc) loadClarity(); else clearClarity();
  if (!choice && !gpc) { if (document.body) open(); else document.addEventListener('DOMContentLoaded', open); }
})();
