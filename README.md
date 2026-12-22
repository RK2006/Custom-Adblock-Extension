# Custom Adblock

A Manifest V3 ad blocker for Chrome with a bundled EasyList network ruleset, custom rules in `rules.json`, and an optional popup guard. Chrome applies the bundled rules directly. You can load the extension without installing Node or running a build.

## Install in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this repository folder, which contains `manifest.json`.
3. After editing `rules.json`, click **Reload** on the extension card and refresh the page you are testing.

## Update EasyList

With Node.js 22 or newer, run `npm ci` and then `npm run update:filters` from the repository folder. Reload the extension after updating. The script downloads [EasyList](https://easylist.to/easylist/easylist.txt) and uses [AdGuard's DNR converter](https://github.com/AdguardTeam/tsurlfilter/tree/master/packages/dnr-converter) to regenerate `easylist.json` separately from `rules.json`. It keeps supported network exceptions and caps the generated file at 29,900 rules to leave space for custom rules. Cosmetic rules and unsupported filters are omitted. The build prints conversion and omission counts.

The generated rules are adapted from [the EasyList authors](https://easylist.to/) and shared under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). See the [upstream licence](https://easylist.to/pages/licence.html).

## Block script-opened ad tabs on one site

From `chrome://extensions`, open **Details → Extension options** for Custom Adblock. Paste the URL of the page where you see the ad tabs, select **Enable**, approve the site permission, and reload that page.

The guard applies to the exact hostname and scheme you select. It blocks blank and cross-origin `window.open()` calls from the top-level page. Normal links and direct same-origin `window.open()` calls still work. It may also block legitimate script-opened cross-origin windows on that site, such as a sign-in dialog. If the page breaks, choose **Disable** in Extension options and reload. Popups initiated by other mechanisms or from embedded frames can need a separate rule.

On `crackstreams.sc`, the guard also prevents the embedded player from opening new tabs. This applies to the player frame regardless of the ad destination. If a player option stops working, disable the guard and reload the page.

## Get popup suggestions automatically

Open Custom Adblock from Chrome’s toolbar or Extensions menu, click **Enable alerts**, and approve Chrome’s navigation permission. Pin the extension to see the red badge with the number of sites to review. The toolbar shows the three most recent alerts. Choose **Block new tabs** to enable Strict mode for that site, or **Ignore this site** to mute its alerts. Choose **Manage sites** for the full alert list and searchable saved decisions, or to undo a decision with **Forget choice**.

Strict mode closes every new tab Chrome reports as opened by that saved site, including blank tabs, unfamiliar destinations and legitimate links. A tab may appear briefly. Existing Strict mode choices automatically use the stronger behavior. Expand **Allowed destinations** on a saved site to permit specific destination origins, such as a login provider. The exception applies to the initial URL Chrome reports, so redirects from an allowed destination are permitted. Choices and exceptions match exact origins (scheme, hostname and port). Turning off alerts pauses strict mode and keeps saved choices. The manual popup guard has its own settings.

The extension processes navigation events locally. It keeps pending suggestions for the browser session and remembers only your site origins and choices. It does not store destination URLs or tracking IDs.

## Filter YouTube video ads

Open **Details → Extension options**, select **Enable ad filtering**, approve access to `www.youtube.com`, and reload YouTube. This experimental setting removes known ad fields from the initial player data and same-origin player API responses. It keeps video URLs and playback data intact. It can miss ads delivered through other endpoints or already combined with the video stream. If videos stop loading normally, select **Disable ad filtering** and reload.

**Auto-skip** is a separate setting that tries the visible Skip Ad button. Some versions of the player reject script-generated clicks.

**Last filtered** updates when the YouTube filter removes nonempty ad data. The timestamp is saved locally without video titles, URLs, or ad details. A recent timestamp confirms that the filter removed data, though it does not prove that every ad was blocked.

## Verify locally

From the repository folder, run:

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open `http://127.0.0.1:8765/test/adblock.html` in Chrome. With the extension enabled, the page should report **PASS**. Disable the extension and reload the page to confirm it reports **FAIL**, then re-enable the extension. In DevTools → Network, the blocked test request should show `ERR_BLOCKED_BY_CLIENT` when the extension is enabled. Press Ctrl+C in the terminal to stop the test server.

To test the popup guard, enable it for `http://127.0.0.1:8765/` and open `http://127.0.0.1:8765/test/popup.html`. The simulated Play button should report **Popup blocked**, and the regular new-tab link should still open. Disable the guard and reload the fixture to confirm the Play button can open a tab again.
