const scriptId = 'popup-guard';
const form = document.querySelector('form');
const site = document.querySelector('#site');
const enable = document.querySelector('#enable');
const disable = document.querySelector('#disable');
const status = document.querySelector('#status');
const youtubeToggle = document.querySelector('#youtube-toggle');
const youtubeStatus = document.querySelector('#youtube-status');
const youtubeScriptId = 'youtube-auto-skip';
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

async function refreshYouTube(message) {
  const [script] = await chrome.scripting.getRegisteredContentScripts({ ids: [youtubeScriptId] });
  const enabled = Boolean(script);
  youtubeToggle.dataset.enabled = String(enabled);
  youtubeToggle.textContent = enabled ? 'Disable auto-skip' : 'Enable auto-skip';
  youtubeToggle.disabled = false;
  youtubeStatus.textContent = message ?? (enabled ? 'YouTube auto-skip is on.' : 'YouTube auto-skip is off.');
}

function showYouTubeError(error) {
  youtubeStatus.textContent = error.message;
}

youtubeToggle.addEventListener('click', async () => {
  youtubeToggle.disabled = true;
  let message;
  try {
    if (youtubeToggle.dataset.enabled === 'true') {
      await chrome.scripting.unregisterContentScripts({ ids: [youtubeScriptId] });
      await releaseUnusedPermission(youtubePattern);
      message = 'Auto-skip disabled. Reload any open YouTube tabs.';
    } else if (await chrome.permissions.request({ origins: [youtubePattern] })) {
      try {
        await chrome.scripting.registerContentScripts([{
          id: youtubeScriptId,
          matches: [youtubePattern],
          js: ['youtube-auto-skip.js'],
          runAt: 'document_idle',
        }]);
      } catch (error) {
        await releaseUnusedPermission(youtubePattern);
        throw error;
      }
      message = 'Auto-skip enabled. Reload any open YouTube tabs.';
    } else {
      message = 'YouTube site permission was declined.';
    }
  } catch (error) {
    message = error.message;
  }
  await refreshYouTube(message).catch(showYouTubeError);
});

refreshYouTube().catch(showYouTubeError);
