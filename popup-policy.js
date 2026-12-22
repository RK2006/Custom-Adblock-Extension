export const monitorPermission = { permissions: ['webNavigation'] };
export const suggestionPrefix = 'popupSuggestion:';
export const choicePrefix = 'popupChoice:';
export const exceptionPrefix = 'popupExceptions:';

export function pendingSuggestions(session, choices) {
  return Object.entries(session)
    .filter(([key]) => key.startsWith(suggestionPrefix))
    .map(([key, entry]) => ({ ...entry, origin: key.slice(suggestionPrefix.length) }))
    .filter(({ origin }) => !choices[choicePrefix + origin]);
}

export function webUrl(value) {
  if (!URL.canParse(value)) return;
  const url = new URL(value);
  if (url.protocol === 'http:' || url.protocol === 'https:') return url;
}

export function popupReason(source, frame, destination) {
  const target = webUrl(destination);
  if (target?.origin === source.origin) return;

  if (target?.hostname === 'stake.us' && target.searchParams.has('clickId')) return 'ad-destination';

  if (frame && frame.origin !== source.origin &&
      (destination === 'about:blank' || (target && target.origin !== frame.origin))) {
    return 'embedded-frame';
  }
}
