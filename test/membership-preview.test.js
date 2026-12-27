'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const preview = require('../js/membership-preview.js');
const auth = require('../js/omni-kingdom-auth.js');

const ROOT = path.join(__dirname, '..');
const HUB = 'https://onemissionnetworkandinstitute.org';

function makeClassList(names) {
  const list = (names || []).slice();
  list.contains = function (name) {
    return list.indexOf(name) !== -1;
  };
  return list;
}

function createNode(tag) {
  const node = {
    tagName: String(tag || 'div').toUpperCase(),
    id: '',
    className: '',
    classList: makeClassList([]),
    attrs: {},
    children: [],
    parentNode: null,
    parentElement: null,
    textContent: '',
    href: '',
  };
  node.setAttribute = function (key, value) {
    node.attrs[key] = String(value);
    if (key === 'id') node.id = String(value);
    if (key === 'class') {
      node.className = String(value);
      node.classList.length = 0;
      String(value)
        .split(/\s+/)
        .filter(Boolean)
        .forEach(function (name) {
          node.classList.push(name);
        });
    }
  };
  node.getAttribute = function (key) {
    return Object.prototype.hasOwnProperty.call(node.attrs, key) ? node.attrs[key] : null;
  };
  node.hasAttribute = function (key) {
    return Object.prototype.hasOwnProperty.call(node.attrs, key);
  };
  node.appendChild = function (child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = node;
    child.parentElement = node;
    node.children.push(child);
    return child;
  };
  node.insertBefore = function (child, before) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = node;
    child.parentElement = node;
    const index = before ? node.children.indexOf(before) : -1;
    if (index < 0) node.children.push(child);
    else node.children.splice(index, 0, child);
    return child;
  };
  node.removeChild = function (child) {
    const index = node.children.indexOf(child);
    if (index >= 0) node.children.splice(index, 1);
    child.parentNode = null;
    child.parentElement = null;
    return child;
  };
  node.querySelector = function (selector) {
    return queryAll(node, selector)[0] || null;
  };
  node.querySelectorAll = function (selector) {
    return queryAll(node, selector);
  };
  return node;
}

function descendants(node, out) {
  const list = out || [];
  node.children.forEach(function (child) {
    list.push(child);
    descendants(child, list);
  });
  return list;
}

function matches(node, selector) {
  if (selector.charAt(0) === '[') {
    const inner = selector.slice(1, -1);
    const eq = inner.indexOf('=');
    if (eq === -1) return node.hasAttribute(inner);
    const key = inner.slice(0, eq);
    const raw = inner.slice(eq + 1).replace(/^["']|["']$/g, '');
    return node.getAttribute(key) === raw;
  }
  return node.tagName === selector.toUpperCase();
}

function queryAll(root, selector) {
  return descendants(root).filter(function (node) {
    return matches(node, selector);
  });
}

function createDocument() {
  const doc = createNode('#document');
  const body = createNode('body');
  doc.body = body;
  doc.appendChild(body);
  doc.createElement = function (tag) {
    return createNode(tag);
  };
  return doc;
}

function signedInShell(doc) {
  const shell = doc.createElement('nav');
  shell.setAttribute('data-omni-kingdom-auth', 'in');
  const name = doc.createElement('a');
  name.href = auth.PROFILE_URL;
  name.textContent = 'Tim';
  name.className = 'omni-kingdom-name';
  const out = doc.createElement('a');
  out.href = auth.signOutUrl('https://onemissionfoundation.org/');
  out.textContent = 'Sign out';
  out.className = 'omni-kingdom-action';
  shell.appendChild(name);
  shell.appendChild(out);
  doc.body.appendChild(shell);
  return shell;
}

function signedOutShell(doc) {
  const shell = doc.createElement('nav');
  shell.setAttribute('data-omni-kingdom-auth', 'out');
  const inn = doc.createElement('a');
  inn.href = auth.signInUrl('https://onemissionfoundation.org/');
  inn.textContent = 'Sign in';
  shell.appendChild(inn);
  doc.body.appendChild(shell);
  return shell;
}

test('usage URL follows the existing hub profile.html convention', function () {
  assert.equal(auth.PROFILE_URL, HUB + '/profile.html');
  assert.equal(preview.PROFILE_URL, auth.PROFILE_URL);
  assert.equal(preview.USAGE_URL, HUB + '/profile.html#my-usage');
  assert.equal(preview.usageHref(auth.PROFILE_URL), preview.USAGE_URL);
  assert.equal(preview.usageHref(auth.PROFILE_URL + '#other'), preview.USAGE_URL);
});

test('flag parser matches the membership preview contract', function () {
  ['1', 'true', 'yes', 'on', 'TRUE', true].forEach(function (value) {
    assert.equal(preview.truthyFlag(value), true, String(value));
  });
  ['', '0', 'false', 'off', 'no', null, undefined].forEach(function (value) {
    assert.equal(preview.truthyFlag(value), false, String(value));
  });
});

test('committed config keeps OMNI_MEMBERSHIP_PREVIEW off', function () {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'js/membership-preview-config.json'), 'utf8'));
  assert.equal(config.OMNI_MEMBERSHIP_PREVIEW, false);
  assert.equal(preview.configEnabled(config), false);
  assert.equal(
    preview.resolveFlag({
      config: config,
      hostname: 'onemissionfoundation.org',
      search: '?OMNI_MEMBERSHIP_PREVIEW=1',
      localOverride: '1',
    }),
    false
  );
  assert.equal(
    preview.resolveFlag({
      config: config,
      hostname: 'www.onemissionfoundation.org',
      search: '',
    }),
    false
  );
});

test('localhost can enable the preview for Tim without changing production hosts', function () {
  const config = { OMNI_MEMBERSHIP_PREVIEW: false };
  assert.equal(preview.isLocalReviewHost('127.0.0.1'), true);
  assert.equal(preview.isLocalReviewHost('localhost'), true);
  assert.equal(preview.isLocalReviewHost('onemissionfoundation.org'), false);
  assert.equal(preview.readQueryFlag('?OMNI_MEMBERSHIP_PREVIEW=1'), true);
  assert.equal(
    preview.resolveFlag({
      config: config,
      hostname: '127.0.0.1',
      search: '?OMNI_MEMBERSHIP_PREVIEW=1',
    }),
    true
  );
  assert.equal(
    preview.resolveFlag({
      config: config,
      hostname: 'localhost',
      search: '',
      localOverride: '1',
    }),
    true
  );
  assert.equal(
    preview.resolveFlag({
      config: config,
      hostname: '127.0.0.1',
      search: '',
      tabOverride: '1',
    }),
    true
  );
  assert.equal(
    preview.resolveFlag({
      config: config,
      hostname: 'onemissionfoundation.org',
      search: '',
      tabOverride: '1',
    }),
    false
  );
  assert.equal(
    preview.resolveFlag({
      config: config,
      hostname: 'one-mission-foundation-git-preview.vercel.app',
      search: '?OMNI_MEMBERSHIP_PREVIEW=1',
      localOverride: '1',
    }),
    false
  );
});

test('flag off leaves the signed-in account control unchanged', function () {
  const doc = createDocument();
  const shell = signedInShell(doc);
  assert.equal(preview.applyUsageLink(doc, false, preview.USAGE_URL), null);
  assert.deepEqual(
    shell.children.map(function (child) {
      return child.textContent;
    }),
    ['Tim', 'Sign out']
  );
  assert.equal(shell.children[0].href, auth.PROFILE_URL);
});

test('flag on adds My usage only for a signed-in member', function () {
  const doc = createDocument();
  const shell = signedInShell(doc);
  const link = preview.applyUsageLink(doc, true, preview.USAGE_URL);
  assert.ok(link);
  assert.equal(link.textContent, 'My usage');
  assert.equal(link.href, HUB + '/profile.html#my-usage');
  assert.deepEqual(
    shell.children.map(function (child) {
      return child.textContent;
    }),
    ['Tim', 'My usage', 'Sign out']
  );
  preview.applyUsageLink(doc, true, preview.USAGE_URL);
  assert.equal(shell.children.length, 3);

  const outDoc = createDocument();
  const outShell = signedOutShell(outDoc);
  assert.equal(preview.applyUsageLink(outDoc, true, preview.USAGE_URL), null);
  assert.deepEqual(
    outShell.children.map(function (child) {
      return child.textContent;
    }),
    ['Sign in']
  );
});

test('turning the flag off removes a previously added My usage link', function () {
  const doc = createDocument();
  const shell = signedInShell(doc);
  preview.applyUsageLink(doc, true, preview.USAGE_URL);
  preview.applyUsageLink(doc, false, preview.USAGE_URL);
  assert.deepEqual(
    shell.children.map(function (child) {
      return child.textContent;
    }),
    ['Tim', 'Sign out']
  );
});

test('preview script never writes usage, never embeds secrets, and reads own usage only', function () {
  const script = fs.readFileSync(path.join(ROOT, 'js/membership-preview.js'), 'utf8');
  assert.equal(script.includes('/api/membership-preview/me/usage'), true);
  assert.equal(script.includes('/api/kingdom/handoff/member-session'), true);
  assert.equal(script.includes('/me/usage/record'), false);
  assert.equal(script.includes('/me/join'), false);
  assert.equal(script.includes('/me/free-level/start'), false);
  assert.equal(script.includes('X-OMNI-Admin-Secret'), false);
  assert.equal(script.includes('OMNI_ADMIN_SECRET'), false);
  assert.equal(/sk_live|sk_test/.test(script), false);
  assert.equal(script.includes('console.log'), false);
  const chrome = fs.readFileSync(path.join(ROOT, 'js/site-chrome.js'), 'utf8');
  assert.equal(chrome.includes('membership-preview.js'), true);
  const htmlFiles = fs.readdirSync(ROOT).filter(function (name) {
    return name.endsWith('.html');
  });
  htmlFiles.forEach(function (name) {
    const text = fs.readFileSync(path.join(ROOT, name), 'utf8');
    assert.equal(text.includes('js/site-chrome.js'), true, name);
    assert.equal(/donate|stripe|paypal/i.test(text), false, name);
  });
});

test('existing HTML pages, registry nav, and kingdom auth stay in place', function () {
  const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'site-registry.json'), 'utf8'));
  const labels = registry.chrome.nav.map(function (item) {
    return item.label;
  });
  assert.deepEqual(labels, ['Posture', 'Lenses', 'Practices', 'Place', 'Refused', 'Network', 'Join']);
  const authSrc = fs.readFileSync(path.join(ROOT, 'js/omni-kingdom-auth.js'), 'utf8');
  assert.equal(authSrc.includes("var PROFILE_URL = HUB_ORIGIN + '/profile.html';"), true);
  assert.equal(authSrc.includes("text: 'Sign in'"), true);
  assert.equal(authSrc.includes("text: 'Sign out'"), true);
  [
    'index.html',
    'posture.html',
    'lenses.html',
    'practices.html',
    'place.html',
    'refused.html',
    'network.html',
  ].forEach(function (name) {
    assert.equal(fs.existsSync(path.join(ROOT, name)), true, name);
  });
});

test('status view uses API values and never invents zeros for missing data', function () {
  const missing = preview.buildStatusView({ ok: true, member: { plan: 'free_temp', plan_status: 'free_active' } });
  assert.equal(missing.allowanceValue, '—');
  assert.equal(missing.creditsValue, '—');
  assert.equal(missing.usageValue, '—');

  const sample = preview.buildStatusView(preview.sampleUsageBody(), {
    sample: true,
    now: Date.parse('2026-12-26T19:00:00-05:00'),
    timeZone: 'America/New_York',
  });
  assert.equal(sample.available, true);
  assert.equal(sample.sample, true);
  assert.equal(sample.membershipValue, 'Free');
  assert.equal(sample.membershipHint, '4 days left');
  assert.equal(sample.allowanceValue, '$0.94 left');
  assert.equal(sample.creditsValue, '0');
  assert.equal(sample.usageValue, '$0.06');
  assert.match(sample.panels.allowance.note, /No automatic charge/);
  assert.match(sample.panels.allowance.rows[2][1], /EST|EDT/);
  assert.match(sample.panels.allowance.rows[2][1], /Dec 30/);
});

test('existing members and Stripe trials are labeled correctly', function () {
  const existing = preview.buildStatusView({
    ok: true,
    member: {
      live_overlay: true,
      plan: 'basic',
      plan_status: 'existing',
      billing_interval: 'month',
      prepaid_credits: 12,
      existing_membership: { plan_tier: 'basic', payg_credits: 12, stripe_subscription_status: 'active' },
    },
    this_period: { equivalent_cost_usd: '0.20', ai_usage_count: 1, sms_segments: 0 },
  });
  assert.equal(preview.isExistingMember({ live_overlay: true, plan_status: 'existing' }), true);
  assert.equal(preview.isTemporaryFree({ live_overlay: true, plan: 'free_temp', plan_status: 'free_active' }), false);
  assert.equal(existing.membershipHint, 'Current plan');
  assert.match(existing.panels.membership.note, /existing membership/i);
  assert.equal(existing.creditsValue, '12');

  const trial = preview.buildStatusView({
    ok: true,
    member: {
      plan: 'mem_basic_monthly',
      plan_status: 'trialing',
      billing_interval: 'month',
      renewal_at: '2027-01-15T17:00:00Z',
      prepaid_credits: 50,
      allowance_left_usd: '0.00',
    },
    this_period: { equivalent_cost_usd: '0.00' },
  });
  assert.equal(trial.membershipValue, 'Trial');
  assert.match(trial.panels.membership.note, /charges when it ends/);
  assert.equal(/No automatic charge/.test(trial.panels.membership.note), false);
});

test('live overlay members are not labeled as fictional samples', function () {
  const live = preview.buildStatusView({
    ok: true,
    sample: true,
    member: {
      live_overlay: true,
      sample: true,
      plan: 'basic',
      plan_status: 'existing',
      prepaid_credits: 8,
      allowance_left_usd: '0.40',
    },
    this_period: { equivalent_cost_usd: '0.12', ai_usage_count: 2, sms_segments: 0 },
  });
  assert.equal(live.sample, false);
  assert.equal(live.preview, true);
  assert.equal(preview.isFictionalSampleView({ sample: true, member: { live_overlay: true, sample: true } }), false);

  const fictional = preview.buildStatusView(preview.sampleUsageBody(), { sample: true });
  assert.equal(fictional.sample, true);
  assert.equal(fictional.preview, false);
  const src = fs.readFileSync(path.join(ROOT, 'js/membership-preview.js'), 'utf8');
  assert.equal(src.includes('Sample data for local review.'), false);
  assert.equal(src.includes("'<p class=\"omni-status-sample\">Sample</p>'"), true);
  assert.equal(src.includes("Content-Type': 'text/plain'"), true);
});

test('sample review mode stays local and the committed flag stays off', function () {
  const config = { OMNI_MEMBERSHIP_PREVIEW: false };
  assert.equal(
    preview.resolveSampleMode({
      config: config,
      hostname: '127.0.0.1',
      search: '?OMNI_MEMBERSHIP_PREVIEW=1&OMNI_MEMBERSHIP_PREVIEW_SAMPLE=1',
    }),
    true
  );
  assert.equal(
    preview.resolveSampleMode({
      config: config,
      hostname: 'onemissionfoundation.org',
      search: '?OMNI_MEMBERSHIP_PREVIEW=1&OMNI_MEMBERSHIP_PREVIEW_SAMPLE=1',
    }),
    false
  );
  assert.equal(
    preview.resolveSampleMode({
      config: config,
      hostname: '127.0.0.1',
      search: '',
      tabOverride: '1',
      sampleTabOverride: '1',
    }),
    true
  );
  const previewSrc = fs.readFileSync(path.join(ROOT, 'js/membership-preview.js'), 'utf8');
  assert.equal(previewSrc.includes(".omni-status-mobile .omni-status-hint{display:none;}"), false);
  assert.equal(previewSrc.includes("compact ? 'Used' : 'Used this period'"), true);
  assert.equal(previewSrc.includes("compact ? 'Free left' : view.allowanceHint"), true);
  const chrome = fs.readFileSync(path.join(ROOT, 'js/site-chrome.js'), 'utf8');
  assert.equal(chrome.includes('__omniKingdomHandoffToken'), true);
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const csp = vercel.headers[0].headers[0].value;
  assert.equal(csp.includes('https://onemission-omni-chat.azurewebsites.net'), true);
  assert.equal(csp.includes('localhost'), false);
  assert.equal(csp.includes('127.0.0.1'), false);
  const configText = fs.readFileSync(path.join(ROOT, 'js/membership-preview-config.json'), 'utf8');
  assert.equal(configText.includes('ALLOW_LOCALHOST'), false);
  assert.equal(configText.includes('localhost'), false);
});

test('preview sessions expire and only preview member tokens are revoked', function () {
  assert.equal(preview.isPreviewMemberToken('preview_abc'), true);
  assert.equal(preview.isPreviewMemberToken('preview_steward_abc'), false);
  assert.equal(preview.isPreviewMemberToken('live_session'), false);
  assert.equal(preview.sessionExpired('2026-12-01T00:00:00Z', Date.parse('2026-12-02T00:00:00Z')), true);
  assert.equal(preview.sessionExpired('2026-12-30T00:00:00Z', Date.parse('2026-12-02T00:00:00Z')), false);
  const src = fs.readFileSync(path.join(ROOT, 'js/membership-preview.js'), 'utf8');
  assert.equal(src.includes('/api/membership-preview/session/revoke'), true);
  assert.equal(src.includes('keepalive: true'), true);
  assert.equal(src.includes("Content-Type': 'text/plain'"), true);
  assert.equal(src.includes('sampleUsageBody()'), true);
});

test('live overlay usage is labeled as the last 7 days and credits are an estimated value', function () {
  const live = preview.buildStatusView({
    ok: true,
    sample: true,
    prepaid_balance_label: 'Display equivalent of the remaining credit count at $0.10. This is not a purchased-dollar balance when free or promotional credits may be included.',
    member: {
      live_overlay: true,
      sample: true,
      plan: 'basic',
      plan_status: 'existing',
      prepaid_credits: 8,
      prepaid_balance_usd: '0.80',
      allowance_left_usd: '0.40',
      renewal_at: '2026-12-30T00:00:00Z',
    },
    this_period: {
      period_days: 7,
      equivalent_cost_usd: '0.12',
      ai_usage_count: 2,
      sms_segments: 1,
    },
  });
  assert.equal(live.usageHint, 'Last 7 days');
  assert.equal(live.panels.usage.rows[0][1], 'Last 7 days');
  assert.match(live.panels.usage.note, /last 7 days/);
  assert.match(live.panels.credits.note, /not a purchased-dollar balance|free credits/i);
  assert.equal(live.panels.credits.rows[0][0], 'Estimated credit value');
  assert.match(preview.formatWhen('2026-12-30T00:00:00Z'), /EST|EDT/);
  assert.equal(live.membershipHint, 'Renews Dec 29');
  const src = fs.readFileSync(path.join(ROOT, 'js/membership-preview.js'), 'utf8');
  assert.equal(src.includes("view.preview ? ' Preview'"), false);
  assert.equal(src.includes('<p class="omni-status-note">Preview</p>'), true);
});

test('unavailable usage after expiry is labeled Last 7 days', function () {
  const view = preview.unavailableView('Refresh sign-in to load your membership status.');
  assert.equal(view.usageHint, 'Last 7 days');
  assert.equal(view.usageValue, '—');
  const src = fs.readFileSync(path.join(ROOT, 'js/membership-preview.js'), 'utf8');
  assert.equal(src.includes("usageHint: 'Last 7 days'"), true);
});
