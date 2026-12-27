/**
 * One Mission Foundation — flagged membership status bar.
 * Flag OMNI_MEMBERSHIP_PREVIEW defaults off. No secrets. No live-store writes.
 * Display-only kingdom session is not proof of identity.
 */
(function (root) {
  'use strict';

  var FLAG_NAME = 'OMNI_MEMBERSHIP_PREVIEW';
  var SAMPLE_FLAG = 'OMNI_MEMBERSHIP_PREVIEW_SAMPLE';
  var CONFIG_FILE = 'membership-preview-config.json';
  var LOCAL_STORAGE_KEY = 'omni_membership_preview_local';
  var TAB_FLAG_KEY = 'omni_membership_preview_tab';
  var TAB_SAMPLE_KEY = 'omni_membership_preview_sample_tab';
  var SESSION_KEY = 'omni_membership_preview_session';
  var SESSION_EXP_KEY = 'omni_membership_preview_session_exp';
  var SESSION_TTL_MS = 72 * 60 * 60 * 1000;
  var REVOKE_TIMEOUT_MS = 1200;
  var DISPLAY_TZ = 'America/New_York';
  var USAGE_HASH = 'my-usage';
  var LINK_ATTR = 'data-omni-membership-preview';
  var HUB_ORIGIN = 'https://onemissionnetworkandinstitute.org';
  var PROFILE_URL = HUB_ORIGIN + '/profile.html';
  var USAGE_URL = PROFILE_URL + '#' + USAGE_HASH;
  var MEMBER_SESSION_URL = HUB_ORIGIN + '/api/kingdom/handoff/member-session';
  var API_ORIGIN = 'https://onemission-omni-chat.azurewebsites.net';
  var ME_URL = API_ORIGIN + '/api/membership-preview/me';
  var USAGE_API_URL = API_ORIGIN + '/api/membership-preview/me/usage';
  var REVOKE_URL = API_ORIGIN + '/api/membership-preview/session/revoke';
  var READY_EVENT = 'omf-chrome-ready';
  var DASH = '—';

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

  function readQueryValue(search, name) {
    var raw = String(search || '');
    if (raw.charAt(0) === '?') raw = raw.slice(1);
    if (!raw) return '';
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
      if (key !== name) continue;
      try {
        return decodeURIComponent(val);
      } catch (e2) {
        return val;
      }
    }
    return '';
  }

  function readQueryFlag(search) {
    return truthyFlag(readQueryValue(search, FLAG_NAME));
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
    if (truthyFlag(opts.tabOverride)) return true;
    return truthyFlag(opts.localOverride);
  }

  function resolveSampleMode(opts) {
    opts = opts || {};
    if (!isLocalReviewHost(opts.hostname)) return false;
    if (!resolveFlag(opts)) return false;
    return (
      truthyFlag(readQueryValue(opts.search, SAMPLE_FLAG)) ||
      truthyFlag(opts.sampleOverride) ||
      truthyFlag(opts.sampleTabOverride)
    );
  }

  function isLiveOverlayMember(member) {
    return !!(member && member.live_overlay === true);
  }

  function isFictionalSampleView(usageBody, opts) {
    opts = opts || {};
    if (opts.sample) return true;
    var member = usageBody && (usageBody.member || usageBody);
    if (isLiveOverlayMember(member)) return false;
    return !!(usageBody && usageBody.sample) || !!(member && member.sample);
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

  function isFiniteNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function moneyFromUsd(value) {
    if (value == null || value === '') return null;
    var n = typeof value === 'number' ? value : Number(value);
    if (!isFinite(n)) return null;
    return '$' + n.toFixed(2);
  }

  function moneyFromCents(value) {
    if (!isFiniteNumber(value) && !(typeof value === 'string' && value !== '' && isFinite(Number(value)))) {
      return null;
    }
    return moneyFromUsd(Number(value) / 100);
  }

  function formatWhen(iso) {
    if (!iso) return null;
    var date = new Date(iso);
    if (isNaN(date.getTime())) return null;
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: DISPLAY_TZ,
        timeZoneName: 'short',
      }).format(date);
    } catch (e) {
      return date.toISOString();
    }
  }

  function formatDay(iso) {
    if (!iso) return null;
    var date = new Date(iso);
    if (isNaN(date.getTime())) return null;
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: DISPLAY_TZ,
      }).format(date);
    } catch (e) {
      return date.toISOString();
    }
  }

  function isPreviewMemberToken(token) {
    var value = String(token || '');
    return value.indexOf('preview_') === 0 && value.indexOf('preview_steward_') !== 0;
  }

  function sessionExpired(expiresAt, now) {
    if (!expiresAt) return false;
    var end = Date.parse(expiresAt);
    if (!isFinite(end)) return true;
    return end <= (now || Date.now());
  }

  function defaultExpiryIso(now) {
    return new Date((now || Date.now()) + SESSION_TTL_MS).toISOString();
  }

  function creditValueNote(usageBody, member) {
    var label =
      (usageBody && usageBody.prepaid_balance_label) ||
      (member && member.prepaid_balance_label) ||
      '';
    if (label) return String(label);
    return 'Estimated credit value at $0.10 each. This may include free credits.';
  }

  function periodLabel(usageBody, member) {
    if (isLiveOverlayMember(member) || (usageBody && usageBody.this_period && usageBody.this_period.period_days === 7)) {
      return 'Last 7 days';
    }
    return 'This period';
  }

  function daysLeft(iso, now) {
    if (!iso) return null;
    var end = Date.parse(iso);
    if (!isFinite(end)) return null;
    var ms = end - (now || Date.now());
    if (ms <= 0) return 0;
    return Math.ceil(ms / 86400000);
  }

  function stripeStatus(member) {
    var existing = member && member.existing_membership;
    var raw =
      (existing && existing.stripe_subscription_status) ||
      (member && member.plan_status) ||
      '';
    return String(raw || '')
      .trim()
      .toLowerCase();
  }

  function isStripeTrial(member) {
    var status = stripeStatus(member);
    return status === 'trialing' || status === 'trial';
  }

  function isTemporaryFree(member) {
    if (!member) return false;
    if (member.live_overlay) return false;
    var plan = String(member.plan || '');
    var status = String(member.plan_status || '');
    return plan === 'free_temp' || status === 'free_active' || status === 'free_ended';
  }

  function isExistingMember(member) {
    if (!member) return false;
    if (member.live_overlay) return true;
    return String(member.plan_status || '') === 'existing';
  }

  function planLabel(member) {
    if (!member) return DASH;
    if (isTemporaryFree(member) && String(member.plan_status) !== 'free_ended') return 'Free';
    if (String(member.plan_status) === 'free_ended') return 'Free ended';
    if (isStripeTrial(member)) return 'Trial';
    var plan = String(
      (member.existing_membership && member.existing_membership.plan_tier) || member.plan || ''
    );
    if (plan === 'mem_basic_monthly' || (plan === 'basic' && member.billing_interval === 'month')) {
      return 'Basic monthly';
    }
    if (plan === 'mem_basic_annual' || (plan === 'basic' && member.billing_interval === 'year')) {
      return 'Basic annual';
    }
    if (plan === 'basic') return 'Basic';
    if (isExistingMember(member)) return plan && plan !== 'free' ? plan : 'Current plan';
    if (plan === 'joined' || plan === 'none' || plan === 'free') return 'Member';
    return plan || DASH;
  }

  function unavailableView(reason) {
    return {
      available: false,
      sample: false,
      reason: reason || 'Membership details are unavailable.',
      membershipValue: DASH,
      membershipHint: 'Unavailable',
      allowanceValue: DASH,
      allowanceHint: 'Unavailable',
      creditsValue: DASH,
      usageValue: DASH,
      usageHint: 'Last 7 days',
      panels: {},
    };
  }

  function buildStatusView(usageBody, opts) {
    opts = opts || {};
    if (!usageBody || usageBody.ok === false) return unavailableView(opts.reason);
    var member = usageBody.member || usageBody;
    if (!member || typeof member !== 'object') return unavailableView();
    var period = usageBody.this_period || {};
    var now = opts.now || Date.now();
    var tz = opts.timeZone;
    var sample = isFictionalSampleView(usageBody, opts);
    var previewNote = !sample && isLiveOverlayMember(member);
    var allowanceCents = member.allowance_left_cents;
    if (allowanceCents == null) allowanceCents = usageBody.allowance_left_cents;
    var allowanceUsd =
      member.allowance_left_usd != null
        ? moneyFromUsd(member.allowance_left_usd)
        : moneyFromCents(allowanceCents);
    var credits =
      member.prepaid_credits != null
        ? member.prepaid_credits
        : usageBody.prepaid_credits;
    var creditsText = isFiniteNumber(Number(credits)) && credits !== '' && credits != null ? String(credits) : null;
    if (credits != null && credits !== '' && !isFinite(Number(credits))) creditsText = null;
    var usageUsd =
      period.equivalent_cost_usd != null
        ? moneyFromUsd(period.equivalent_cost_usd)
        : moneyFromCents(period.equivalent_cost_cents);
    var freeEnd = member.free_ends_at || usageBody.free_period_end;
    var renewal = member.renewal_at || usageBody.renewal_at;
    var livePeriod = periodLabel(usageBody, member);
    var creditNote = creditValueNote(usageBody, member);
    var creditUsd =
      member.prepaid_balance_usd != null
        ? moneyFromUsd(member.prepaid_balance_usd)
        : usageBody.prepaid_balance_usd != null
          ? moneyFromUsd(usageBody.prepaid_balance_usd)
          : null;
    var left = daysLeft(freeEnd, now);
    var membershipHint = DASH;
    if (isTemporaryFree(member) && String(member.plan_status) !== 'free_ended' && left != null) {
      membershipHint = left + (left === 1 ? ' day left' : ' days left');
    } else if (isStripeTrial(member) && renewal) {
      membershipHint = 'Trial ends ' + (formatDay(renewal) || '');
    } else if (renewal) {
      membershipHint = 'Renews ' + (formatDay(renewal) || '');
    } else if (isExistingMember(member)) {
      membershipHint = 'Current plan';
    } else if (String(member.plan_status) === 'free_ended') {
      membershipHint = 'Free period ended';
    }

    var chargeNote;
    if (isTemporaryFree(member) && String(member.plan_status) !== 'free_ended') {
      chargeNote = 'No automatic charge when your free period ends.';
    } else if (isStripeTrial(member)) {
      chargeNote = 'This Stripe trial charges when it ends unless you cancel.';
    } else if (isExistingMember(member)) {
      chargeNote = 'Your existing membership stays as it is.';
    } else {
      chargeNote = 'Open usage history for plan details.';
    }

    var totalAllowance =
      member.free_allowance_cents != null
        ? moneyFromCents(member.free_allowance_cents)
        : usageBody.settings && usageBody.settings.free_allowance_usd
          ? moneyFromUsd(usageBody.settings.free_allowance_usd)
          : null;
    var meter = 0;
    if (isFiniteNumber(Number(allowanceCents)) && member.free_allowance_cents) {
      meter = Math.max(0, Math.min(100, (Number(allowanceCents) / Number(member.free_allowance_cents)) * 100));
    } else if (allowanceUsd && totalAllowance) {
      var leftN = Number(String(member.allowance_left_usd || usageBody.allowance_left_usd || ''));
      var totalN = Number(String((usageBody.settings && usageBody.settings.free_allowance_usd) || ''));
      if (isFinite(leftN) && isFinite(totalN) && totalN > 0) meter = Math.max(0, Math.min(100, (leftN / totalN) * 100));
    }

    return {
      available: true,
      sample: sample,
      preview: previewNote,
      membershipValue: planLabel(member),
      membershipHint: membershipHint,
      allowanceValue: allowanceUsd ? allowanceUsd + ' left' : DASH,
      allowanceHint: allowanceUsd ? 'Free allowance left' : 'Unavailable',
      allowanceMeter: meter,
      creditsValue: creditsText == null ? DASH : creditsText,
      usageValue: usageUsd || DASH,
      usageHint: livePeriod,
      panels: {
        membership: {
          title: 'Membership',
          lead: planLabel(member),
          rows: [
            ['Status', membershipHint],
            ['Free period ends', formatWhen(freeEnd) || DASH],
            ['Renewal', formatWhen(renewal) || DASH],
          ],
          note: chargeNote,
        },
        allowance: {
          title: 'Free allowance',
          lead: allowanceUsd ? allowanceUsd + ' left' : DASH,
          meter: meter,
          rows: [
            ['AI usage', period.ai_usage_count != null ? period.ai_usage_count + ' uses' : DASH],
            ['Text messages', period.sms_segments != null ? period.sms_segments + ' segments' : DASH],
            ['Free period ends', formatWhen(freeEnd) || DASH],
          ],
          note: isTemporaryFree(member)
            ? 'No automatic charge when your free period ends.'
            : isExistingMember(member)
              ? 'Existing members are not moved onto the temporary free level.'
              : 'Allowance details come from your membership record.',
        },
        credits: {
          title: 'Credits',
          lead: creditsText == null ? DASH : creditsText + ' credits',
          rows: [
            ['Estimated credit value', creditUsd || DASH],
          ],
          note: creditNote,
        },
        usage: {
          title: 'Usage',
          lead: usageUsd ? usageUsd + ' estimated' : DASH,
          periodLabel: livePeriod,
          rows: [
            ['Period', livePeriod],
            ['AI usage', period.ai_usage_count != null ? String(period.ai_usage_count) : DASH],
            ['Text messages', period.sms_segments != null ? String(period.sms_segments) : DASH],
            ['Measured cost', period.measured_cost_usd != null ? moneyFromUsd(period.measured_cost_usd) : DASH],
            ['Rounding', period.rounding_usd != null ? moneyFromUsd(period.rounding_usd) : DASH],
          ],
          note:
            livePeriod === 'Last 7 days'
              ? 'Estimated recorded usage for the last 7 days.'
              : 'Estimated cost for this period.',
        },
      },
    };
  }

  function sampleUsageBody() {
    return {
      ok: true,
      sample: true,
      estimated: true,
      member: {
        member_id: 'sample_local_review',
        display_name: 'Sample Member',
        sample: true,
        live_overlay: false,
        plan: 'free_temp',
        plan_status: 'free_active',
        billing_interval: null,
        free_ends_at: '2026-12-30T19:00:00-05:00',
        free_allowance_cents: 100,
        allowance_left_cents: 94,
        allowance_left_usd: '0.94',
        prepaid_credits: 0,
        renewal_at: null,
        auto_charge: false,
      },
      this_period: {
        ai_usage_count: 4,
        sms_segments: 2,
        measured_cost_usd: '0.05',
        rounding_usd: '0.01',
        equivalent_cost_usd: '0.06',
      },
      settings: { free_allowance_usd: '1.00', sample: true },
    };
  }

  var api = {
    FLAG_NAME: FLAG_NAME,
    SAMPLE_FLAG: SAMPLE_FLAG,
    CONFIG_FILE: CONFIG_FILE,
    LOCAL_STORAGE_KEY: LOCAL_STORAGE_KEY,
    TAB_FLAG_KEY: TAB_FLAG_KEY,
    TAB_SAMPLE_KEY: TAB_SAMPLE_KEY,
    SESSION_KEY: SESSION_KEY,
    SESSION_EXP_KEY: SESSION_EXP_KEY,
    REVOKE_URL: REVOKE_URL,
    DISPLAY_TZ: DISPLAY_TZ,
    USAGE_HASH: USAGE_HASH,
    LINK_ATTR: LINK_ATTR,
    HUB_ORIGIN: HUB_ORIGIN,
    PROFILE_URL: PROFILE_URL,
    USAGE_URL: USAGE_URL,
    MEMBER_SESSION_URL: MEMBER_SESSION_URL,
    API_ORIGIN: API_ORIGIN,
    ME_URL: ME_URL,
    USAGE_API_URL: USAGE_API_URL,
    READY_EVENT: READY_EVENT,
    truthyFlag: truthyFlag,
    isLocalReviewHost: isLocalReviewHost,
    readQueryFlag: readQueryFlag,
    configEnabled: configEnabled,
    resolveFlag: resolveFlag,
    resolveSampleMode: resolveSampleMode,
    isLiveOverlayMember: isLiveOverlayMember,
    isFictionalSampleView: isFictionalSampleView,
    usageHref: usageHref,
    findAuthControl: findAuthControl,
    applyUsageLink: applyUsageLink,
    configSrcFrom: configSrcFrom,
    PREVIEW_CSS: PREVIEW_CSS,
    buildStatusView: buildStatusView,
    sampleUsageBody: sampleUsageBody,
    isTemporaryFree: isTemporaryFree,
    isStripeTrial: isStripeTrial,
    isExistingMember: isExistingMember,
    unavailableView: unavailableView,
    isPreviewMemberToken: isPreviewMemberToken,
    sessionExpired: sessionExpired,
    formatWhen: formatWhen,
    creditValueNote: creditValueNote,
    periodLabel: periodLabel,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (typeof document === 'undefined') return;

  var win = root;
  if (win.__omniMembershipPreviewBooted) return;
  win.__omniMembershipPreviewBooted = true;

  var pendingHandoff = '';
  try {
    pendingHandoff = String(win.__omniKingdomHandoffToken || '');
  } catch (e) {
    pendingHandoff = '';
  }

  var state = {
    config: { OMNI_MEMBERSHIP_PREVIEW: false },
    enabled: false,
    sample: false,
    view: unavailableView(),
    openPanel: '',
    loading: false,
  };

  function localOverride() {
    try {
      return win.localStorage.getItem(LOCAL_STORAGE_KEY);
    } catch (e) {
      return null;
    }
  }

  function tabValue(key) {
    try {
      return win.sessionStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function persistTabFlag(key, on) {
    try {
      if (on) win.sessionStorage.setItem(key, '1');
    } catch (e) {
      /* tab storage unavailable */
    }
  }

  function refreshFlag() {
    var loc = win.location || {};
    var localHost = isLocalReviewHost(loc.hostname);
    if (localHost && readQueryFlag(loc.search)) persistTabFlag(TAB_FLAG_KEY, true);
    if (localHost && truthyFlag(readQueryValue(loc.search, SAMPLE_FLAG))) {
      persistTabFlag(TAB_FLAG_KEY, true);
      persistTabFlag(TAB_SAMPLE_KEY, true);
    }
    var opts = {
      config: state.config,
      hostname: loc.hostname,
      search: loc.search,
      localOverride: localOverride(),
      tabOverride: localHost ? tabValue(TAB_FLAG_KEY) : null,
      sampleTabOverride: localHost ? tabValue(TAB_SAMPLE_KEY) : null,
    };
    state.enabled = resolveFlag(opts);
    state.sample = resolveSampleMode(opts);
    return state.enabled;
  }

  function readPreviewSession() {
    try {
      var token = win.sessionStorage.getItem(SESSION_KEY) || '';
      var expiresAt = win.sessionStorage.getItem(SESSION_EXP_KEY) || '';
      if (!token) return '';
      if (!isPreviewMemberToken(token) || sessionExpired(expiresAt)) {
        clearPreviewSession();
        revokePreviewSession(token);
        return '';
      }
      return token;
    } catch (e) {
      return '';
    }
  }

  function writePreviewSession(token, expiresAt) {
    try {
      if (token && isPreviewMemberToken(token)) {
        win.sessionStorage.setItem(SESSION_KEY, token);
        win.sessionStorage.setItem(SESSION_EXP_KEY, expiresAt || defaultExpiryIso());
      } else {
        win.sessionStorage.removeItem(SESSION_KEY);
        win.sessionStorage.removeItem(SESSION_EXP_KEY);
      }
    } catch (e) {
      /* tab storage unavailable */
    }
  }

  function clearPreviewSession() {
    writePreviewSession('');
    pendingHandoff = '';
    try {
      delete win.__omniKingdomHandoffToken;
    } catch (e) {
      win.__omniKingdomHandoffToken = '';
    }
  }

  function revokePreviewSession(token) {
    if (!isPreviewMemberToken(token) || !win.fetch) return;
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = win.setTimeout(function () {
      if (controller) controller.abort();
    }, REVOKE_TIMEOUT_MS);
    try {
      win
        .fetch(REVOKE_URL, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + token,
            Accept: 'application/json',
          },
          credentials: 'omit',
          mode: 'cors',
          cache: 'no-store',
          keepalive: true,
          signal: controller ? controller.signal : undefined,
        })
        .catch(function () {})
        .then(function () {
          win.clearTimeout(timer);
        });
    } catch (e) {
      win.clearTimeout(timer);
    }
  }

  function signOutPreview() {
    var token = '';
    try {
      token = win.sessionStorage.getItem(SESSION_KEY) || '';
    } catch (e) {
      token = '';
    }
    clearPreviewSession();
    revokePreviewSession(token);
  }

  function ensureCss() {
    if (!document.head || document.getElementById('omni-membership-preview-css')) return;
    var style = document.createElement('style');
    style.id = 'omni-membership-preview-css';
    style.textContent =
      PREVIEW_CSS +
      '.omni-status-wrap{display:none;}' +
      'html[data-omni-status-bar="1"] .omni-status-desktop{display:none;}' +
      'html[data-omni-status-bar="1"] .omni-status-mobile{display:none;}' +
      '.omni-status-bar{display:flex;align-items:stretch;justify-content:space-between;gap:0.35rem;' +
      'max-width:42rem;margin:0.65rem auto 0;padding:0.45rem 0.55rem;border:1px solid rgba(148,163,184,0.22);' +
      'border-radius:999px;background:rgba(15,23,42,0.92);box-shadow:0 8px 24px rgba(0,0,0,0.25);}' +
      '.omni-status-item{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:0.4rem;border:0;background:transparent;' +
      'color:#e5e7eb;cursor:pointer;padding:0.25rem 0.35rem;border-radius:999px;text-align:left;}' +
      '.omni-status-item:hover,.omni-status-item[aria-expanded="true"]{background:rgba(148,163,184,0.12);}' +
      '.omni-status-item:focus-visible{outline:2px solid #93c5fd;outline-offset:2px;}' +
      '.omni-status-ico{width:1.35rem;height:1.35rem;flex:0 0 auto;}' +
      '.omni-status-copy{min-width:0;}' +
      '.omni-status-value{display:block;font-size:0.78rem;font-weight:600;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.omni-status-hint{display:block;font-size:0.65rem;color:#94a3b8;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.omni-status-meter{display:block;height:0.22rem;margin-top:0.18rem;border-radius:99px;background:rgba(148,163,184,0.25);overflow:hidden;}' +
      '.omni-status-meter>span{display:block;height:100%;background:#34d399;}' +
      '.omni-status-panel{position:absolute;z-index:50;width:min(22rem,calc(100vw - 1.5rem));padding:1rem 1rem 0.9rem;' +
      'border:1px solid rgba(148,163,184,0.25);border-radius:1rem;background:#0f172a;color:#e5e7eb;' +
      'box-shadow:0 16px 40px rgba(0,0,0,0.4);}' +
      '.omni-status-panel h2{margin:0 1.5rem 0.4rem 0;font-size:1rem;}' +
      '.omni-status-lead{margin:0 0 0.6rem;font-size:1.45rem;font-weight:700;color:#6ee7b7;}' +
      '.omni-status-panel dl{margin:0;}' +
      '.omni-status-panel dl div{display:flex;justify-content:space-between;gap:0.75rem;padding:0.35rem 0;border-top:1px solid rgba(148,163,184,0.15);font-size:0.85rem;}' +
      '.omni-status-panel dt{color:#94a3b8;}' +
      '.omni-status-note{margin:0.7rem 0;font-size:0.8rem;color:#cbd5e1;}' +
      '.omni-status-close{position:absolute;top:0.55rem;right:0.55rem;width:2rem;height:2rem;border:0;border-radius:999px;background:transparent;color:#e5e7eb;cursor:pointer;}' +
      '.omni-status-history{display:block;text-align:center;margin-top:0.4rem;padding:0.65rem;border-radius:0.7rem;background:#1e293b;color:#e5e7eb;text-decoration:none;}' +
      '.omni-status-sample{margin:0.35rem auto 0;max-width:42rem;text-align:center;font-size:0.7rem;color:#94a3b8;}' +
      '.omni-status-refresh{display:flex;gap:0.6rem;flex-wrap:wrap;justify-content:center;margin:0.4rem auto 0;}' +
      '.omni-status-refresh a{color:#93c5fd;font-size:0.8rem;}' +
      '@media (min-width:768px){html[data-omni-status-bar="1"] .omni-status-desktop{display:block;position:relative;padding:0 1rem 0.4rem;}}' +
      '@media (max-width:767px){' +
      'html[data-omni-status-bar="1"] body{padding-bottom:calc(7.2rem + env(safe-area-inset-bottom,0px));}' +
      'html[data-omni-status-bar="1"] .omni-status-mobile{display:block;position:fixed;left:0;right:0;bottom:0;z-index:45;' +
      'padding:0.4rem 0.55rem calc(0.4rem + env(safe-area-inset-bottom,0px));background:rgba(10,15,20,0.94);}' +
      '.omni-status-mobile .omni-status-bar{margin:0;border-radius:1rem;gap:0.15rem;padding:0.4rem 0.3rem;}' +
      '.omni-status-mobile .omni-status-hint{display:block;font-size:0.62rem;}' +
      '.omni-status-mobile .omni-status-value{font-size:0.78rem;}' +
      '.omni-status-mobile .omni-status-item{flex-direction:column;align-items:center;text-align:center;gap:0.12rem;padding:0.15rem 0.1rem;}' +
      '.omni-status-mobile .omni-status-copy{width:100%;}' +
      '.omni-status-mobile .omni-status-value,.omni-status-mobile .omni-status-hint{overflow:visible;text-overflow:clip;white-space:nowrap;}' +
      '.omni-status-panel.omni-status-sheet{position:fixed;left:0.75rem;right:0.75rem;width:auto;}' +
      '@media (max-width:379px){' +
      '.omni-status-mobile .omni-status-value{font-size:0.72rem;}' +
      '.omni-status-mobile .omni-status-hint{font-size:0.58rem;}' +
      '.omni-status-mobile .omni-status-ico{width:1.15rem;height:1.15rem;}' +
      '}' +
      '}';
    document.head.appendChild(style);
  }

  function iconSvg(kind) {
    if (kind === 'membership') {
      return '<svg class="omni-status-ico" viewBox="0 0 24 24" fill="none" stroke="#c4b5fd" stroke-width="1.8" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6l7-3z"/></svg>';
    }
    if (kind === 'allowance') {
      return '<svg class="omni-status-ico" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="1.8" aria-hidden="true"><rect x="3" y="8" width="16" height="8" rx="2"/><path d="M19 11h2v2h-2"/><path d="M6 12h8"/></svg>';
    }
    if (kind === 'credits') {
      return '<svg class="omni-status-ico" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.5c.6-.7 1.5-1 2.5-1 1.4 0 2.5.7 2.5 1.8S13.4 13 12 13s-2.5.6-2.5 1.8 1.1 1.8 2.5 1.8c1 0 1.9-.3 2.5-1"/></svg>';
    }
    return '<svg class="omni-status-ico" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" stroke-width="1.8" aria-hidden="true"><path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 15v-4"/><path d="M12 15V8"/><path d="M16 15v-6"/></svg>';
  }

  function compactMoney(value) {
    return String(value || '').replace(/\s+left$/i, '');
  }

  function barHtml(view, compact) {
    var allowanceValue = compact ? compactMoney(view.allowanceValue) : view.allowanceValue;
    var items = [
      ['membership', view.membershipValue, view.membershipHint],
      ['allowance', allowanceValue, compact ? 'Free left' : view.allowanceHint],
      ['credits', view.creditsValue, 'Credits'],
      [
        'usage',
        view.usageValue,
        view.usageHint === 'Last 7 days' ? 'Last 7 days' : compact ? 'Used' : 'Used this period',
      ],
    ];
    return (
      '<div class="omni-status-bar" role="toolbar" aria-label="Membership status">' +
      items
        .map(function (item) {
          var meter =
            item[0] === 'allowance'
              ? '<span class="omni-status-meter" aria-hidden="true"><span style="width:' +
                String(view.allowanceMeter || 0) +
                '%"></span></span>'
              : '';
          return (
            '<button type="button" class="omni-status-item" data-status-panel="' +
            item[0] +
            '" aria-expanded="false">' +
            iconSvg(item[0]) +
            '<span class="omni-status-copy"><span class="omni-status-value">' +
            escapeHtml(item[1]) +
            '</span><span class="omni-status-hint">' +
            escapeHtml(item[2]) +
            '</span>' +
            meter +
            '</span></button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/"/g, '&quot;');
  }

  function ensureMount() {
    var desktop = document.getElementById('omni-status-desktop');
    if (!desktop) {
      desktop = document.createElement('div');
      desktop.id = 'omni-status-desktop';
      desktop.className = 'omni-status-wrap omni-status-desktop';
      var header = document.querySelector('header');
      if (header && header.parentNode) header.parentNode.insertBefore(desktop, header.nextSibling);
      else document.body.insertBefore(desktop, document.body.firstChild);
    }
    var mobile = document.getElementById('omni-status-mobile');
    if (!mobile) {
      mobile = document.createElement('div');
      mobile.id = 'omni-status-mobile';
      mobile.className = 'omni-status-wrap omni-status-mobile';
      document.body.appendChild(mobile);
    }
    return { desktop: desktop, mobile: mobile };
  }

  function closePanel() {
    state.openPanel = '';
    var panels = document.querySelectorAll('.omni-status-panel');
    for (var i = 0; i < panels.length; i++) {
      if (panels[i].parentNode) panels[i].parentNode.removeChild(panels[i]);
    }
    var buttons = document.querySelectorAll('[data-status-panel]');
    for (var j = 0; j < buttons.length; j++) buttons[j].setAttribute('aria-expanded', 'false');
  }

  function openPanel(kind, anchor) {
    if (state.openPanel === kind) {
      closePanel();
      return;
    }
    closePanel();
    var view = state.view || unavailableView();
    var panelData = (view.panels && view.panels[kind]) || {
      title: 'Membership',
      lead: DASH,
      rows: [],
      note: view.reason || 'Membership details are unavailable.',
    };
    var panel = document.createElement('div');
    panel.className = 'omni-status-panel' + (win.matchMedia && win.matchMedia('(max-width:767px)').matches ? ' omni-status-sheet' : '');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', panelData.title);
    var rows = (panelData.rows || [])
      .map(function (row) {
        return '<div><dt>' + escapeHtml(row[0]) + '</dt><dd>' + escapeHtml(row[1]) + '</dd></div>';
      })
      .join('');
    var meter =
      kind === 'allowance'
        ? '<div class="omni-status-meter" aria-hidden="true"><span style="width:' +
          String(panelData.meter || 0) +
          '%"></span></div>'
        : '';
    panel.innerHTML =
      '<button type="button" class="omni-status-close" aria-label="Close">×</button>' +
      '<h2>' +
      escapeHtml(panelData.title) +
      '</h2>' +
      '<p class="omni-status-lead">' +
      escapeHtml(panelData.lead) +
      '</p>' +
      meter +
      '<dl>' +
      rows +
      '</dl>' +
      '<p class="omni-status-note">' +
      escapeHtml(panelData.note || '') +
      '</p>' +
      (view.sample
        ? '<p class="omni-status-note">Sample</p>'
        : view.preview
          ? '<p class="omni-status-note">Preview</p>'
          : '') +
      '<a class="omni-status-history" href="' +
      USAGE_URL +
      '">View usage history</a>';
    var host = anchor && anchor.closest ? anchor.closest('.omni-status-wrap') : null;
    (host || document.body).appendChild(panel);
    if (host && host.classList.contains('omni-status-desktop') && anchor) {
      var rect = anchor.getBoundingClientRect();
      var hostRect = host.getBoundingClientRect();
      panel.style.top = rect.bottom - hostRect.top + 10 + 'px';
      panel.style.left = Math.max(8, rect.left - hostRect.left - 40) + 'px';
    }
    if (panel.classList.contains('omni-status-sheet')) {
      var mobileBar = document.querySelector('.omni-status-mobile .omni-status-bar');
      if (mobileBar) {
        var barTop = mobileBar.getBoundingClientRect().top;
        panel.style.bottom = Math.max(12, win.innerHeight - barTop + 12) + 'px';
      }
    }
    state.openPanel = kind;
    var buttons = document.querySelectorAll('[data-status-panel="' + kind + '"]');
    for (var i = 0; i < buttons.length; i++) buttons[i].setAttribute('aria-expanded', 'true');
    var closeBtn = panel.querySelector('.omni-status-close');
    if (closeBtn) closeBtn.addEventListener('click', closePanel);
  }

  function bindBar(rootEl) {
    rootEl.onclick = function (event) {
      var btn = event.target.closest ? event.target.closest('[data-status-panel]') : null;
      if (!btn) return;
      openPanel(btn.getAttribute('data-status-panel'), btn);
    };
  }

  function renderBar() {
    var mount = ensureMount();
    var view = state.view || unavailableView();
    var sample = view.sample
      ? '<p class="omni-status-sample">Sample</p>'
      : view.preview
        ? '<p class="omni-status-sample">Preview</p>'
        : '';
    var refresh = '';
    if (!view.available && !state.sample) {
      var signIn = '';
      try {
        signIn = win.omniKingdomAuth ? '' : '';
      } catch (e) {
        signIn = '';
      }
      var returnUrl = String(win.location.origin || '') + String(win.location.pathname || '/') + String(win.location.search || '');
      var href =
        HUB_ORIGIN + '/api/kingdom/handoff/start?return=' + encodeURIComponent(returnUrl);
      refresh =
        '<div class="omni-status-refresh"><a href="' +
        href +
        '">Refresh sign-in</a><a href="' +
        USAGE_URL +
        '">Open My usage</a></div>';
    }
    mount.desktop.innerHTML = barHtml(view, false) + sample + refresh;
    mount.mobile.innerHTML = barHtml(view, true) + sample + refresh;
    bindBar(mount.desktop);
    bindBar(mount.mobile);
    if (state.openPanel) {
      var btn = document.querySelector('.omni-status-desktop [data-status-panel="' + state.openPanel + '"]');
      if (win.matchMedia && win.matchMedia('(max-width:767px)').matches) {
        btn = document.querySelector('.omni-status-mobile [data-status-panel="' + state.openPanel + '"]');
      }
      var keep = state.openPanel;
      state.openPanel = '';
      if (btn) openPanel(keep, btn);
    }
  }

  function hideBar() {
    closePanel();
    if (document.documentElement) document.documentElement.removeAttribute('data-omni-status-bar');
    var desktop = document.getElementById('omni-status-desktop');
    var mobile = document.getElementById('omni-status-mobile');
    if (desktop && desktop.parentNode) desktop.parentNode.removeChild(desktop);
    if (mobile && mobile.parentNode) mobile.parentNode.removeChild(mobile);
  }

  function exchangeMemberSession(token) {
    if (!token) return Promise.resolve(null);
    return win
      .fetch(MEMBER_SESSION_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain',
          Accept: 'application/json',
        },
        credentials: 'omit',
        mode: 'cors',
        cache: 'no-store',
        body: JSON.stringify({ token: token }),
      })
      .then(function (res) {
        if (!res || !res.ok) return null;
        return res.json().then(function (body) {
          if (!body || body.ok !== true || body.role !== 'member') return null;
          if (typeof body.session_token !== 'string' || !isPreviewMemberToken(body.session_token)) return null;
          return {
            token: body.session_token,
            expiresAt: typeof body.expires_at === 'string' && body.expires_at ? body.expires_at : defaultExpiryIso(),
          };
        });
      })
      .catch(function () {
        return null;
      });
  }

  function fetchUsage(sessionToken) {
    return win
      .fetch(USAGE_API_URL, {
        method: 'GET',
        headers: {
          Authorization: 'Bearer ' + sessionToken,
          Accept: 'application/json',
        },
        credentials: 'omit',
        mode: 'cors',
        cache: 'no-store',
      })
      .then(function (res) {
        if (!res) return { status: 0, body: null };
        if (!res.ok) return { status: res.status, body: null };
        return res.json().then(function (body) {
          return { status: res.status, body: body };
        });
      })
      .catch(function () {
        return { status: 0, body: null };
      });
  }

  function loadMemberView() {
    if (state.sample) {
      state.view = buildStatusView(sampleUsageBody(), {
        sample: true,
      });
      return Promise.resolve(state.view);
    }
    var existing = readPreviewSession();
    var tokenPromise = existing
      ? Promise.resolve(existing)
      : exchangeMemberSession(pendingHandoff).then(function (minted) {
          pendingHandoff = '';
          try {
            delete win.__omniKingdomHandoffToken;
          } catch (e) {
            win.__omniKingdomHandoffToken = '';
          }
          if (minted && minted.token) writePreviewSession(minted.token, minted.expiresAt);
          return minted && minted.token ? minted.token : '';
        });
    return tokenPromise.then(function (sessionToken) {
      if (!sessionToken) {
        state.view = unavailableView('Refresh sign-in to load your membership status.');
        return state.view;
      }
      return fetchUsage(sessionToken).then(function (result) {
        if (!result || result.status === 401) {
          clearPreviewSession();
          state.view = unavailableView('Refresh sign-in to load your membership status.');
          return state.view;
        }
        if (!result.body) {
          state.view = unavailableView('Membership details are unavailable.');
          return state.view;
        }
        state.view = buildStatusView(result.body, {
          sample: false,
        });
        return state.view;
      });
    });
  }

  function paint() {
    refreshFlag();
    var shell = findAuthControl(document);
    var isIn = signedIn(shell);
    if (!state.enabled) {
      applyUsageLink(document, false, USAGE_URL);
      hideBar();
      return;
    }
    ensureCss();
    applyUsageLink(document, true, USAGE_URL);
    if (!isIn) {
      signOutPreview();
      hideBar();
      return;
    }
    if (document.documentElement) document.documentElement.setAttribute('data-omni-status-bar', '1');
    if (state.loading) return;
    state.loading = true;
    loadMemberView()
      .then(function () {
        state.loading = false;
        if (!state.enabled || !signedIn(findAuthControl(document))) {
          hideBar();
          return;
        }
        renderBar();
      })
      .catch(function () {
        state.loading = false;
        state.view = unavailableView();
        renderBar();
      });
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
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closePanel();
    });
    document.addEventListener('click', function (event) {
      if (!state.openPanel) return;
      var t = event.target;
      if (t && t.closest && (t.closest('.omni-status-panel') || t.closest('[data-status-panel]'))) return;
      closePanel();
    });
    document.addEventListener('click', function (event) {
      var a = event.target && event.target.closest ? event.target.closest('a') : null;
      if (a && /sign out/i.test(String(a.textContent || ''))) signOutPreview();
    });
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
