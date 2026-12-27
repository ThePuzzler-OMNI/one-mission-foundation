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

test('preview script never writes to a backend or embeds secrets', function () {
  const script = fs.readFileSync(path.join(ROOT, 'js/membership-preview.js'), 'utf8');
  assert.equal(script.includes('/api/membership-preview'), false);
  assert.equal(script.includes('method: \'POST\''), false);
  assert.equal(script.includes('method: "POST"'), false);
  assert.equal(script.includes('X-OMNI-Admin-Secret'), false);
  assert.equal(script.includes('OMNI_ADMIN_SECRET'), false);
  assert.equal(/sk_live|sk_test|Bearer preview_/.test(script), false);
  assert.equal(script.includes('stripe'), false);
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
