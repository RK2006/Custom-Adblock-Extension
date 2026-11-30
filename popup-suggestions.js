import { choicePrefix, monitorPermission, pendingSuggestions, suggestionPrefix } from './popup-policy.js';

const toggle = document.querySelector('#monitor-toggle');
const status = document.querySelector('#monitor-status');
const suggestionList = document.querySelector('#suggestion-list');
const choiceList = document.querySelector('#choice-list');
const search = document.querySelector('#site-search');
const filter = document.querySelector('#choice-filter');
const showMore = document.querySelector('#show-more');
const toolbar = document.body.dataset.view === 'toolbar';
const pageSize = 10;
let visibleChoices = pageSize;
let savedChoices = [];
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
  status.textContent = choice === 'strict'
    ? `Strict mode is on for ${origin}. You can undo it in Saved sites.`
    : `Alerts are muted for ${origin}. You can undo this in Saved sites.`;
}

function siteItem(origin, explanation, ...actions) {
  const item = document.createElement('li');
  const title = document.createElement('strong');
  title.textContent = origin;
  const detail = document.createElement('p');
  detail.className = 'muted';
  detail.textContent = explanation;
  const controls = document.createElement('div');
  controls.className = 'controls';
  controls.append(...actions);
  const description = document.createElement('div');
  description.className = 'site-description';
  description.append(title, detail);
  item.append(description, controls);
  return item;
}

function renderChoices() {
  const query = search.value.toLowerCase().trim();
  const matches = savedChoices.filter(({ origin, choice }) => origin.toLowerCase().includes(query) &&
    (filter.value === 'all' || choice === filter.value));
  choiceList.replaceChildren(...matches.slice(0, visibleChoices).map(({ origin, choice }) =>
    siteItem(origin, choice === 'strict' ? 'Strict mode' : 'Ignored', button('Forget choice', async () => {
      await chrome.storage.session.remove(suggestionPrefix + origin);
      await chrome.storage.local.remove(choicePrefix + origin);
    }))));
  document.querySelector('#site-filters').hidden = savedChoices.length === 0;
  document.querySelector('#choice-heading').textContent = `Saved sites (${savedChoices.length})`;
  document.querySelector('#choice-summary').textContent = !savedChoices.length ? 'No site choices saved yet.'
    : !matches.length ? 'No sites match your filters.'
    : `Showing ${Math.min(visibleChoices, matches.length)} of ${matches.length} matching sites.`;
  showMore.hidden = matches.length <= visibleChoices;
}

async function refresh() {
  const [enabled, pending, choices] = await Promise.all([
    chrome.permissions.contains(monitorPermission), chrome.storage.session.get(null), chrome.storage.local.get(null),
  ]);
  monitorEnabled = enabled;
  toggle.textContent = enabled ? 'Turn off alerts and strict mode' : 'Enable alerts';
  toggle.disabled = false;
  toggle.hidden = toolbar && enabled;
  const chip = document.querySelector('#monitor-chip');
  chip.textContent = enabled ? 'Monitoring' : 'Off';
  chip.dataset.enabled = String(enabled);
  const alerts = enabled ? pendingSuggestions(pending, choices) : [];
  alerts.sort((a, b) => (b.seenAt ?? 0) - (a.seenAt ?? 0));
  const visible = toolbar ? alerts.slice(0, 3) : alerts;
  const count = alerts.length;
  const summary = document.querySelector('#popup-summary');
  summary.dataset.state = !enabled ? 'off' : count ? 'review' : 'clear';
  summary.textContent = !enabled ? 'Get an alert when a site opens a possible ad tab.'
    : !count ? 'No popup alerts to review.'
    : 'Did this site open a tab you didn’t want? Choose Block similar popups.';
  document.querySelector('#pending-heading').textContent = toolbar && count > visible.length
    ? `Latest ${visible.length} of ${count} alerts` : `Sites to review (${count})`;
  suggestionList.replaceChildren(...visible.map(({ origin, reason }) => {
    const strict = button('Block similar popups', () => saveChoice(origin, 'strict'));
    strict.className = 'primary';
    strict.setAttribute('aria-label', `Block similar popups from ${origin}`);
    strict.setAttribute('aria-describedby', 'strict-explanation');
    const ignore = button('Ignore this site', () => saveChoice(origin, 'ignore'));
    ignore.setAttribute('aria-label', `Ignore alerts from ${origin}`);
    return siteItem(origin, reason === 'ad-destination' ? 'Opened a tab with an ad campaign link'
      : 'An embedded frame opened a possible ad tab', strict, ignore);
  }));
  document.querySelector('#suggestions').hidden = !count;

  savedChoices = Object.entries(choices).filter(([key]) => key.startsWith(choicePrefix))
    .map(([key, choice]) => ({ origin: key.slice(choicePrefix.length), choice }))
    .sort((a, b) => a.origin.localeCompare(b.origin));
  if (toolbar) {
    document.querySelector('#site-settings').textContent = count > visible.length
      ? 'See all alerts and manage sites' : `Manage sites (${savedChoices.length} saved)`;
  } else {
    renderChoices();
  }
}

toggle.addEventListener('click', async () => {
  toggle.disabled = true;
  try {
    if (monitorEnabled) {
      await chrome.permissions.remove(monitorPermission);
      status.textContent = 'Alerts and strict mode are off. Your choices are saved.';
    } else {
      const granted = await chrome.permissions.request(monitorPermission);
      status.textContent = granted ? 'Alerts are on. Look for the red count on the toolbar icon.'
        : 'Permission was declined.';
    }
    await refresh();
  } catch (error) {
    status.textContent = error.message;
    toggle.disabled = false;
  }
});

function resetChoicePage() {
  visibleChoices = pageSize;
  renderChoices();
}

search?.addEventListener('input', resetChoicePage);
filter?.addEventListener('change', resetChoicePage);
showMore?.addEventListener('click', () => {
  visibleChoices += pageSize;
  renderChoices();
});
refresh().catch(error => { status.textContent = error.message; });
