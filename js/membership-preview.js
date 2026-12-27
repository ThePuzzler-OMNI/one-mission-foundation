/**
 * One Mission Foundation — flagged link to the shared hub membership and usage view.
 * Flag OMNI_MEMBERSHIP_PREVIEW defaults off. This file never writes to a backend
 * and never holds secrets. Authorization stays on the hub profile.
 */
(function (root) {
  'use strict';

  var FLAG_NAME = 'OMNI_MEMBERSHIP_PREVIEW';
  var CONFIG_FILE = 'membership-preview-config.json';
  var LOCAL_STORAGE_KEY = 'omni_membership_preview_local';
  var USAGE_HASH = 'my-usage';
  var LINK_ATTR = 'data-omni-membership-preview';
  var HUB_ORIGIN = 'https://onemissionnetworkandinstitute.org';
  var PROFILE_URL = HUB_ORIGIN + '/profile.html';
  var USAGE_URL = PROFILE_URL + '#' + USAGE_HASH;
  var READY_EVENT = 'omf-chrome-ready';

  function truthyFlag(value) {
    var v = String(value == null ? '' : value)
      .trim()
      .toLowerCase();
    return v === '1' || v === 'true' || v === 'yes' || v === 'on' || value === true;
  }

  function isLocalReviewHost(hostname) {
    var host = String(hostname || '')
      .trim()
      .toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  }

  function readQueryFlag(search) {
    var raw = String(search || '');
    if (raw.charAt(0) === '?') raw = raw.slice(1);
    if (!raw) return false;
    var parts = raw.split('&');
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var eq = parts[i].indexOf('=');
      var key = eq === -1 ? parts[i] : parts[i].slice(0, eq);
      var val = eq === -1 ? '1' : parts[i].slice(eq + 1);
      try {
        key = decodeURIComponent(key);
      } catch (e) {
        /* keep */
      }
      if (key !== FLAG_NAME) continue;
      try {
        val = decodeURIComponent(val);
      } catch (e2) {
        /* keep */
      }
      return truthyFlag(val);
    }
    return false;
  }

  function configEnabled(config) {
    if (!config || typeof config !== 'object') return false;
    return truthyFlag(config[FLAG_NAME]);
  }

  function resolveFlag(opts) {
    opts = opts || {};
    if (configEnabled(opts.config)) return true;
    if (!isLocalReviewHost(opts.hostname)) return false;
    if (readQueryFlag(opts.search)) return true;
    return truthyFlag(opts.localOverride);
  }

  function usageHref(profileUrl) {
    var base = String(profileUrl || PROFILE_URL);
    var hashIndex = base.indexOf('#');
    if (hashIndex !== -1) base = base.slice(0, hashIndex);
    return base + '#' + USAGE_HASH;
  }

  function findAuthControl(doc) {
    if (!doc || !doc.querySelectorAll) return null;
    var nodes = doc.querySelectorAll('[data-omni-kingdom-auth]');
    for (var i = 0; i < nodes.length; i++) {
      var tag = nodes[i].tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK') continue;
      return nodes[i];
    }
    return null;
  }

  function findUsageLink(shell) {
    if (!shell || !shell.querySelector) return null;
    return shell.querySelector('[' + LINK_ATTR + ']');
  }

  function removeUsageLink(shell) {
    var existing = findUsageLink(shell);
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function signedIn(shell) {
    return !!(shell && shell.getAttribute && shell.getAttribute('data-omni-kingdom-auth') === 'in');
  }

  var PREVIEW_CSS =
    '@media (max-width:767px){' +
    'html[data-omni-membership-preview-on="1"] header[data-site-chrome="ready"] .net-bar{' +
    'flex-wrap:wrap;height:auto;min-height:var(--header-h,3.5rem);row-gap:0.2rem;' +
    'padding-top:0.35rem;padding-bottom:0.35rem;}' +
    'html[data-omni-membership-preview-on="1"] .net-brand{flex:1 1 auto;max-width:calc(100% - 3.25rem);}' +
    'html[data-omni-membership-preview-on="1"] .net-actions{width:100%;justify-content:flex-end;}' +
    '}';

  function applyUsageLink(doc, enabled, href) {
    var shell = findAuthControl(doc);
    if (!shell) return null;
    if (!enabled || !signedIn(shell)) {
      removeUsageLink(shell);
      if (doc.documentElement && doc.documentElement.removeAttribute) {
        doc.documentElement.removeAttribute('data-omni-membership-preview-on');
      }
      return null;
    }
    if (doc.documentElement && doc.documentElement.setAttribute) {
      doc.documentElement.setAttribute('data-omni-membership-preview-on', '1');
    }
    var existing = findUsageLink(shell);
    if (existing) {
      existing.href = href;
      return existing;
    }
    var link = doc.createElement('a');
    link.href = href;
    link.textContent = 'My usage';
    link.className = 'omni-kingdom-action';
    link.setAttribute(LINK_ATTR, 'usage');
    link.setAttribute('aria-label', 'My usage, membership and usage on One Mission');
    var signOut = null;
    var kids = shell.children || [];
    for (var i = 0; i < kids.length; i++) {
      var child = kids[i];
      if (child && /sign out/i.test(String(child.textContent || ''))) {
        signOut = child;
        break;
      }
    }
    if (signOut) shell.insertBefore(link, signOut);
    else shell.appendChild(link);
    return link;
  }

  function configSrcFrom(scriptSrc) {
    var src = String(scriptSrc || '');
    if (/membership-preview\.js(?:\?|#|$)/.test(src)) {
      return src.replace(/membership-preview\.js(?=(\?|#|$))/, CONFIG_FILE);
    }
    return 'js/' + CONFIG_FILE;
  }

  var api = {
    FLAG_NAME: FLAG_NAME,
    CONFIG_FILE: CONFIG_FILE,
    LOCAL_STORAGE_KEY: LOCAL_STORAGE_KEY,
    USAGE_HASH: USAGE_HASH,
    LINK_ATTR: LINK_ATTR,
    HUB_ORIGIN: HUB_ORIGIN,
    PROFILE_URL: PROFILE_URL,
    USAGE_URL: USAGE_URL,
    READY_EVENT: READY_EVENT,
    truthyFlag: truthyFlag,
    isLocalReviewHost: isLocalReviewHost,
    readQueryFlag: readQueryFlag,
    configEnabled: configEnabled,
    resolveFlag: resolveFlag,
    usageHref: usageHref,
    findAuthControl: findAuthControl,
    applyUsageLink: applyUsageLink,
    configSrcFrom: configSrcFrom,
    PREVIEW_CSS: PREVIEW_CSS,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (typeof document === 'undefined') return;

  var win = root;
  if (win.__omniMembershipPreviewBooted) return;
  win.__omniMembershipPreviewBooted = true;

  var state = {
    config: { OMNI_MEMBERSHIP_PREVIEW: false },
    enabled: false,
  };

  function localOverride() {
    try {
      return win.localStorage.getItem(LOCAL_STORAGE_KEY);
    } catch (e) {
      return null;
    }
  }

  function refreshFlag() {
    var loc = win.location || {};
    state.enabled = resolveFlag({
      config: state.config,
      hostname: loc.hostname,
      search: loc.search,
      localOverride: localOverride(),
    });
    return state.enabled;
  }

  function ensureCss() {
    if (!document.head || document.getElementById('omni-membership-preview-css')) return;
    var style = document.createElement('style');
    style.id = 'omni-membership-preview-css';
    style.textContent = PREVIEW_CSS;
    document.head.appendChild(style);
  }

  function paint() {
    refreshFlag();
    if (state.enabled) ensureCss();
    applyUsageLink(document, state.enabled, USAGE_URL);
  }

  function hookAuthPaint() {
    var auth = win.omniKingdomAuth;
    if (!auth || typeof auth.paint !== 'function' || auth.__omniMembershipPreviewHooked) return;
    var original = auth.paint;
    auth.paint = function () {
      var result = original.apply(this, arguments);
      paint();
      return result;
    };
    auth.__omniMembershipPreviewHooked = true;
  }

  function loadConfig() {
    var src = 'js/' + CONFIG_FILE;
    var scripts = document.getElementsByTagName('script');
    for (var i = scripts.length - 1; i >= 0; i--) {
      var current = scripts[i].getAttribute('src') || '';
      if (/membership-preview\.js(?:\?|#|$)/.test(current)) {
        src = configSrcFrom(current);
        break;
      }
    }
    return win
      .fetch(src, { credentials: 'same-origin', cache: 'no-store' })
      .then(function (res) {
        if (!res || !res.ok) return { OMNI_MEMBERSHIP_PREVIEW: false };
        return res.json();
      })
      .then(function (body) {
        state.config = body && typeof body === 'object' ? body : { OMNI_MEMBERSHIP_PREVIEW: false };
      })
      .catch(function () {
        state.config = { OMNI_MEMBERSHIP_PREVIEW: false };
      });
  }

  function boot() {
    loadConfig().then(function () {
      hookAuthPaint();
      paint();
    });
    document.addEventListener(READY_EVENT, function () {
      hookAuthPaint();
      paint();
    });
    win.setTimeout(function () {
      hookAuthPaint();
      paint();
    }, 400);
    win.setTimeout(function () {
      hookAuthPaint();
      paint();
    }, 2600);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
