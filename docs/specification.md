# Background Play extension specification

Dec 16, 2026 · @Hayk Jomardyan

## Overview

Background Play is a Manifest V3 extension for Chrome and Edge that keeps web media playing when the user switches tabs or windows, and optionally advances to the next lesson when a video ends. It works on any site the user enables, with no site-specific code required for the common cases.

### Problem

Many e-learning, streaming and training sites pause media when the page loses focus or becomes hidden. They detect this through the Page Visibility API (`document.hidden`, `visibilitychange`), window focus events (`blur`, `document.hasFocus()`) and pointer exit events. Users who listen while working in another window must return to the tab to resume playback and click Next after each section.

### Goals

- Keep audio and video playing on enabled sites when the tab is hidden or the window loses focus.
- Respect deliberate user pauses. Only site-initiated pauses are reversed.
- Advance to the next section automatically when media ends, with a configurable delay.
- Work across same-origin and cross-origin iframes, including embedded Vimeo, YouTube, Wistia and Video.js players.
- Operate on an opt-in, per-site basis with a one-click toggle in the toolbar.
- Ship one codebase to the Chrome Web Store and Microsoft Edge Add-ons.

### Non-goals

- Bypassing DRM, paywalls, login, CAPTCHAs or proctoring software.
- Faking progress, quiz answers or completion records without the media actually playing.
- Speeding up or skipping media content.
- Collecting, transmitting or analysing any user data.
- Supporting Firefox or Safari in version 1. The architecture keeps this possible later.

### Target users

- Learners on video course platforms who listen while multitasking.
- Users of internal corporate training portals with focus-based pausing.
- Developers and testers who need background playback during QA.

## Functional requirements

Version 1 ships every Must requirement. Should items enter version 1 if time allows, and Could items move to the roadmap.

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-01 | Report `document.hidden` as `false` and `document.visibilityState` as `visible`, including the `webkit` prefixed variants. | Must |
| FR-02 | Make `document.hasFocus()` return `true`. | Must |
| FR-03 | Stop `visibilitychange`, `webkitvisibilitychange` and `freeze` events from reaching page listeners. | Must |
| FR-04 | Stop `blur` events targeted at `window` or `document`, without affecting `blur` on form fields. | Must |
| FR-05 | Stop `mouseleave` and `mouseout` events that signal the pointer leaving the page, without affecting element hover behaviour. | Should |
| FR-06 | Ignore later `addEventListener` calls and `on*` handler assignments for the blocked event types on `window` and `document`. | Must |
| FR-07 | Detect `pause` events on every `<video>` and `<audio>` element and resume playback when the pause was not caused by the user. | Must |
| FR-08 | Treat a pause as user-initiated when a pointer, keyboard or media key action occurred within a configurable window, 1000 ms by default. | Must |
| FR-09 | Hook media elements added after page load, inside shadow DOM and inside same-origin and cross-origin iframes. | Must |
| FR-10 | On `ended`, find and click the Next control after a configurable delay, 2500 ms by default. | Must |
| FR-11 | Allow a per-site CSS selector for the Next control that overrides automatic detection. | Must |
| FR-12 | Provide a visual element picker that records the Next control selector for the current site. | Should |
| FR-13 | Show a toolbar badge with the state for the current tab, ON, OFF or a count of hooked media. | Must |
| FR-14 | Toggle the current site on or off from the popup and with a keyboard shortcut. | Must |
| FR-15 | Offer a global mode that applies to all sites, off by default. | Should |
| FR-16 | Provide an options page for site rules, defaults, import and export of settings as JSON. | Must |
| FR-17 | Send a desktop notification when auto-next fails to find a control, rate-limited to one per tab per 5 minutes. | Could |
| FR-18 | Pause auto-next after a configurable number of consecutive sections, as a safety stop. | Could |
| FR-19 | Localise the interface in English and Polish. | Should |

## Component design

The extension splits work by JavaScript realm. Only the visibility spoof must run in the page's own realm. Everything that needs extension APIs or settings runs in the isolated content script, which shares the DOM with the page and can control media elements directly.

### 1. Page-world injector (`inject-main.js`)

Runs in the `MAIN` world at `document_start` in every frame of an enabled site, before any page script. It needs no settings, because it is only registered on enabled sites.

- Redefines `hidden`, `webkitHidden`, `visibilityState` and `webkitVisibilityState` getters on `Document.prototype` and on the `document` instance.
- Replaces `Document.prototype.hasFocus` with a function that returns `true`.
- Registers capture-phase listeners on `window` and `document` for the blocked event types and calls `stopImmediatePropagation()` when the event is page-level. Because it runs first, its listeners always precede the page's own.
- Wraps `EventTarget.prototype.addEventListener` to drop blocked types on `window` and `document`, and defines no-op setters for `onblur`, `onvisibilitychange` and `onpagehide`.
- Optional hardening keeps `Function.prototype.toString` output native-looking for the patched functions, through a `Proxy`. Ship this behind a setting, off by default.

```javascript
const fake = (o, p, v) => Object.defineProperty(o, p, { get: () => v, configurable: true });
[Document.prototype, document].forEach(o => {
  fake(o, 'hidden', false);
  fake(o, 'visibilityState', 'visible');
});
Document.prototype.hasFocus = () => true;
```

### 2. Isolated content script (`content.js`)

Runs in the `ISOLATED` world at `document_start` in every frame of an enabled site. It owns three modules.

- **Media guard** finds `<video>` and `<audio>` elements, including inside open shadow roots, through a `MutationObserver` and a periodic sweep every 2 seconds. On `pause`, it checks the user-intent window and calls `play()` after 150 ms if the pause came from the site.
- **Intent tracker** records the timestamp of trusted `pointerdown`, `keydown` and `touchstart` events in the capture phase. Untrusted events (`isTrusted === false`) are ignored.
- **Auto-next engine** handles `ended` events. See the next section.

A loop guard stops resuming a media element if the site pauses it more than 5 times in 10 seconds. The badge then shows a warning, so the extension never fights the site in an endless pause and play cycle.

### 3. Service worker (`background.js`)

The Manifest V3 service worker is event-driven and may stop at any time, so it keeps no in-memory state. Per-tab state lives in `chrome.storage.session` and settings in `chrome.storage.sync`.

- Registers and unregisters content scripts per site through `chrome.scripting.registerContentScripts` with `persistAcrossSessions: true`.
- Requests host permissions at toggle time through `chrome.permissions.request`, triggered by the popup click.
- Updates the action badge and icon per tab from content script messages.
- Handles the keyboard shortcut through `chrome.commands`.
- Reloads or re-injects the current tab after a toggle, through `chrome.scripting.executeScript`, so the change applies without a manual reload where possible.

### 4. Popup (`popup.html`)

- Site toggle for the current origin, with a clear on and off state.
- Status line with the count of hooked media elements, last resume time and auto-next state.
- Quick controls for auto-next on or off, delay and the Pick Next button action.
- Link to the options page.

### 5. Options page (`options.html`)

- Table of site rules with origin, enabled state, auto-next, delay, Next selector and frame origins.
- Global defaults for the user-intent window, delay, safety stop and global mode.
- Import and export of all settings as a JSON file, validated against the schema before import.

### 6. Element picker (`picker.js`)

Injected on demand into the isolated world. It highlights elements under the pointer, captures a click, and generates a stable selector. Preference order is `id`, `data-*` test attributes, `aria-label`, and finally a short structural path. The selector is saved to the site rule and verified by a live match count before saving.
