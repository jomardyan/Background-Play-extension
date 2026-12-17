# Background Play privacy policy

Version 1.0.0 · [Po polsku](store/privacy-pl.md)

Background Play helps keep audio and video playing when you switch tabs or windows. It can also open the next lesson when playback ends. Both features are off by default. **The extension sends no telemetry or other data to its developer.** It contains no analytics, ads or remote code. Your browser may sync settings through your browser account.

## What the extension uses

- **Site addresses.** The toolbar and shortcut use temporary access to identify the current site. To match rules, the extension uses the origin of a page or embedded player, meaning its protocol, host and port. It does not keep a browsing log or save page paths and query strings as part of the site address.
- **Playback and input.** On enabled sites, the extension changes the visibility and focus signals that pages receive. It detects when audio or video pauses or ends. To respect deliberate pauses, it remembers when you last pressed a key, clicked or tapped. It records no key values, typed text, audio or video.
- **Page controls.** Auto-next checks buttons and links, including their labels and attributes, and can click a matching control. **Pick Next** highlights the element under the pointer and shows a CSS selector that identifies it. A selector can contain an ID or label from the page. Check it for personal details before saving. The site can observe the picker and respond to playback or navigation as it normally would.

## What the browser keeps

**Saved settings** include defaults, site and player origins, on/off choices, delays, safety limits and selectors. They stay in extension storage (`storage.sync`) until changed or removed. If extension sync is enabled, your browser provider may transfer these settings between devices under your account's sync preferences. The extension has no separate server or account.

**Session data** includes a copy of the active rules and temporary tab, frame and document identifiers, the current site, media counts, warnings, input and resume times, pending actions and safety counters. The extension uses these details to show status in the toolbar, coordinate playback across frames and limit missing-button notifications to once per tab every five minutes. Closing a tab clears its status. Restarting the browser clears session storage. This data does not sync.

## Your choices

- Choose sites in the toolbar and add embedded player origins in **Settings**. The browser asks for site access as needed. **All sites** is optional and requests access to HTTP and HTTPS sites. To exclude a site in this mode, turn it off in the toolbar and keep its disabled rule.
- In **Settings**, review, edit or remove rules and save your changes. **Export JSON** downloads a copy of your settings. Delete downloaded copies separately. **Import JSON** reads your chosen file on your device and replaces saved settings only after you confirm by saving.
- Manage sync in your browser profile. Revoke site permissions separately in the browser's extension settings. In Microsoft Edge, open **Extensions → Manage extensions → Background Play → Details**.

## Limited use and contact

Background Play follows the [Chrome Web Store Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use) by using browser API data only for the playback features described here. The extension does not sell data, use it for profiling or credit decisions, or send it to people for review.

For privacy questions, use [GitHub Issues](https://github.com/jomardyan/Background-Play-extension/issues). Issues are public. Please leave out private URLs, account details and settings files.
