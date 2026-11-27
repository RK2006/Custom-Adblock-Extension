(() => {
  const nativeOpen = window.open;
  const parseURL = URL;
  const apply = Reflect.apply;
  window.open = function open(url, ...args) {
    let destination;
    try {
      // Ad scripts can open a blank window first and assign its location later.
      const value = url == null ? '' : String(url).trim();
      if (!value) return null;
      destination = new parseURL(value, document.baseURI);
    } catch {
      return null;
    }
    if (destination.origin !== location.origin) return null;

    return apply(nativeOpen, this, [destination.href, ...args]);
  };
})();
