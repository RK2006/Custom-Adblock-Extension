(() => {
  const adPlayerSelector = '#movie_player:is(.ad-showing, .ad-interrupting)';
  const skipSelector = [
    'button.ytp-ad-skip-button-modern',
    'button.ytp-skip-ad-button-modern',
    'button.ytp-ad-skip-button',
    'button.ytp-skip-ad-button',
  ].join(',');
  let lastClickedButton;
  let checkTimer;

  function checkPlayer() {
    checkTimer = undefined;
    const player = document.querySelector(adPlayerSelector);
    const buttons = player?.querySelectorAll(skipSelector) ?? [];
    const button = [...buttons].find(candidate =>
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

  // Clear the previous click before a background tab's delayed timer can merge two ads.
  const observer = new MutationObserver(() => {
    if (lastClickedButton && !lastClickedButton.closest(adPlayerSelector)) {
      lastClickedButton = undefined;
    }
    scheduleCheck();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'disabled', 'aria-disabled', 'aria-hidden', 'inert'],
  });
  document.addEventListener('transitionend', scheduleCheck, true);
  document.addEventListener('animationend', scheduleCheck, true);
  checkPlayer();
})();
