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

  if (location.hostname !== 'crackstreams.sc') return;

  const appendChild = Node.prototype.appendChild;
  Node.prototype.appendChild = function appendPlayerFrame(child) {
    // This site appends its cross-origin player to #videoPlayer. Apply the
    // sandbox before insertion so Chrome uses it for the first navigation.
    if (this?.id === 'videoPlayer' && child instanceof HTMLIFrameElement &&
        child.src && new parseURL(child.src).origin !== location.origin) {
      if (!child.hasAttribute('sandbox')) {
        child.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-presentation');
      } else {
        child.sandbox.remove('allow-popups', 'allow-popups-to-escape-sandbox');
      }
    }
    return apply(appendChild, this, [child]);
  };
})();
