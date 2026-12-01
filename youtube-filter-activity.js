(() => {
  document.addEventListener('custom-adblock:youtube-ad-filtered', () => {
    if (!chrome.runtime?.id) return;
    chrome.storage.local.set({ youtubeLastFilteredAt: Date.now() }).catch(() => {
      // Reloading the extension can invalidate this content script's context.
    });
  });
  document.dispatchEvent(new Event('custom-adblock:youtube-filter-activity-ready'));
})();
