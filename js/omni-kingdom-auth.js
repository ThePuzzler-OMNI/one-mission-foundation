/**
 * One Mission Foundation — sister side of the kingdom member handoff.
 * Hub: https://onemissionnetworkandinstitute.org
 * Display session only (localStorage omni_kingdom_session). Authorization stays on the hub.
 * Loaded by js/site-chrome.js. A page that does not load site-chrome includes this file directly.
 */
(function (root) {
  'use strict';

  var HUB_ORIGIN = 'https://onemissionnetworkandinstitute.org';
  var VERIFY_URL = HUB_ORIGIN + '/api/kingdom/handoff/verify';
  var PROFILE_URL = HUB_ORIGIN + '/profile.html';
  var STORAGE_KEY = 'omni_kingdom_session';
  var SESSION_MS = 14 * 24 * 60 * 60 * 1000;
  var HASH_TOKEN = 'omni_handoff';
  var HASH_ERROR = 'omni_handoff_error';
  var READY_EVENT = 'omf-chrome-ready';

  var AUTH_CSS =
    '.omni-kingdom-auth{display:inline-flex;align-items:center;gap:0.2rem;flex-shrink:0;}' +
    '.omni-kingdom-auth a{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:44px;min-width:44px;padding:0 0.55rem;color:rgba(154,143,136,0.9);text-decoration:none;font-family:inherit;font-size:0.875rem;font-weight:500;line-height:1;white-space:nowrap;border-radius:9999px;background:transparent;}' +
    '.omni-kingdom-auth a:hover{color:#f2ebe3;}' +
    '.omni-kingdom-auth a:focus{outline:2px solid rgba(217,74,56,0.7);outline-offset:2px;}' +
    '.omni-kingdom-auth a:focus:not(:focus-visible){outline:none;}' +
    '.omni-kingdom-auth a:focus-visible{outline:2px solid rgba(217,74,56,0.7);outline-offset:2px;color:#f2ebe3;}' +
    '.omni-kingdom-auth a.omni-kingdom-name{max-width:7.5rem;overflow:hidden;text-overflow:ellipsis;display:inline-flex;}';

  function signInUrl(returnUrl) {
    return HUB_ORIGIN + '/api/kingdom/handoff/start?return=' + encodeURIComponent(returnUrl);
  }

  function signOutUrl(returnUrl) {
    return HUB_ORIGIN + '/api/kingdom/handoff/signout?return=' + encodeURIComponent(returnUrl);
  }

  function returnUrlFrom(loc) {
    loc = loc || {};
    return String(loc.origin || '') + String(loc.pathname || '/') + String(loc.search || '');
  }

  function readHashParam(hash, name) {
    var raw = String(hash || '');
    if (raw.charAt(0) === '#') raw = raw.slice(1);
    if (!raw) return '';
    var parts = raw.split('&');
    for (var i = 0; i < parts.length; i++) {
      var eq = parts[i].indexOf('=');
      var key = eq === -1 ? parts[i] : parts[i].slice(0, eq);
      var val = eq === -1 ? '' : parts[i].slice(eq + 1);
      try {
        key = decodeURIComponent(key);
      } catch (e) {
        /* keep the raw key */
      }
      if (key !== name) continue;
      try {
        return decodeURIComponent(val);
      } catch (e2) {
        return val;
      }
    }
    return '';
  }

  function stripHashParams(href, names) {
    var url = String(href || '');
    var hashIndex = url.indexOf('#');
    if (hashIndex === -1) return url;
    var base = url.slice(0, hashIndex);
    var raw = url.slice(hashIndex + 1);
    var drop = {};
    for (var n = 0; n < names.length; n++) drop[names[n]] = true;
    var keep = [];
    var parts = raw.split('&');
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var eq = parts[i].indexOf('=');
      var key = eq === -1 ? parts[i] : parts[i].slice(0, eq);
      try {
        key = decodeURIComponent(key);
      } catch (e) {
        /* keep */
      }
      if (!drop[key]) keep.push(parts[i]);
    }
    if (!keep.length) return base;
    return base + '#' + keep.join('&');
  }

  function shortFirstName(name) {
    var trimmed = String(name || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim();
    if (!trimmed) return '';
    var first = trimmed.split(/\s+/)[0];
    if (!first || first.indexOf('@') !== -1) return '';
    if (first.length > 20) first = first.slice(0, 20);
    return first;
  }

  function parseSession(raw, now) {
    if (typeof raw !== 'string' || !raw) return null;
    var data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return null;
    }
    if (!data || typeof data !== 'object') return null;
    if (typeof data.name !== 'string' || !data.name.trim()) return null;
    if (typeof data.exp_local !== 'number' || !isFinite(data.exp_local)) return null;
    if (data.exp_local <= now) return null;
    return {
      name: data.name.trim(),
      prov: typeof data.prov === 'string' ? data.prov : '',
      exp_local: data.exp_local,
    };
  }

  function buildSession(verified, now) {
    return {
      name: String((verified && verified.name) || '').trim(),
      prov: verified && typeof verified.prov === 'string' ? verified.prov : '',
      exp_local: now + SESSION_MS,
    };
  }

  function describeControl(session, returnUrl) {
    if (session && session.name) {
      var links = [];
      var first = shortFirstName(session.name);
      if (first) {
        links.push({ role: 'profile', text: first, href: PROFILE_URL });
      }
      links.push({ role: 'sign-out', text: 'Sign out', href: signOutUrl(returnUrl) });
      return { state: 'in', links: links };
    }
    return {
      state: 'out',
      links: [{ role: 'sign-in', text: 'Sign in', href: signInUrl(returnUrl) }],
    };
  }

  function requestVerify(fetchFn, token) {
    var fetcher = fetchFn;
    return Promise.resolve()
      .then(function () {
        return fetcher(VERIFY_URL, {
          method: 'POST',
          headers: {
            /* text/plain keeps this a CORS simple request. Azure Static Web Apps
               strips CORS headers on OPTIONS preflights to the hub verify route. */
            'Content-Type': 'text/plain',
            Accept: 'application/json',
          },
          credentials: 'omit',
          mode: 'cors',
          cache: 'no-store',
          body: JSON.stringify({ token: token }),
        });
      })
      .then(function (res) {
        if (!res || !res.ok) return null;
        return res.json().then(function (body) {
          if (!body || body.ok !== true) return null;
          if (typeof body.name !== 'string' || !body.name.trim()) return null;
          return {
            name: body.name.trim(),
            prov: typeof body.prov === 'string' ? body.prov : '',
          };
        });
      })
      .catch(function () {
        return null;
      });
  }

  function classNames(el) {
    if (!el || !el.classList) return [];
    return Array.prototype.slice.call(el.classList);
  }

  function isDesktopOnly(el) {
    var list = classNames(el);
    if (list.indexOf('net-nav-desktop') !== -1) return true;
    /* Tailwind / utility patterns that hide a group below a breakpoint. */
    if (list.indexOf('hidden') !== -1 || list.indexOf('d-none') !== -1) return true;
    return false;
  }

  function isMobileMenu(el) {
    if (!el) return false;
    if (el.id === 'net-mobile-menu') return true;
    var list = classNames(el);
    for (var i = 0; i < list.length; i++) {
      if (/mobile-menu|nav-mobile|hamburger-menu|menu-panel/.test(list[i])) return true;
    }
    return false;
  }

  function walk(el, pred) {
    var p = el;
    while (p) {
      if (pred(p)) return true;
      p = p.parentElement;
    }
    return false;
  }

  function placedBadly(el) {
    return walk(el, function (node) {
      return isMobileMenu(node) || isDesktopOnly(node);
    });
  }

  function isKingdomNav(el) {
    if (!el) return false;
    if (el.getAttribute && el.getAttribute('data-kingdom-bar') !== null) return true;
    return classNames(el).indexOf('kingdom-bar') !== -1;
  }

  function findSlot(doc) {
    var actions = doc.querySelector('header .net-actions') || doc.querySelector('.net-actions');
    if (actions) return actions;

    var header = doc.querySelector('header');
    var scope = header || doc.body;
    if (!scope) return null;
    var navs = scope.querySelectorAll('nav');
    for (var i = 0; i < navs.length; i++) {
      var nav = navs[i];
      if (nav.getAttribute('data-omni-kingdom-auth') !== null) continue;
      if (isKingdomNav(nav)) continue;
      if (walk(nav, function (node) { return node.tagName === 'FOOTER'; })) continue;
      if (walk(nav, isMobileMenu)) continue;
      if (isDesktopOnly(nav)) {
        if (nav.parentElement && !walk(nav.parentElement, isMobileMenu)) return nav.parentElement;
        continue;
      }
      return nav;
    }
    if (header) return header.querySelector('.net-bar') || header;
    return scope;
  }

  function findControl(doc) {
    if (!doc.querySelectorAll) return null;
    var nodes = doc.querySelectorAll('[data-omni-kingdom-auth]');
    for (var i = 0; i < nodes.length; i++) {
      var tag = nodes[i].tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK') continue;
      return nodes[i];
    }
    return null;
  }

  function ensureCss(doc) {
    if (!doc.head) return;
    var style = doc.getElementById('omni-kingdom-auth-css');
    if (!style) {
      style = doc.createElement('style');
      style.id = 'omni-kingdom-auth-css';
      style.textContent = AUTH_CSS;
    }
    doc.head.appendChild(style);
  }

  function createController(env) {
    var memorySession = null;
    var handoffTask = null;

    function clearSession() {
      memorySession = null;
      try {
        env.storage.removeItem(STORAGE_KEY);
      } catch (e) {
        /* private mode */
      }
    }

    function remember(session) {
      memorySession = session;
      try {
        env.storage.setItem(STORAGE_KEY, JSON.stringify(session));
      } catch (e) {
        /* display can still update this page */
      }
    }

    function currentSession() {
      var raw = null;
      try {
        raw = env.storage.getItem(STORAGE_KEY);
      } catch (e) {
        raw = null;
      }
      var parsed = parseSession(raw, env.now());
      if (raw && !parsed) {
        try {
          env.storage.removeItem(STORAGE_KEY);
        } catch (e2) {
          /* ignore */
        }
        memorySession = null;
        return null;
      }
      if (parsed) {
        memorySession = parsed;
        return parsed;
      }
      if (memorySession && memorySession.exp_local > env.now()) return memorySession;
      return null;
    }

    function fill(shell, spec) {
      shell.setAttribute('data-omni-kingdom-auth', spec.state);
      while (shell.firstChild) shell.removeChild(shell.firstChild);
      for (var i = 0; i < spec.links.length; i++) {
        var link = spec.links[i];
        var a = env.doc.createElement('a');
        a.href = link.href;
        a.textContent = link.text;
        a.className = link.role === 'profile' ? 'omni-kingdom-name' : 'omni-kingdom-action';
        if (link.role === 'profile') a.setAttribute('aria-label', link.text + ', profile');
        if (link.role === 'sign-out') {
          a.addEventListener('click', function () {
            clearSession();
          });
        }
        shell.appendChild(a);
      }
    }

    function mountShell(slot) {
      var insideNav = slot.tagName === 'NAV';
      var shell = env.doc.createElement(insideNav ? 'span' : 'nav');
      shell.className = 'omni-kingdom-auth';
      shell.setAttribute('data-omni-kingdom-auth', 'out');
      if (!insideNav) shell.setAttribute('aria-label', 'Account');

      var desktop = null;
      var kids = slot.children || [];
      for (var i = 0; i < kids.length; i++) {
        if (classNames(kids[i]).indexOf('net-nav-desktop') !== -1) {
          desktop = kids[i];
          break;
        }
      }
      if (desktop) {
        if (desktop.nextSibling) slot.insertBefore(shell, desktop.nextSibling);
        else slot.appendChild(shell);
        return shell;
      }
      var toggle = null;
      if (slot.querySelector) toggle = slot.querySelector('#net-nav-toggle');
      if (toggle && toggle.parentNode === slot) slot.insertBefore(shell, toggle);
      else slot.appendChild(shell);
      return shell;
    }

    function paint() {
      if (!env.doc) return null;
      ensureCss(env.doc);
      var session = currentSession();
      var here = returnUrlFrom(env.location);
      var spec = describeControl(session, here);
      var existing = findControl(env.doc);
      if (existing && !placedBadly(existing)) {
        fill(existing, spec);
        return existing;
      }
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      var slot = findSlot(env.doc);
      if (!slot) return null;
      var shell = mountShell(slot);
      fill(shell, spec);
      return shell;
    }

    function consumeHandoff() {
      if (handoffTask) return handoffTask;
      handoffTask = Promise.resolve().then(function () {
        var loc = env.location || {};
        var hash = loc.hash || '';
        var token = readHashParam(hash, HASH_TOKEN);
        var error = readHashParam(hash, HASH_ERROR);
        if (!token && !error) return null;
        var current = String(loc.pathname || '/') + String(loc.search || '') + String(hash || '');
        var next = stripHashParams(current, [HASH_TOKEN, HASH_ERROR]);
        if (env.replaceUrl) {
          try {
            env.replaceUrl(next);
          } catch (e) {
            /* keep going; the token must not be logged */
          }
        }
        if (!token) return null;
        return requestVerify(env.fetchFn, token).then(function (verified) {
          if (!verified || !verified.name) return null;
          var session = buildSession(verified, env.now());
          if (!session.name) return null;
          remember(session);
          return session;
        });
      });
      return handoffTask;
    }

    return {
      paint: paint,
      consumeHandoff: consumeHandoff,
      clearSession: clearSession,
    };
  }

  var api = {
    HUB_ORIGIN: HUB_ORIGIN,
    VERIFY_URL: VERIFY_URL,
    PROFILE_URL: PROFILE_URL,
    STORAGE_KEY: STORAGE_KEY,
    SESSION_MS: SESSION_MS,
    READY_EVENT: READY_EVENT,
    signInUrl: signInUrl,
    signOutUrl: signOutUrl,
    returnUrlFrom: returnUrlFrom,
    readHashParam: readHashParam,
    stripHashParams: stripHashParams,
    shortFirstName: shortFirstName,
    parseSession: parseSession,
    buildSession: buildSession,
    describeControl: describeControl,
    requestVerify: requestVerify,
    createController: createController,
    isDesktopOnly: isDesktopOnly,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (typeof document === 'undefined') return;

  var win = root;
  if (win.__omniKingdomAuthBooted) {
    if (win.omniKingdomAuth && win.omniKingdomAuth.paint) win.omniKingdomAuth.paint();
    return;
  }
  win.__omniKingdomAuthBooted = true;

  function safeStorage(w) {
    try {
      var store = w.localStorage;
      var probe = '__omni_kingdom_probe';
      store.setItem(probe, '1');
      store.removeItem(probe);
      return store;
    } catch (e) {
      return {
        getItem: function () {
          return null;
        },
        setItem: function () {},
        removeItem: function () {},
      };
    }
  }

  function chromePending() {
    var header = document.querySelector('header[data-site-chrome]');
    if (!header) return false;
    var state = header.getAttribute('data-site-chrome');
    return state !== 'ready' && state !== 'skip';
  }

  var browser = createController({
    doc: document,
    storage: safeStorage(win),
    fetchFn: function (url, options) {
      return win.fetch(url, options);
    },
    now: function () {
      return Date.now();
    },
    location: win.location,
    replaceUrl: function (next) {
      win.history.replaceState(null, '', next);
    },
  });
  win.omniKingdomAuth = browser;

  function boot() {
    document.addEventListener(READY_EVENT, function () {
      browser.paint();
    });
    browser.consumeHandoff().then(function () {
      if (!chromePending()) browser.paint();
    }).catch(function () {
      if (!chromePending()) browser.paint();
    });
    if (!chromePending()) browser.paint();
    else {
      win.setTimeout(function () {
        if (!findControl(document)) browser.paint();
      }, 2500);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
