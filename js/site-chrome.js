/**
 * One Mission Foundation — registry chrome
 * Network template kit v1 · Q-NET-ADOPT-F 2026-08-05
 * Explicit CSS (not Tailwind-only). Desktop: text nav + always-on hamburger.
 * Sisters: omit self. Accent: apple red (not hive gold primary).
 */
(function () {
  if (window.__omfSiteChrome) return;
  window.__omfSiteChrome = true;

  /* Capture the handoff token before kingdom auth strips the hash. Never log it. */
  (function captureHandoffToken() {
    try {
      var hash = String(window.location.hash || '');
      if (hash.charAt(0) === '#') hash = hash.slice(1);
      if (!hash) return;
      var parts = hash.split('&');
      for (var i = 0; i < parts.length; i++) {
        var eq = parts[i].indexOf('=');
        var key = eq === -1 ? parts[i] : parts[i].slice(0, eq);
        var val = eq === -1 ? '' : parts[i].slice(eq + 1);
        try {
          key = decodeURIComponent(key);
        } catch (e) {
          /* keep */
        }
        if (key !== 'omni_handoff') continue;
        try {
          val = decodeURIComponent(val);
        } catch (e2) {
          /* keep */
        }
        if (val) window.__omniKingdomHandoffToken = val;
        return;
      }
    } catch (e3) {
      /* sign-in still proceeds without a preview session */
    }
  })();

  var KIT = 'network-template-kit-v1';
  var SELF_HOST_MARKERS = ['onemissionfoundation.org', 'one-mission-foundation'];

  function year() {
    return new Date().getFullYear();
  }
  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function isSelfSister(href) {
    var h = String(href || '').toLowerCase();
    for (var i = 0; i < SELF_HOST_MARKERS.length; i++) {
      if (h.indexOf(SELF_HOST_MARKERS[i]) !== -1) return true;
    }
    return false;
  }

  function filterSisters(list) {
    return (list || []).filter(function (s) {
      return s && s.href && s.label && !isSelfSister(s.href);
    });
  }

  var KINGDOM_LINKS = [
    { href: 'https://onemissionnetworkandinstitute.org', label: 'One Mission Network' },
    { href: 'https://intekspace.com', label: 'Intek' },
    { href: 'https://www.instituteofmatureimagination.org', label: 'Institute of Mature Imagination' },
    { href: 'https://onemissionfoundation.org', label: 'One Mission Foundation', home: true },
    { href: 'https://omniexchange.org', label: 'OMNI Exchange' },
    { href: 'https://getomni.vercel.app', label: 'Get OMNI' },
    { href: 'https://x.com/omni_puzzler', label: 'X @omni_puzzler', me: true },
  ];

  function isKingdomHome(item) {
    if (item && item.home) return true;
    return /onemissionfoundation\.org/i.test(String((item && item.href) || ''));
  }

  function isKingdomMe(item) {
    if (item && item.me) return true;
    return /x\.com\/omni_puzzler|twitter\.com\/omni_puzzler/i.test(String((item && item.href) || ''));
  }

  function isHomePath() {
    var path = String(location.pathname || '/');
    var file = path.split('/').pop();
    return file === '' || file === 'index.html';
  }

  function resolveKingdomLinks(chrome) {
    var list = chrome && chrome.kingdom_links;
    var clean = [];
    if (list && list.length) {
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        if (item && item.href && item.label) clean.push(item);
      }
    }
    if (clean.length >= KINGDOM_LINKS.length) return clean;
    return KINGDOM_LINKS;
  }

  function buildKingdomBar(links) {
    var items = (links || [])
      .map(function (item) {
        if (!item || !item.href || !item.label) return '';
        var home = isKingdomHome(item);
        var rel = [];
        if (isKingdomMe(item)) rel.push('me');
        if (!home) rel.push('noopener', 'noreferrer');
        var attrs = ' class="kingdom-link" href="' + esc(item.href) + '"';
        if (!home) attrs += ' target="_blank"';
        if (rel.length) attrs += ' rel="' + rel.join(' ') + '"';
        if (home && isHomePath()) attrs += ' aria-current="page"';
        var hint = home ? '' : '<span class="visually-hidden"> (opens in a new tab)</span>';
        return '<li><a' + attrs + '>' + esc(item.label) + hint + '</a></li>';
      })
      .join('');
    return (
      '<nav class="kingdom-bar" data-kingdom-bar aria-label="Kingdom">' +
      '<p class="kingdom-bar-label" aria-hidden="true">Kingdom</p>' +
      '<ul class="kingdom-bar-links">' +
      items +
      '</ul></nav>'
    );
  }

  var HAMBURGER =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';

  var CHROME_CSS =
    'header[data-site-chrome="ready"]{border-bottom:1px solid rgba(255,255,255,0.05);position:sticky;top:0;z-index:var(--z-header,40);background:rgba(10,15,20,0.92);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);}' +
    '.net-bar{max-width:var(--page-max,56rem);margin:0 auto;padding:0 var(--page-pad,1.25rem);height:var(--header-h,3.5rem);display:flex;align-items:center;justify-content:space-between;gap:0.75rem;}' +
    '.net-brand{display:flex;align-items:center;gap:0.75rem;min-width:0;overflow:hidden;text-decoration:none;color:#f2ebe3;}' +
    '.net-brand > span:last-child{min-width:0;overflow:hidden;}' +
    '.net-mark{width:2rem;height:2rem;border-radius:9999px;border:1px solid rgba(217,74,56,0.4);display:inline-flex;align-items:center;justify-content:center;color:#d94a38;font-size:0.7rem;font-weight:600;letter-spacing:0.08em;flex-shrink:0;}' +
    '.net-title{font-weight:600;font-size:0.875rem;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '.net-sub{font-size:10px;color:rgba(154,143,136,0.85);text-transform:uppercase;letter-spacing:0.06em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '.net-actions{display:flex;align-items:center;gap:0.75rem;flex-shrink:0;}' +
    '.net-nav-desktop{display:none;flex-wrap:wrap;justify-content:flex-end;gap:1.15rem;font-size:0.875rem;}' +
    '.net-nav-desktop a{color:rgba(154,143,136,0.9);text-decoration:none;}' +
    '.net-nav-desktop a:hover{color:#f2ebe3;}' +
    '.net-nav-toggle{display:inline-flex;width:2.5rem;height:2.5rem;align-items:center;justify-content:center;border-radius:9999px;border:1px solid rgba(217,74,56,0.35);background:transparent;color:#f2ebe3;cursor:pointer;padding:0;}' +
    '.net-nav-toggle:hover{border-color:rgba(217,74,56,0.7);}' +
    '.net-nav-toggle:focus-visible{outline:2px solid rgba(217,74,56,0.7);outline-offset:2px;}' +
    '#net-mobile-menu{display:none;border-top:1px solid rgba(255,255,255,0.05);background:rgba(10,15,20,0.98);}' +
    '#net-mobile-menu.open{display:block;}' +
    '#net-mobile-menu a{display:block;padding:0.85rem 1.25rem;color:#9a8f88;text-decoration:none;border-bottom:1px solid rgba(255,255,255,0.04);font-size:0.95rem;min-height:44px;}' +
    '#net-mobile-menu a:hover{color:#f2ebe3;background:rgba(217,74,56,0.08);}' +
    'footer[data-site-chrome="ready"]{border-top:1px solid rgba(255,255,255,0.05);margin-top:3rem;}' +
    '.net-foot{max-width:var(--page-max,56rem);margin:0 auto;padding:2.5rem var(--page-pad,1.25rem);font-size:0.875rem;color:rgba(154,143,136,0.8);}' +
    '.net-foot a{color:inherit;}' +
    '.net-foot a:hover{color:#f2ebe3;}' +
    '.net-foot-row{display:flex;flex-direction:column;gap:0.75rem;}' +
    '.net-foot-sisters{font-size:0.75rem;color:rgba(154,143,136,0.9);margin-top:1rem;}' +
    '.net-foot-note{font-size:0.75rem;color:rgba(154,143,136,0.55);margin-top:0.75rem;}' +
    '@media (min-width:768px){' +
    '.net-nav-desktop{display:flex;}' +
    '.net-nav-toggle{display:inline-flex !important;}' +
    '.net-foot-row{flex-direction:row;align-items:center;justify-content:space-between;}' +
    '.net-bar{height:auto;min-height:var(--header-h,3.5rem);flex-wrap:wrap;row-gap:0.15rem;padding-top:0.35rem;padding-bottom:0.35rem;}' +
    '.net-brand{flex:1 1 100%;max-width:100%;}' +
    '.net-actions{width:100%;justify-content:flex-end;}' +
    '}' +
    '.net-mirror-bar{display:none;}' +
    '.net-foot-door{margin-top:0.9rem;}' +
    '.net-foot a.mirror-door{color:#b7dfc2;text-decoration:none;}' +
    '.net-foot a.mirror-door:hover,.net-foot a.mirror-door:focus{color:#e7f6ea;}' +
    '#net-mobile-menu a.mirror-door--menu{display:flex;align-items:center;min-height:44px;color:#b7dfc2;background:rgba(110,175,126,0.14);border:0;border-bottom:1px solid rgba(168,214,178,0.35);border-radius:0;box-shadow:none;font-weight:500;}' +
    '#net-mobile-menu a.mirror-door--menu:hover,#net-mobile-menu a.mirror-door--menu:focus{color:#e7f6ea;background:rgba(110,175,126,0.24);box-shadow:inset 0 0 16px rgba(140,206,162,0.35);}' +
    '#net-mobile-menu a.mirror-door--menu:focus{outline:2px solid #b7dcb8;outline-offset:-2px;}' +
    '@media (max-width:879px){' +
    '.net-actions a.mirror-door--bar{display:none;}' +
    '.net-mirror-bar{display:flex;justify-content:flex-end;padding:0.15rem var(--page-pad,1.25rem) 0.7rem;}' +
    '}';

  function ensureCss() {
    if (document.getElementById('net-chrome-css')) return;
    var s = document.createElement('style');
    s.id = 'net-chrome-css';
    s.setAttribute('data-kit', KIT);
    s.textContent = CHROME_CSS;
    document.head.appendChild(s);
  }

  var MIRROR_HREF = 'https://intekspace.com/forge/mirror?door=foundation';
  var MIRROR_ARIA = 'Open Mirror Soul-time (opens in new tab)';

  function mirrorDoor(label, extraClass) {
    var cls = 'mirror-door' + (extraClass ? ' ' + extraClass : '');
    return (
      '<a class="' +
      cls +
      '" href="' +
      MIRROR_HREF +
      '" target="_blank" rel="noopener" aria-label="' +
      esc(MIRROR_ARIA) +
      '">' +
      esc(label) +
      '</a>'
    );
  }

  function buildHeader(chrome) {
    var desktop = (chrome.nav || [])
      .map(function (item) {
        return '<a href="' + esc(item.href) + '">' + esc(item.label) + '</a>';
      })
      .join('');
    var mobile = (chrome.nav || [])
      .map(function (item) {
        return '<a href="' + esc(item.href) + '">' + esc(item.label) + '</a>';
      })
      .join('');
    return (
      '<div class="net-bar">' +
      '<a class="net-brand" href="' +
      esc(chrome.home_href || '/') +
      '">' +
      '<span class="net-mark">' +
      esc(chrome.mark || 'OMF') +
      '</span>' +
      '<span><div class="net-title">' +
      esc(chrome.brand_primary || 'One Mission Foundation') +
      '</div><div class="net-sub">' +
      esc(chrome.brand_secondary || '') +
      '</div></span></a>' +
      '<div class="net-actions">' +
      '<nav class="net-nav-desktop" aria-label="Primary">' +
      desktop +
      '</nav>' +
      mirrorDoor('open Mirror', 'mirror-door--bar') +
      '<button type="button" id="net-nav-toggle" class="net-nav-toggle" aria-label="Open menu" aria-expanded="false" aria-controls="net-mobile-menu">' +
      HAMBURGER +
      '</button></div></div>' +
      '<div class="net-mirror-bar">' +
      mirrorDoor('Mirror · Soul-time', 'mirror-door--strip') +
      '</div>' +
      '<div id="net-mobile-menu" role="navigation" aria-label="Mobile">' +
      mirrorDoor('Mirror · Soul-time', 'mirror-door--menu') +
      mobile +
      '</div>'
    );
  }

  function buildFooter(chrome) {
    var sisters = filterSisters(chrome.sister_links)
      .map(function (s) {
        return (
          '<a href="' +
          esc(s.href) +
          '" target="_blank" rel="noopener">' +
          esc(s.label) +
          '</a>'
        );
      })
      .join(' · ');
    var local = (chrome.nav || [])
      .slice(0, 6)
      .map(function (n) {
        return '<a href="' + esc(n.href) + '">' + esc(n.label) + '</a>';
      })
      .join(' · ');
    return (
      '<div class="net-foot">' +
      buildKingdomBar(resolveKingdomLinks(chrome)) +
      '<div class="net-foot-row">' +
      '<div>© <span id="y">' +
      year() +
      '</span> ' +
      esc(chrome.brand_primary || 'One Mission Foundation') +
      ' · One Mission</div>' +
      '<div style="font-size:0.75rem">' +
      local +
      '</div></div>' +
      '<div class="net-foot-door">' +
      mirrorDoor('Mirror · Soul-time', 'mirror-door--foot') +
      '</div>' +
      '<div class="net-foot-sisters">Sister network: ' +
      (sisters || '—') +
      '</div>' +
      '<p class="net-foot-note">Stewardship surface · not medical advice. See Refused. · kit ' +
      KIT +
      '</p>' +
      '</div>'
    );
  }

  function mountCompanionDoors() {
    var ctas = document.querySelectorAll('a.companion-cta');
    for (var i = 0; i < ctas.length; i++) {
      var cta = ctas[i];
      if (!cta.parentNode || cta.parentNode.querySelector('a.mirror-door')) continue;
      var group = document.createElement('div');
      group.className = 'companion-doors';
      cta.parentNode.insertBefore(group, cta);
      group.appendChild(cta);
      group.insertAdjacentHTML('beforeend', mirrorDoor('Mirror · Soul-time', 'mirror-door--seat'));
    }
  }

  function bindMobile() {
    var btn = document.getElementById('net-nav-toggle');
    var menu = document.getElementById('net-mobile-menu');
    if (!btn || !menu) return;

    function setOpen(o) {
      if (o) menu.classList.add('open');
      else menu.classList.remove('open');
      btn.setAttribute('aria-expanded', o ? 'true' : 'false');
      btn.setAttribute('aria-label', o ? 'Close menu' : 'Open menu');
    }

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(!menu.classList.contains('open'));
    });
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        setOpen(false);
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setOpen(false);
    });
    document.addEventListener('click', function (e) {
      if (!menu.classList.contains('open')) return;
      if (menu.contains(e.target) || btn.contains(e.target)) return;
      setOpen(false);
    });
  }

  function apply(reg) {
    ensureCss();
    var chrome = reg.chrome || {};
    chrome.sister_links = filterSisters(chrome.sister_links);
    document.documentElement.setAttribute('data-network-kit', KIT);

    var headers = document.querySelectorAll('header');
    if (!headers.length) {
      var h = document.createElement('header');
      h.setAttribute('data-site-chrome', 'ready');
      h.innerHTML = buildHeader(chrome);
      document.body.insertBefore(h, document.body.firstChild);
    } else {
      headers.forEach(function (el, i) {
        if (el.getAttribute('data-site-chrome') === 'skip') return;
        if (i > 0) return;
        el.setAttribute('data-site-chrome', 'ready');
        el.innerHTML = buildHeader(chrome);
      });
    }
    bindMobile();
    mountCompanionDoors();
    ensureKingdomAuth();
    ensureMembershipPreview();
    signalChromeReady();
    var footers = document.querySelectorAll('footer');
    if (!footers.length) {
      var f = document.createElement('footer');
      f.setAttribute('data-site-chrome', 'ready');
      f.innerHTML = buildFooter(chrome);
      document.body.appendChild(f);
    } else {
      footers.forEach(function (f) {
        if (f.getAttribute('data-site-chrome') === 'skip') return;
        f.setAttribute('data-site-chrome', 'ready');
        f.innerHTML = buildFooter(chrome);
      });
    }
  }

  var FALLBACK_CHROME = {
    chrome: {
      mark: 'OMF',
      home_href: '/',
      brand_primary: 'One Mission Foundation',
      brand_secondary: 'Self-stewardship toward the Creator',
      accent: 'apple',
      nav: [
        { href: 'posture.html', label: 'Posture' },
        { href: 'lenses.html', label: 'Lenses' },
        { href: 'practices.html', label: 'Practices' },
        { href: 'place.html', label: 'Place' },
        { href: 'refused.html', label: 'Refused' },
        { href: 'network.html', label: 'Network' },
      ],
      sister_links: [
        { href: 'https://onemissionnetworkandinstitute.org/', label: 'One Mission' },
        { href: 'https://intekspace.com/', label: 'Intek Space' },
        { href: 'https://instituteofmatureimagination.org/', label: 'IMI' },
        { href: 'https://omniexchange.org/', label: 'Exchange' },
      ],
      kingdom_links: KINGDOM_LINKS,
    },
  };

  var KINGDOM_AUTH_EVENT = 'omf-chrome-ready';

  function kingdomAuthSrc() {
    var scripts = document.getElementsByTagName('script');
    for (var i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].getAttribute('src') || '';
      if (/site-chrome\.js(?:\?|#|$)/.test(src)) {
        return src.replace(/site-chrome\.js(?=(\?|#|$))/, 'omni-kingdom-auth.js');
      }
    }
    return 'js/omni-kingdom-auth.js';
  }

  function membershipPreviewSrc() {
    var scripts = document.getElementsByTagName('script');
    for (var i = scripts.length - 1; i >= 0; i--) {
      var src = scripts[i].getAttribute('src') || '';
      if (/site-chrome\.js(?:\?|#|$)/.test(src)) {
        return src.replace(/site-chrome\.js(?=(\?|#|$))/, 'membership-preview.js');
      }
    }
    return 'js/membership-preview.js';
  }

  function ensureKingdomAuth() {
    function paint() {
      if (window.omniKingdomAuth && typeof window.omniKingdomAuth.paint === 'function') {
        window.omniKingdomAuth.paint();
      }
    }
    var existing = document.querySelector('script[data-omni-kingdom-loader], script[src*="omni-kingdom-auth.js"]');
    if (!existing) {
      existing = document.createElement('script');
      existing.setAttribute('data-omni-kingdom-loader', '');
      existing.addEventListener('load', paint);
      existing.addEventListener('error', function () {
        console.warn('[foundation site-chrome] kingdom auth script failed to load');
      });
      existing.src = kingdomAuthSrc();
      document.head.appendChild(existing);
      return;
    }
    existing.addEventListener('load', paint);
    paint();
  }

  function ensureMembershipPreview() {
    var existing = document.querySelector(
      'script[data-omni-membership-preview-loader], script[src*="membership-preview.js"]'
    );
    if (existing) return;
    existing = document.createElement('script');
    existing.setAttribute('data-omni-membership-preview-loader', '');
    existing.addEventListener('error', function () {
      console.warn('[foundation site-chrome] membership preview script failed to load');
    });
    existing.src = membershipPreviewSrc();
    document.head.appendChild(existing);
  }

  function signalChromeReady() {
    try {
      document.dispatchEvent(new CustomEvent(KINGDOM_AUTH_EVENT));
    } catch (e) {
      /* paint still runs from the script load handler */
    }
  }

  function boot() {
    if (document.documentElement.getAttribute('data-site-chrome') === 'skip') {
      ensureKingdomAuth();
      ensureMembershipPreview();
      signalChromeReady();
      return;
    }
    fetch('site-registry.json', { credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then(apply)
      .catch(function (e) {
        console.warn('[foundation site-chrome]', e);
        apply(FALLBACK_CHROME);
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
