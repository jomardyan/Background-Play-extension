# Background Play

Keep listening to a lecture, video or podcast while you work in another tab or window. Background Play is a Manifest V3 extension for desktop Chrome and Microsoft Edge. It starts **off everywhere**. Turn it on for one site, then choose whether each lesson should advance when its media finishes.

[Store upload kit](store/) · [Privacy policy](PRIVACY.md) · [Extension specification](#extension-specification) · [Screenshots](#screenshots) · [Full requirements](docs/specification.md) · [Settings schema](docs/settings.schema.json)

## Install from source

1. [Download the repository ZIP](https://github.com/jomardyan/Background-Play-extension/archive/refs/heads/main.zip) and extract it, or clone this repository.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge. Enable **Developer mode**.
3. Choose **Load unpacked** and select the [`extension/`](extension/) directory containing `manifest.json`. The extension runs directly from that folder.
4. Pin **Background Play** to the toolbar. On a regular HTTP or HTTPS page, open the popup, turn on the site and approve access when prompted. Start playback as usual.

The default shortcut is **Alt + Shift + Y**. On a new site, the shortcut can open the popup for the first permission request. Change it in `chrome://extensions/shortcuts` or `edge://extensions/shortcuts` if another application uses it. The toolbar shows **OFF**, **ON**, the number of tracked media elements, or **!** if a player repeatedly pauses itself.

## Screenshots

These captures show the running extension on a local example lesson.

| Toolbar popup | Pick Next |
| --- | --- |
| <img src="docs/screenshots/popup.png" width="305" alt="Site enabled for learn.example with one tracked player and a 2500 ms delay"> | <img src="docs/screenshots/picker.png" width="590" alt="Picker highlighting the Next lesson button and verifying one match for #next-lesson"> |

![Settings showing playback defaults, a five-lesson safety stop, two site rules and an embedded player origin](docs/screenshots/settings.png)

## Set up a course

- **Auto-next** is off by default. Enable it in the popup and choose a delay in milliseconds. Background Play waits for a real media end, then looks for a single usable Next control on the course page. If needed, it also checks the player frame that finished.
- **Pick Next** lets you select a control on the main page without following the link. Verify the highlighted element and match count, then choose **Save selector**. Press **Esc** to cancel. A saved selector takes priority over automatic detection. Clear it in Settings to restore detection.
- **Frame origins** are for embedded players. If a lesson on `https://learn.example` uses `https://player.vimeo.com/video/123`, enter `https://player.vimeo.com` in the lesson site's **Frame origins** field. Add other player origins separated by commas, save and approve access. The frame grant alone does not turn on the player site when opened separately.
- **Safety stop** limits consecutive automatic advances in the same tab and site. For example, enter `5` to stop after five successful advances. Toggle Auto-next off and back on to restart the count.
- **All sites** requests access to all HTTP and HTTPS sites. Individual off rules take precedence. Leave this option off to use just the sites you enable.

## Extension specification

The [complete product specification](docs/specification.md) contains the functional requirements and component design. The table covers the shipped behavior.

| Requirements | Behavior |
| --- | --- |
| FR-01–06 · Visibility and focus | Reports visible and focused in the page world, including WebKit visibility properties. Suppresses page-level visibility, freeze, blur and pointer-exit signals while preserving form-field blur and movement between elements. Compatibility mode is optional and off by default. |
| FR-07–09 · Media | Observes audio and video added at runtime, open shadow roots, same-origin frames and approved cross-origin frames. A two-second sweep finds late shadow roots. Trusted pointer, touch or keyboard input protects a deliberate pause for 1,000 ms by default. Otherwise a pause triggers one resume attempt after 150 ms. A sixth site pause in ten seconds stops retries for that player. |
| FR-10–12 · Navigation | The default delay is 2,500 ms. Detection recognizes common English and Polish controls and links marked `rel="next"`. A custom CSS selector overrides it. The picker prefers an ID, test attribute or accessible label before a structural path. Trusted input during a countdown cancels the pending advance. |
| FR-13–15 · Site controls | The badge, popup and keyboard command operate on the current site. Rules distinguish the scheme, host and port. Global mode is optional. |
| FR-16 · Settings | Edit defaults and site rules, export JSON or import it for review. Saving an import replaces the previous settings after validation and host approval. |
| FR-17–19 · Notifications, limits and languages | Failed Next detection can trigger one desktop notification per tab every five minutes. Set the safety stop to zero for no limit. English and Polish follow the browser language. |

### How it works

The service worker registers scripts at `document_start` and keeps registrations across browser restarts. [The page script](extension/inject-main.js) handles visibility and focus. [The isolated content script](extension/content.js) handles media, input and navigation. The [worker](extension/background.js) checks origin permissions, coordinates frames and updates the badge. A timer in the top page keeps a pending advance alive when the worker goes idle.

**Privacy and permissions.** The extension has no backend, telemetry or remote code. `activeTab` identifies the selected page, `scripting` runs the guards and picker, and `notifications` reports a missing Next control. Host permissions are optional. Settings, including origins and selectors, use the browser's synced storage and can follow your browser account. Tab counts, input timestamps and safety counters are session-only. The extension records no key values, media URLs or playback history. Turning a site off stops its guards. Browser-granted permissions can also be revoked in the browser's extension settings.

### Limits

- A pause is classified by the timing of trusted input. Some native media controls and operating systems hide input events from the page. A manual pause can then be mistaken for a site pause. Browser autoplay rules, discarded tabs, closed shadow roots and protected pages can limit playback.
- A cross-origin player may run early page scripts before the worker verifies its parent rule. When enabling or disabling on an already loaded page, reload once if the site needs its original event handlers restored or the guard installed before the first page script.
- Auto-next avoids ambiguous controls, disabled buttons, form submissions and downloads. A player or website can still reject scripted navigation. Test a new rule on a lesson before leaving it unattended.
- Background Play does not bypass DRM, login, paywalls, quizzes or proctoring. It does not change playback speed, skip content or mark lessons complete.

## Test and package

Use Node.js 20.1 or later and npm. Playwright is a development dependency. No build is required to load the extension.

```sh
npm ci
npx playwright install chromium --no-shell
npm test
```

`npm run test:unit` covers the page-world behavior and settings validation. `npm run test:browser` loads an unpacked extension in disposable browser profiles, with local fixtures and real HTML media events. Install and localization checks use the shipped manifest. Tests that need site access pre-grant hosts in a temporary copy so the browser's native permission dialog doesn't block automation.

Run the same browser suite with a compatible local Edge executable by setting `BROWSER_PATH`, for example on Linux.

```sh
BROWSER_PATH=/usr/bin/microsoft-edge npm run test:browser
```

Use `npm run screenshots` to refresh the three images above. With the `zip` command installed, `npm run package` writes `dist/background-play-1.0.0.zip` with the manifest at the archive root for both browsers.

## Store submissions

[Download the Chrome and Edge kit](https://github.com/jomardyan/Background-Play-extension/raw/refs/heads/main/store/background-play-store-kit-1.0.0.zip) or [browse its upload guide](store/README.md). Extract the kit and open `START.html`. Upload only the ZIP inside `store/upload/` as the extension package.

Use `npm run store:art` to capture the English and Polish screens and render the logos and promotional artwork. Run `npm run store:kit` to rebuild and validate the submission files with `zip` and `unzip` installed. These commands do not publish anything.
