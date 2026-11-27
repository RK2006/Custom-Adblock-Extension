import { choicePrefix, monitorPermission, suggestionPrefix } from './popup-policy.js';

const toggle = document.querySelector('#monitor-toggle');
const status = document.querySelector('#monitor-status');
const suggestionList = document.querySelector('#suggestion-list');
const choiceList = document.querySelector('#choice-list');
let monitorEnabled = false;

function button(label, action) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  control.addEventListener('click', async () => {
    control.disabled = true;
    try {
      await action();
      await refresh();
    } catch (error) {
      status.textContent = error.message;
      control.disabled = false;
    }
  });
  return control;
}

async function saveChoice(origin, choice) {
  await chrome.storage.local.set({ [choicePrefix + origin]: choice });
  await chrome.storage.session.remove(suggestionPrefix + origin);
}

async function refresh() {
  const [enabled, pending, choices] = await Promise.all([
    chrome.permissions.contains(monitorPermission), chrome.storage.session.get(null), chrome.storage.local.get(null),
  ]);
  monitorEnabled = enabled;
  toggle.textContent = enabled ? 'Turn off suggestions and strict mode' : 'Enable suggestions';
  toggle.disabled = false;
  suggestionList.replaceChildren();
  choiceList.replaceChildren();

  for (const [key, entry] of Object.entries(pending)) {
    if (!enabled || !key.startsWith(suggestionPrefix)) continue;
    const origin = key.slice(suggestionPrefix.length);
    if (choices[choicePrefix + origin]) continue;
    const item = document.createElement('li');
    const reason = entry.reason === 'ad-destination' ? 'ad campaign link' : 'new tab from an embedded frame';
    item.append(`${origin} — ${reason}`, document.createElement('br'),
      button('Enable strict mode', () => saveChoice(origin, 'strict')),
      button('Ignore this site', () => saveChoice(origin, 'ignore')));
    suggestionList.append(item);
  }

  for (const [key, choice] of Object.entries(choices)) {
    if (!key.startsWith(choicePrefix)) continue;
    const origin = key.slice(choicePrefix.length);
    const item = document.createElement('li');
    item.append(`${origin} — ${choice === 'strict' ? 'Strict mode' : 'Ignored'}`,
      document.createElement('br'), button('Forget choice', async () => {
        await chrome.storage.session.remove(suggestionPrefix + origin);
        await chrome.storage.local.remove(key);
      }));
    choiceList.append(item);
  }
  document.querySelector('#suggestions').hidden = !suggestionList.childElementCount;
  document.querySelector('#choices').hidden = !choiceList.childElementCount;
}

toggle.addEventListener('click', async () => {
  toggle.disabled = true;
  try {
    if (monitorEnabled) {
      await chrome.permissions.remove(monitorPermission);
      status.textContent = 'Suggestions and strict mode are off. Your choices are saved.';
    } else {
      const granted = await chrome.permissions.request(monitorPermission);
      status.textContent = granted ? 'Suggestions are on. Look for a ! badge after a possible ad tab opens.'
        : 'Permission was declined.';
    }
    await refresh();
  } catch (error) {
    status.textContent = error.message;
    toggle.disabled = false;
  }
});

document.querySelector('#open-options').addEventListener('click', () => chrome.runtime.openOptionsPage());
refresh().catch(error => { status.textContent = error.message; });
