# Custom Adblock

A small Manifest V3 extension for Chrome. It starts with one rule for third-party DoubleClick requests and a separate rule for the local smoke test. Chrome applies the rules directly, with no background script or build step.

## Install in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this repository folder, which contains `manifest.json`.
3. After editing `rules.json`, click **Reload** on the extension card and refresh the page you are testing.

## Verify locally

From the repository folder, run:

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open `http://127.0.0.1:8765/test/adblock.html` in Chrome. With the extension enabled, the page should report **PASS**. Disable the extension and reload the page to confirm it reports **FAIL**, then re-enable the extension. In DevTools → Network, the blocked test request should show `ERR_BLOCKED_BY_CLIENT` when the extension is enabled. Press Ctrl+C in the terminal to stop the test server.
