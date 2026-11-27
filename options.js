const scriptId = 'popup-guard';
const form = document.querySelector('form');
const site = document.querySelector('#site');
const enable = document.querySelector('#enable');
const disable = document.querySelector('#disable');
const status = document.querySelector('#status');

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
        const [registered] = await chrome.scripting.getRegisteredContentScripts({ ids: [scriptId] });
        if (!registered?.matches.includes(pattern)) await chrome.permissions.remove(permission);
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
    await chrome.permissions.remove({ origins: [disable.dataset.pattern] });
    message = 'Popup guard disabled. Reload the site to remove it from the open page.';
  } catch (error) {
    message = error.message;
  }
  await refresh(message);
});

refresh().catch(error => { status.textContent = error.message; });
