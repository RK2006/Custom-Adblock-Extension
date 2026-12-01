import { choicePrefix, monitorPermission, pendingSuggestions, popupReason, suggestionPrefix, webUrl } from './popup-policy.js';
import { addReporterToExistingFilter } from './youtube-filter-registration.js';

async function inspectNewTab(details) {
  const navigation = chrome.webNavigation;
  const source = webUrl((await navigation.getFrame({ tabId: details.sourceTabId, frameId: 0 }))?.url);
  if (!source) return;

  const frame = details.sourceFrameId > 0
    ? webUrl((await navigation.getFrame({ tabId: details.sourceTabId, frameId: details.sourceFrameId }))?.url)
    : undefined;
  const reason = popupReason(source, frame, details.url);
  if (!reason) return;

  const choiceKey = choicePrefix + source.origin;
  const choice = (await chrome.storage.local.get(choiceKey))[choiceKey];
  if (choice === 'strict') {
    if (await chrome.permissions.contains(monitorPermission)) await chrome.tabs.remove(details.tabId);
  } else if (!choice && await chrome.permissions.contains(monitorPermission)) {
    await chrome.storage.session.set({ [suggestionPrefix + source.origin]: { reason, seenAt: Date.now() } });
  }
}

function onNewTab(details) {
  inspectNewTab(details).catch(() => {
    // A source frame or a new tab can disappear before Chrome answers the lookup.
  });
}

function listenForNewTabs() {
  const event = chrome.webNavigation?.onCreatedNavigationTarget;
  if (event && !event.hasListener(onNewTab)) event.addListener(onNewTab);
}

async function refreshBadge() {
  const [session, choices, enabled] = await Promise.all([
    chrome.storage.session.get(null), chrome.storage.local.get(null), chrome.permissions.contains(monitorPermission),
  ]);
  const count = enabled ? pendingSuggestions(session, choices).length : 0;
  await Promise.all([
    chrome.action.setBadgeBackgroundColor({ color: '#b42318' }),
    chrome.action.setBadgeText({ text: count > 99 ? '99+' : count ? String(count) : '' }),
    chrome.action.setTitle({ title: count ? `Custom Adblock · ${count} popup ${count === 1 ? 'alert' : 'alerts'}` : 'Custom Adblock' }),
  ]);
}

listenForNewTabs();
chrome.permissions.onAdded.addListener(({ permissions }) => {
  if (permissions?.includes('webNavigation')) listenForNewTabs();
});
chrome.permissions.onRemoved.addListener(async ({ permissions }) => {
  if (!permissions?.includes('webNavigation')) return;
  chrome.webNavigation?.onCreatedNavigationTarget.removeListener(onNewTab);
  const session = await chrome.storage.session.get(null);
  await chrome.storage.session.remove(Object.keys(session).filter(key => key.startsWith(suggestionPrefix)));
  await refreshBadge();
});
chrome.storage.onChanged.addListener(changes => {
  if (Object.keys(changes).some(key => key.startsWith(choicePrefix) || key.startsWith(suggestionPrefix))) {
    refreshBadge().catch(console.error);
  }
});
chrome.runtime.onStartup.addListener(() => { refreshBadge().catch(console.error); });
chrome.runtime.onInstalled.addListener(() => {
  refreshBadge().catch(console.error);
  addReporterToExistingFilter().catch(console.error);
});
