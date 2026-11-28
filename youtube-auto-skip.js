(() => {
  const adPlayerSelector = '#movie_player:is(.ad-showing, .ad-interrupting)';
  const skipClassSelector = [
    '.ytp-ad-skip-button-modern',
    '.ytp-skip-ad-button-modern',
    '.ytp-ad-skip-button',
    '.ytp-skip-ad-button',
    '.videoAdUiSkipButton',
  ].join(',');
  const controlSelector = 'button, [role="button"]';
  let lastClickedButton;
  let lastAdPlayer = document.querySelector(adPlayerSelector);
  let previousMarkedAdEnded = false;
  let checkTimer;

  function isSkipAdControl(candidate) {
    if (!candidate.matches('button') && candidate.querySelector('button')) return false;
    if (candidate.closest(skipClassSelector)) return true;
    const label = candidate.getAttribute('aria-label') || candidate.textContent;
    return /^skip ads?$/i.test(label.trim().replace(/\s+/g, ' '));
  }

  function checkPlayer() {
    checkTimer = undefined;
    const player = document.querySelector('#movie_player');
    const buttons = player?.querySelectorAll(controlSelector) ?? [];
    const button = [...buttons].find(candidate =>
      isSkipAdControl(candidate) &&
      !candidate.matches(':disabled') &&
      !candidate.closest('[aria-disabled="true"], [aria-hidden="true"], [inert]') &&
      candidate.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      getComputedStyle(candidate).pointerEvents !== 'none'
    );
    if (button && button !== lastClickedButton) {
      lastClickedButton = button;
      button.click();
    } else if (!button) {
      lastClickedButton = undefined;
    }
  }

  function scheduleCheck() {
    checkTimer ??= setTimeout(checkPlayer, 50);
  }

  // Track the end of a marked ad even when background timers are delayed.
  const observer = new MutationObserver(() => {
    const adPlayer = document.querySelector(adPlayerSelector);
    if (lastAdPlayer && !adPlayer) previousMarkedAdEnded = true;
    if (adPlayer && previousMarkedAdEnded) {
      lastClickedButton = undefined;
      previousMarkedAdEnded = false;
    }
    lastAdPlayer = adPlayer;
    scheduleCheck();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    characterData: true,
    attributeFilter: ['class', 'style', 'hidden', 'disabled', 'aria-disabled', 'aria-hidden', 'aria-label', 'role', 'inert'],
  });
  document.addEventListener('transitionend', scheduleCheck, true);
  document.addEventListener('animationend', scheduleCheck, true);
  checkPlayer();
})();
