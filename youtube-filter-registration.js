const youtubeFilterId = 'youtube-ad-filter';
const activityId = 'youtube-filter-activity';
export const lastFilteredKey = 'youtubeLastFilteredAt';

export function youtubeFilterScripts(matches) {
  return [
    { id: youtubeFilterId, matches, js: [`${youtubeFilterId}.js`], runAt: 'document_start', world: 'MAIN' },
    { id: activityId, matches, js: [`${activityId}.js`], runAt: 'document_start', world: 'ISOLATED' },
  ];
}

export async function addReporterToExistingFilter() {
  const scripts = await chrome.scripting.getRegisteredContentScripts({ ids: [youtubeFilterId, activityId] });
  const filter = scripts.find(script => script.id === youtubeFilterId);
  if (filter && !scripts.some(script => script.id === activityId)) {
    const [, reporter] = youtubeFilterScripts(filter.matches);
    await chrome.scripting.registerContentScripts([reporter]);
  }
}
