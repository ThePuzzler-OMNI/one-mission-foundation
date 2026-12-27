'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const auth = require('../js/omni-kingdom-auth.js');

const ROOT = path.join(__dirname, '..');
const HUB = 'https://onemissionnetworkandinstitute.org';
const NOW = 1_700_000_000_000;

function memoryStorage(initial) {
  const mem = Object.assign({}, initial || {});
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
    },
    setItem(key, value) {
      mem[key] = String(value);
    },
    removeItem(key) {
      delete mem[key];
    },
    dump() {
      return Object.assign({}, mem);
    },
  };
}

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
    listeners: {},
  };
  Object.defineProperty(node, 'firstChild', {
    get() {
      return node.children[0] || null;
    },
  });
  Object.defineProperty(node, 'nextSibling', {
    get() {
      if (!node.parentNode) return null;
      const index = node.parentNode.children.indexOf(node);
      return node.parentNode.children[index + 1] || null;
    },
  });
  node.setAttribute = function (key, value) {
    node.attrs[key] = String(value);
    if (key === 'id') node.id = String(value);
    if (key === 'class') setClass(node, String(value));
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
  node.addEventListener = function (type, fn) {
    if (!node.listeners[type]) node.listeners[type] = [];
    node.listeners[type].push(fn);
  };
  node.querySelector = function (selector) {
    return queryAll(node, selector)[0] || null;
  };
  node.querySelectorAll = function (selector) {
    return queryAll(node, selector);
  };
  return node;
}

function setClass(node, value) {
  node.className = value;
  const names = value.split(/\s+/).filter(Boolean);
  node.classList.length = 0;
  names.forEach(function (name) {
    node.classList.push(name);
  });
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
  if (selector.charAt(0) === '#') return node.id === selector.slice(1);
  if (selector.charAt(0) === '.') return node.classList.contains(selector.slice(1));
  if (selector.charAt(0) === '[') {
    const name = selector.slice(1, -1);
    return node.hasAttribute(name);
  }
  const dot = selector.indexOf('.');
  if (dot !== -1) {
    return (
      node.tagName === selector.slice(0, dot).toUpperCase() &&
      node.classList.contains(selector.slice(dot + 1))
    );
  }
  return node.tagName === selector.toUpperCase();
}

function queryAll(root, selector) {
  const parts = String(selector).trim().split(/\s+/);
  let bases = [root];
  parts.forEach(function (part) {
    const next = [];
    bases.forEach(function (base) {
      descendants(base).forEach(function (node) {
        if (matches(node, part)) next.push(node);
      });
    });
    bases = next;
  });
  return bases;
}

function createDocument() {
  const doc = createNode('#document');
  const head = createNode('head');
  const body = createNode('body');
  doc.head = head;
  doc.body = body;
  doc.appendChild(head);
  doc.appendChild(body);
  doc.createElement = function (tag) {
    return createNode(tag);
  };
  doc.getElementById = function (id) {
    const found = descendants(doc).find(function (node) {
      return node.id === id;
    });
    return found || null;
  };
  return doc;
}

function h(tag, opts, kids) {
  const node = createNode(tag);
  const options = opts || {};
  if (options.id) node.setAttribute('id', options.id);
  if (options.className) setClass(node, options.className);
  if (options.attrs) {
    Object.keys(options.attrs).forEach(function (key) {
      node.setAttribute(key, options.attrs[key]);
    });
  }
  if (options.text) node.textContent = options.text;
  (kids || []).forEach(function (child) {
    node.appendChild(child);
  });
  return node;
}

function foundationHeader() {
  const desktop = h('nav', { className: 'net-nav-desktop', attrs: { 'aria-label': 'Primary' } }, [
    h('a', { text: 'Posture' }),
    h('a', { text: 'Network' }),
  ]);
  const toggle = h('button', { id: 'net-nav-toggle' });
  const actions = h('div', { className: 'net-actions' }, [desktop, h('a', { className: 'mirror-door mirror-door--bar' }), toggle]);
  const menu = h('div', { id: 'net-mobile-menu' }, [h('a', { text: 'Posture' })]);
  const header = h('header', { attrs: { 'data-site-chrome': 'ready' } }, [
    h('div', { className: 'net-bar' }, [h('a', { className: 'net-brand' }), actions]),
    menu,
  ]);
  return header;
}

function mountDoc(header, storage) {
  const doc = createDocument();
  doc.body.appendChild(header);
  const store = storage || memoryStorage();
  const controller = auth.createController({
    doc: doc,
    storage: store,
    fetchFn: function () {
      throw new Error('fetch should not run during paint');
    },
    now: function () {
      return NOW;
    },
    location: {
      origin: 'https://onemissionfoundation.org',
      pathname: '/posture',
      search: '?a=1',
      hash: '',
    },
    replaceUrl: function () {},
  });
  return { doc: doc, store: store, controller: controller };
}

function authNode(doc) {
  const nodes = doc.querySelectorAll('[data-omni-kingdom-auth]');
  assert.equal(nodes.length, 1);
  return nodes[0];
}

function ancestorIds(node) {
  const ids = [];
  let parent = node.parentElement;
  while (parent) {
    if (parent.id) ids.push(parent.id);
    parent = parent.parentElement;
  }
  return ids;
}

function ancestorClasses(node) {
  const names = [];
  let parent = node.parentElement;
  while (parent) {
    parent.classList.forEach(function (name) {
      names.push(name);
    });
    parent = parent.parentElement;
  }
  return names;
}

test('sign-in and sign-out URLs follow the hub handoff contract', function () {
  const back = 'https://onemissionfoundation.org/place?a=1&b=2';
  const signIn = new URL(auth.signInUrl(back));
  const signOut = new URL(auth.signOutUrl(back));
  assert.equal(signIn.origin, HUB);
  assert.equal(signIn.pathname, '/api/kingdom/handoff/start');
  assert.equal(signIn.searchParams.get('return'), back);
  assert.equal(signIn.hash, '');
  assert.equal(signOut.origin, HUB);
  assert.equal(signOut.pathname, '/api/kingdom/handoff/signout');
  assert.equal(signOut.searchParams.get('return'), back);
  assert.equal(auth.PROFILE_URL, HUB + '/profile.html');
  assert.equal(auth.VERIFY_URL, HUB + '/api/kingdom/handoff/verify');
  assert.equal(auth.STORAGE_KEY, 'omni_kingdom_session');
  assert.equal(auth.SESSION_MS, 14 * 24 * 60 * 60 * 1000);
});

test('return URL drops the fragment', function () {
  assert.equal(
    auth.returnUrlFrom({
      origin: 'https://onemissionfoundation.org',
      pathname: '/network',
      search: '',
      hash: '#omni_handoff=secret',
    }),
    'https://onemissionfoundation.org/network'
  );
});

test('hash token is decoded without treating + as a space', function () {
  assert.equal(auth.readHashParam('#omni_handoff=ab%2Bcd%2Fef%3D', 'omni_handoff'), 'ab+cd/ef=');
  assert.equal(auth.readHashParam('#omni_handoff=ab+cd', 'omni_handoff'), 'ab+cd');
  assert.equal(auth.readHashParam('#section=garden', 'omni_handoff'), '');
  const stripped = auth.stripHashParams(
    '/posture?a=1#omni_handoff=super-secret-token&section=garden&omni_handoff_error=not_configured',
    ['omni_handoff', 'omni_handoff_error']
  );
  assert.equal(stripped, '/posture?a=1#section=garden');
  assert.equal(stripped.includes('super-secret-token'), false);
});

test('session is display state for 14 days and never stores an email', function () {
  const session = auth.buildSession({ name: ' Tim Puzzler ', prov: 'aad', email: 'tim@example.com' }, NOW);
  assert.deepEqual(Object.keys(session).sort(), ['exp_local', 'name', 'prov']);
  assert.equal(session.name, 'Tim Puzzler');
  assert.equal(session.prov, 'aad');
  assert.equal(session.exp_local, NOW + auth.SESSION_MS);
  assert.equal(JSON.stringify(session).includes('email'), false);
  assert.deepEqual(auth.parseSession(JSON.stringify(session), NOW + 1000), {
    name: 'Tim Puzzler',
    prov: 'aad',
    exp_local: session.exp_local,
  });
  assert.equal(auth.parseSession(JSON.stringify(session), session.exp_local), null);
  assert.equal(auth.parseSession('{', NOW), null);
  assert.equal(auth.parseSession(JSON.stringify({ name: 'Tim', exp_local: 'nope' }), NOW), null);
});

test('signed-out copy is exactly Sign in, signed-in copy is the first name and Sign out', function () {
  const back = 'https://www.onemissionfoundation.org/';
  const signedOut = auth.describeControl(null, back);
  assert.equal(signedOut.state, 'out');
  assert.deepEqual(signedOut.links, [{ role: 'sign-in', text: 'Sign in', href: auth.signInUrl(back) }]);

  const signedIn = auth.describeControl({ name: 'Tim Puzzler', prov: 'google', exp_local: NOW + 10 }, back);
  assert.equal(signedIn.state, 'in');
  assert.equal(signedIn.links[0].text, 'Tim');
  assert.equal(signedIn.links[0].href, auth.PROFILE_URL);
  assert.equal(signedIn.links[1].text, 'Sign out');
  assert.equal(signedIn.links[1].href, auth.signOutUrl(back));

  const emailName = auth.describeControl({ name: 'tim@example.com', exp_local: NOW + 10 }, back);
  assert.deepEqual(
    emailName.links.map(function (link) {
      return link.text;
    }),
    ['Sign out']
  );
  assert.equal(auth.shortFirstName('Mary-Jane Watson'), 'Mary-Jane');
});

test('verify posts the token without credentials and fails closed', async function () {
  const calls = [];
  const ok = await auth.requestVerify(function (url, options) {
    calls.push({ url: url, options: options });
    return Promise.resolve({
      ok: true,
      json: function () {
        return Promise.resolve({ ok: true, name: ' Ada Lovelace ', prov: 'aad', email: 'ada@example.com' });
      },
    });
  }, 'token-value');
  assert.deepEqual(ok, { name: 'Ada Lovelace', prov: 'aad' });
  assert.equal(calls[0].url, auth.VERIFY_URL);
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[0].options.headers['Content-Type'], 'text/plain');
  assert.equal(calls[0].options.headers.Accept, 'application/json');
  assert.deepEqual(JSON.parse(calls[0].options.body), { token: 'token-value' });

  const denied = await auth.requestVerify(function () {
    return Promise.resolve({ ok: false, status: 401, json: function () { return Promise.resolve({ ok: false }); } });
  }, 'nope');
  assert.equal(denied, null);

  const down = await auth.requestVerify(function () {
    return Promise.reject(new Error('network'));
  }, 'nope');
  assert.equal(down, null);
});

test('handoff stores a session only after verify and strips the token from the URL', async function () {
  const token = 'super-secret-handoff-token';
  const store = memoryStorage();
  let nextUrl = '';
  const controller = auth.createController({
    doc: createDocument(),
    storage: store,
    now: function () {
      return NOW;
    },
    location: {
      origin: 'https://onemissionfoundation.org',
      pathname: '/',
      search: '',
      hash: '#omni_handoff=' + encodeURIComponent(token),
    },
    replaceUrl: function (next) {
      nextUrl = next;
    },
    fetchFn: function () {
      return Promise.resolve({
        ok: true,
        json: function () {
          return Promise.resolve({ ok: true, name: 'Tim Puzzler', prov: 'x' });
        },
      });
    },
  });
  const session = await controller.consumeHandoff();
  assert.equal(session.name, 'Tim Puzzler');
  assert.equal(nextUrl, '/');
  assert.equal(nextUrl.includes(token), false);
  const saved = JSON.parse(store.dump()[auth.STORAGE_KEY]);
  assert.deepEqual(Object.keys(saved).sort(), ['exp_local', 'name', 'prov']);
  assert.equal(JSON.stringify(saved).includes(token), false);

  const failing = memoryStorage();
  let failedUrl = '';
  const failController = auth.createController({
    doc: createDocument(),
    storage: failing,
    now: function () {
      return NOW;
    },
    location: {
      pathname: '/lenses',
      search: '',
      hash: '#omni_handoff_error=not_configured',
    },
    replaceUrl: function (next) {
      failedUrl = next;
    },
    fetchFn: function () {
      throw new Error('verify should not run for an error fragment');
    },
  });
  assert.equal(await failController.consumeHandoff(), null);
  assert.equal(failedUrl, '/lenses');
  assert.equal(failing.dump()[auth.STORAGE_KEY], undefined);
});

test('a loader script that shares the auth attribute is not used as the control', function () {
  const header = foundationHeader();
  const mounted = mountDoc(header);
  const loader = h('script', {
    attrs: { src: 'js/omni-kingdom-auth.js', 'data-omni-kingdom-auth': '' },
  });
  mounted.doc.head.appendChild(loader);
  mounted.controller.paint();
  const nodes = mounted.doc.querySelectorAll('[data-omni-kingdom-auth]').filter(function (node) {
    return node.tagName !== 'SCRIPT';
  });
  assert.equal(nodes.length, 1);
  const node = nodes[0];
  assert.equal(node.tagName === 'SCRIPT', false);
  assert.equal(node.parentElement.classList.contains('net-actions'), true);
  assert.equal(loader.children.length, 0);
  assert.equal(node.children[0].textContent, 'Sign in');
});

test('the account control sits in the always-visible header actions, not the desktop-only nav or the menu', function () {
  const mounted = mountDoc(foundationHeader());
  mounted.controller.paint();
  mounted.controller.paint();
  const node = authNode(mounted.doc);
  assert.equal(node.parentElement.classList.contains('net-actions'), true);
  assert.equal(ancestorClasses(node).indexOf('net-nav-desktop'), -1);
  assert.equal(ancestorIds(node).indexOf('net-mobile-menu'), -1);
  assert.equal(node.getAttribute('aria-label'), 'Account');
  const links = node.children.filter(function (child) {
    return child.tagName === 'A';
  });
  assert.equal(links.length, 1);
  assert.equal(links[0].textContent, 'Sign in');
  assert.equal(links[0].href, auth.signInUrl('https://onemissionfoundation.org/posture?a=1'));
  const actions = node.parentElement;
  const desktopIndex = actions.children.findIndex(function (child) {
    return child.classList.contains('net-nav-desktop');
  });
  const authIndex = actions.children.indexOf(node);
  const toggleIndex = actions.children.findIndex(function (child) {
    return child.id === 'net-nav-toggle';
  });
  assert.ok(authIndex > desktopIndex);
  assert.ok(authIndex < toggleIndex);
  assert.equal(mounted.doc.querySelector('.net-nav-desktop').children.length, 2);
});

test('a stored session renders the first name and Sign out, and Sign out clears it', function () {
  const store = memoryStorage({
    omni_kingdom_session: JSON.stringify({
      name: 'Tim Puzzler',
      prov: 'aad',
      exp_local: NOW + auth.SESSION_MS,
    }),
  });
  const mounted = mountDoc(foundationHeader(), store);
  mounted.controller.paint();
  const node = authNode(mounted.doc);
  const texts = node.children.map(function (child) {
    return child.textContent;
  });
  assert.deepEqual(texts, ['Tim', 'Sign out']);
  assert.equal(node.children[0].href, auth.PROFILE_URL);
  assert.equal(node.children[0].getAttribute('aria-label'), 'Tim, profile');
  node.children[1].listeners.click[0]();
  assert.equal(store.dump()[auth.STORAGE_KEY], undefined);
  mounted.controller.paint();
  assert.equal(authNode(mounted.doc).children[0].textContent, 'Sign in');
});

test('an expired session is removed and the control falls back to Sign in', function () {
  const store = memoryStorage({
    omni_kingdom_session: JSON.stringify({ name: 'Tim', prov: 'aad', exp_local: NOW - 1 }),
  });
  const mounted = mountDoc(foundationHeader(), store);
  mounted.controller.paint();
  assert.equal(authNode(mounted.doc).children[0].textContent, 'Sign in');
  assert.equal(store.dump()[auth.STORAGE_KEY], undefined);
});

test('a control left inside the closed mobile menu is moved into the visible bar', function () {
  const header = foundationHeader();
  const stray = h('nav', {
    className: 'omni-kingdom-auth',
    attrs: { 'data-omni-kingdom-auth': 'out', 'aria-label': 'Account' },
  });
  header.querySelector('#net-mobile-menu').appendChild(stray);
  const mounted = mountDoc(header);
  mounted.controller.paint();
  const node = authNode(mounted.doc);
  assert.equal(ancestorIds(node).indexOf('net-mobile-menu'), -1);
  assert.equal(node.parentElement.classList.contains('net-actions'), true);
});

test('a page whose only nav is desktop-hidden still gets a visible control beside it', function () {
  const hiddenNav = h('nav', { className: 'hidden md:flex' }, [h('a', { text: 'Home' })]);
  const bar = h('div', { className: 'bar' }, [hiddenNav]);
  const header = h('header', {}, [bar]);
  const mounted = mountDoc(header);
  mounted.controller.paint();
  const node = authNode(mounted.doc);
  assert.equal(node.parentElement, bar);
  assert.equal(ancestorClasses(node).indexOf('hidden'), -1);
  assert.equal(node.children[0].textContent, 'Sign in');
});

test('a page with a visible nav and no site chrome gets Sign in inside that nav', function () {
  const nav = h('nav', { attrs: { 'aria-label': 'Primary' } }, [h('a', { text: 'Home' })]);
  const header = h('header', {}, [nav]);
  const mounted = mountDoc(header);
  mounted.controller.paint();
  const node = authNode(mounted.doc);
  assert.equal(node.parentElement, nav);
  assert.equal(node.tagName, 'SPAN');
  assert.equal(node.children[0].textContent, 'Sign in');
});

test('hidden utility classes and the foundation desktop nav are not always-visible slots', function () {
  assert.equal(auth.isDesktopOnly({ classList: makeClassList(['net-nav-desktop']) }), true);
  assert.equal(auth.isDesktopOnly({ classList: makeClassList(['hidden', 'md:flex']) }), true);
  assert.equal(auth.isDesktopOnly({ classList: makeClassList(['net-actions']) }), false);
  assert.equal(auth.isDesktopOnly({ classList: makeClassList(['visually-hidden']) }), false);
});

test('every page loads kingdom auth through site chrome or directly', function () {
  const htmlFiles = fs.readdirSync(ROOT).filter(function (name) {
    return name.endsWith('.html');
  });
  assert.ok(htmlFiles.length >= 7);
  htmlFiles.forEach(function (name) {
    const text = fs.readFileSync(path.join(ROOT, name), 'utf8');
    const covered = text.includes('js/site-chrome.js') || text.includes('js/omni-kingdom-auth.js');
    assert.equal(covered, true, name);
  });
  const chrome = fs.readFileSync(path.join(ROOT, 'js/site-chrome.js'), 'utf8');
  assert.equal(chrome.includes('omni-kingdom-auth.js'), true);
  assert.equal(chrome.includes(auth.READY_EVENT), true);
  const script = fs.readFileSync(path.join(ROOT, 'js/omni-kingdom-auth.js'), 'utf8');
  assert.equal(script.includes(auth.READY_EVENT), true);
  assert.equal(script.includes('console.log'), false);
});

test('vercel.json sends a Content-Security-Policy that keeps the site and hub working', function () {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  assert.equal(vercel.cleanUrls, true);
  assert.equal(vercel.trailingSlash, false);
  const groups = vercel.headers || [];
  const policies = [];
  groups.forEach(function (group) {
    (group.headers || []).forEach(function (header) {
      if (String(header.key || '').toLowerCase() !== 'content-security-policy') return;
      policies.push(String(header.value || ''));
    });
  });
  assert.equal(policies.length, 1);
  const csp = policies[0];
  [
    "default-src 'self'",
    'https://cdn.tailwindcss.com',
    'https://fonts.googleapis.com',
    'https://fonts.gstatic.com',
    'https://onemissionnetworkandinstitute.org',
    "connect-src 'self' https://onemissionnetworkandinstitute.org https://onemission-omni-chat.azurewebsites.net",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].forEach(function (needle) {
    assert.equal(csp.includes(needle), true, needle);
  });
  const html = fs.readdirSync(ROOT).filter(function (name) {
    return name.endsWith('.html');
  });
  html.forEach(function (name) {
    const text = fs.readFileSync(path.join(ROOT, name), 'utf8').toLowerCase();
    if (text.includes('content-security-policy')) {
      assert.match(text, /onemissionnetworkandinstitute\.org/);
    }
  });
});
