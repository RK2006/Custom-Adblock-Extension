import assert from 'node:assert/strict';
import { test } from 'node:test';

const sourceOrigin = 'https://example.test';
const inertEvent = { addListener() {}, removeListener() {} };
let settings;
let frameUrl;
let permissionGranted;
let onNewTab;
const closed = [];
const suggestions = [];

globalThis.chrome = {
  webNavigation: {
    getFrame: async ({ frameId }) => {
      if (frameId && frameUrl === null) throw new Error('Frame disappeared');
      return { url: frameId ? frameUrl : sourceOrigin };
    },
    onCreatedNavigationTarget: {
      hasListener: () => false,
      addListener: handler => { onNewTab = handler; },
    },
  },
  storage: {
    local: { get: async keys => Object.fromEntries([].concat(keys).filter(key => key in settings).map(key => [key, settings[key]])) },
    session: { set: async entry => suggestions.push(entry) },
    onChanged: inertEvent,
  },
  permissions: { contains: async () => permissionGranted, onAdded: inertEvent, onRemoved: inertEvent },
  runtime: { onStartup: inertEvent, onInstalled: inertEvent },
  tabs: { remove: async id => closed.push(id) },
};

await import('../popup-monitor.js');

async function openTab(url, { choice = 'strict', allowed = [], frameId = 0, frame = sourceOrigin, permission = true } = {}) {
  settings = {
    ['popupChoice:' + sourceOrigin]: choice,
    ['popupExceptions:' + sourceOrigin]: allowed,
  };
  frameUrl = frame;
  permissionGranted = permission;
  closed.length = 0;
  suggestions.length = 0;
  onNewTab({ sourceTabId: 1, sourceFrameId: frameId, tabId: 2, url });
  await new Promise(resolve => setImmediate(resolve));
  return { closed: closed.includes(2), suggested: suggestions.length > 0 };
}

test('Strict mode closes new tabs even if the destination is unfamiliar or blank', async () => {
  for (const url of ['https://unknown.test/ad', 'about:blank', '', sourceOrigin + '/another-page']) {
    assert.deepEqual(await openTab(url), { closed: true, suggested: false }, url);
  }
  assert.equal((await openTab('https://unknown.test/ad', { frameId: 2 })).closed, true);
  assert.equal((await openTab('https://unknown.test/ad', { frameId: 2, frame: null })).closed, true);
});

test('Strict mode respects only explicitly allowed destination origins', async () => {
  const allowed = ['https://signin.test'];
  assert.equal((await openTab('https://signin.test/login', { allowed })).closed, false);
  assert.equal((await openTab('https://signin.test.evil.test/login', { allowed })).closed, true);
  assert.equal((await openTab('http://signin.test/login', { allowed })).closed, true);
});

test('unsaved and ignored sites continue using the existing alert behavior', async () => {
  const frame = 'https://embedded.test';
  assert.deepEqual(await openTab('https://unknown.test', { choice: null }), { closed: false, suggested: false });
  assert.deepEqual(await openTab('https://unknown.test', { choice: null, frameId: 2, frame }), { closed: false, suggested: true });
  assert.deepEqual(await openTab('https://unknown.test', { choice: 'ignore', frameId: 2, frame }), { closed: false, suggested: false });
  assert.equal((await openTab('https://unknown.test', { permission: false })).closed, false);
});
