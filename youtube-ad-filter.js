(() => {
  const adFields = ['adPlacements', 'adSlots', 'playerAds'];
  const playerPath = '/youtubei/v1/player';
  const { apply, deleteProperty } = Reflect;
  const { parse, stringify } = JSON;
  const { defineProperty, getOwnPropertyDescriptor, hasOwn } = Object;
  const playerResponses = new WeakSet();
  let removedAdDataOnPage = false;

  function reportRemoval() {
    document.dispatchEvent(new Event('custom-adblock:youtube-ad-filtered'));
  }

  // The page-world filter and isolated reporter may start in either order.
  document.addEventListener('custom-adblock:youtube-filter-activity-ready', () => {
    if (removedAdDataOnPage) reportRemoval();
  }, { once: true });

  function removeAdFields(response, result) {
    if (!response || typeof response !== 'object') return;
    for (const field of adFields) {
      if (!hasOwn(response, field)) continue;
      const data = response[field];
      if (!deleteProperty(response, field)) continue;
      result.changed = true;
      if (data && (typeof data !== 'object' || Object.keys(data).length)) result.removedAdData = true;
    }
  }

  function prune(payload, result) {
    if (Array.isArray(payload)) {
      for (const item of payload) prune(item, result);
    } else if (payload && typeof payload === 'object') {
      removeAdFields(payload, result);
      removeAdFields(payload.playerResponse, result);
    }
  }

  function prunePayload(payload) {
    const result = { changed: false, removedAdData: false };
    prune(payload, result);
    if (result.removedAdData) {
      removedAdDataOnPage = true;
      reportRemoval();
    }
    return result.changed;
  }

  function pruneText(text) {
    try {
      const payload = parse(text);
      return prunePayload(payload) ? stringify(payload) : text;
    } catch {
      return text;
    }
  }

  function isPlayerUrl(value) {
    if (typeof value !== 'string' && !(value instanceof URL)) return false;
    try {
      const url = new URL(value, document.baseURI);
      return url.origin === location.origin && url.pathname === playerPath;
    } catch {
      return false;
    }
  }

  const initial = getOwnPropertyDescriptor(window, 'ytInitialPlayerResponse');
  if (!initial || (initial.configurable && initial.writable)) {
    let value = initial?.value;
    prunePayload(value);
    defineProperty(window, 'ytInitialPlayerResponse', {
      configurable: true,
      enumerable: initial?.enumerable ?? true,
      get: () => value,
      set(next) {
        prunePayload(next);
        value = next;
      },
    });
  }

  window.fetch = new Proxy(window.fetch, {
    apply(fetch, receiver, args) {
      const result = apply(fetch, receiver, args);
      const [input] = args;
      if (!isPlayerUrl(input instanceof Request ? input.url : input)) return result;
      return result.then(response => {
        if (response.ok && isPlayerUrl(response.url)) playerResponses.add(response);
        return response;
      });
    },
  });

  for (const method of ['json', 'text', 'clone']) {
    Response.prototype[method] = new Proxy(Response.prototype[method], {
      apply(read, response, args) {
        const result = apply(read, response, args);
        if (!playerResponses.has(response)) return result;
        if (method === 'clone') {
          playerResponses.add(result);
          return result;
        }
        if (method === 'text') return result.then(pruneText);
        return result.then(payload => {
          prunePayload(payload);
          return payload;
        });
      },
    });
  }

  const xhrProto = XMLHttpRequest.prototype;
  const filteredText = new WeakMap();
  for (const property of ['response', 'responseText']) {
    const descriptor = getOwnPropertyDescriptor(xhrProto, property);
    defineProperty(xhrProto, property, {
      ...descriptor,
      get() {
        const value = apply(descriptor.get, this, []);
        if (this.readyState !== 4 || this.status < 200 || this.status >= 300 || !isPlayerUrl(this.responseURL)) return value;
        if (this.responseType === 'json') {
          prunePayload(value);
        } else if (typeof value === 'string') {
          const cached = filteredText.get(this);
          if (cached?.value === value) return cached.filtered;
          const filtered = pruneText(value);
          filteredText.set(this, { value, filtered });
          return filtered;
        }
        return value;
      },
    });
  }
})();
