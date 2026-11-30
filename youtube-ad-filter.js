(() => {
  const adFields = ['adPlacements', 'adSlots', 'playerAds'];
  const playerPath = '/youtubei/v1/player';
  const { apply, deleteProperty } = Reflect;
  const { parse, stringify } = JSON;
  const { defineProperty, getOwnPropertyDescriptor, hasOwn } = Object;
  const playerResponses = new WeakSet();

  function removeAdFields(response) {
    if (!response || typeof response !== 'object') return false;
    let changed = false;
    for (const field of adFields) {
      if (hasOwn(response, field) && deleteProperty(response, field)) changed = true;
    }
    return changed;
  }

  function prunePayload(payload) {
    if (Array.isArray(payload)) {
      let changed = false;
      for (const item of payload) if (prunePayload(item)) changed = true;
      return changed;
    }
    if (!payload || typeof payload !== 'object') return false;
    const changed = removeAdFields(payload);
    return removeAdFields(payload.playerResponse) || changed;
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
