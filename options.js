const scriptId = 'popup-guard';
const form = document.querySelector('form');
const site = document.querySelector('#site');
const enable = document.querySelector('#enable');
const disable = document.querySelector('#disable');
const status = document.querySelector('#status');
const youtubePattern = 'https://www.youtube.com/*';

async function releaseUnusedPermission(pattern) {
  const scripts = await chrome.scripting.getRegisteredContentScripts();
  if (!scripts.some(script => script.matches.includes(pattern))) {
    await chrome.permissions.remove({ origins: [pattern] });
  }
}

function sitePattern(value) {
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
      !/^[a-z0-9.-]+$/i.test(url.hostname)) {
    throw new Error('Enter an HTTP or HTTPS URL with a specific hostname.');
  }
  return `${url.protocol}//${url.hostname}/*`;
}

async function refresh(message) {
  const [script] = await chrome.scripting.getRegisteredContentScripts({ ids: [scriptId] });
  const pattern = script?.matches[0];
  site.disabled = enable.disabled = Boolean(pattern);
  disable.disabled = !pattern;
  disable.dataset.pattern = pattern ?? '';
  if (pattern) site.value = pattern.slice(0, -1);
  status.textContent = message ?? (pattern ? `Enabled on ${pattern.slice(0, -2)}.` : 'Popup guard is off.');
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  let message;
  try {
    const pattern = sitePattern(site.value);
    enable.disabled = true;
    const permission = { origins: [pattern] };
    if (await chrome.permissions.request(permission)) {
      try {
        await chrome.scripting.registerContentScripts([{
          id: scriptId,
          matches: [pattern],
          js: ['popup-guard.js'],
          runAt: 'document_start',
          world: 'MAIN',
        }]);
      } catch (error) {
        await releaseUnusedPermission(pattern);
        throw error;
      }
      message = 'Popup guard enabled. Reload the site to activate it.';
    } else {
      message = 'Site permission was declined.';
    }
  } catch (error) {
    message = error.message;
  }
  await refresh(message);
});

disable.addEventListener('click', async () => {
  disable.disabled = true;
  let message;
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [scriptId] });
    await releaseUnusedPermission(disable.dataset.pattern);
    message = 'Popup guard disabled. Reload the site to remove it from the open page.';
  } catch (error) {
    message = error.message;
  }
  await refresh(message);
});

refresh().catch(error => { status.textContent = error.message; });

function bindYouTubeSetting({ scripts, label, toggleId, statusId }) {
  const toggle = document.querySelector(toggleId);
  const feedback = document.querySelector(statusId);
  const ids = scripts.map(script => script.id);
  let enabled = false;

  async function refreshSetting(message) {
    const registered = await chrome.scripting.getRegisteredContentScripts({ ids });
    enabled = registered.some(script => script.id === ids[0]);
    toggle.textContent = `${enabled ? 'Disable' : 'Enable'} ${label.toLowerCase()}`;
    toggle.disabled = false;
    feedback.textContent = message ?? `YouTube ${label.toLowerCase()} is ${enabled ? 'on' : 'off'}.`;
  }

  function showError(error) {
    feedback.textContent = error.message;
  }

  toggle.addEventListener('click', async () => {
    toggle.disabled = true;
    let message;
    try {
      if (enabled) {
        const registered = await chrome.scripting.getRegisteredContentScripts({ ids });
        if (registered.length) await chrome.scripting.unregisterContentScripts({ ids: registered.map(script => script.id) });
        await releaseUnusedPermission(youtubePattern);
        message = `${label} disabled. Reload any open YouTube tabs.`;
      } else if (await chrome.permissions.request({ origins: [youtubePattern] })) {
        try {
          await chrome.scripting.registerContentScripts(scripts);
        } catch (error) {
          await releaseUnusedPermission(youtubePattern);
          throw error;
        }
        message = `${label} enabled. Reload any open YouTube tabs.`;
      } else {
        message = 'YouTube site permission was declined.';
      }
    } catch (error) {
      message = error.message;
    }
    await refreshSetting(message).catch(showError);
  });

  refreshSetting().catch(showError);
}

bindYouTubeSetting({
  label: 'Auto-skip', toggleId: '#youtube-toggle', statusId: '#youtube-status',
  scripts: [{ id: 'youtube-auto-skip', matches: [youtubePattern], js: ['youtube-auto-skip.js'], runAt: 'document_idle' }],
});
bindYouTubeSetting({
  label: 'Ad filtering', toggleId: '#youtube-filter-toggle', statusId: '#youtube-filter-status',
  scripts: youtubeFilterScripts([youtubePattern]),
});
import { lastFilteredKey, youtubeFilterScripts } from './youtube-filter-registration.js';


const lastFiltered = document.querySelector('#youtube-last-filtered');
function showLastFiltered(value) {
  lastFiltered.textContent = Number.isFinite(value)
    ? `Last filtered: ${new Date(value).toLocaleString()}`
    : 'Last filtered: No ad data detected yet.';
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && lastFilteredKey in changes) showLastFiltered(changes[lastFilteredKey].newValue);
});
chrome.storage.local.get(lastFilteredKey).then(data => showLastFiltered(data[lastFilteredKey])).catch(() => {
  lastFiltered.textContent = 'Last filtered: Unavailable.';
});
