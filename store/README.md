# Background Play · Store submission kit

**[Download the full kit](https://github.com/jomardyan/Background-Play-extension/raw/refs/heads/main/store/background-play-store-kit-1.0.0.zip)** and extract it. Open **START.html** for a local gallery, field copy buttons and the submission checklist. It works offline. The store dashboards, support and policy links require internet access.

Use **[background-play-1.0.0.zip](upload/background-play-1.0.0.zip)** for the package field in both stores. Keep this inner ZIP compressed. The outer kit includes the artwork and forms you submit separately.

![Background Play marquee showing the extension icon over two browser tabs with an audio waveform](artwork/promo-1400x560.png)

## Upload map

| Field | Chrome Web Store | Microsoft Edge Add-ons |
| --- | --- | --- |
| Publisher portal | [Developer Dashboard](https://chrome.google.com/webstore/devconsole) | [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview) |
| Extension package | [Version 1.0.0](upload/background-play-1.0.0.zip) | Same ZIP |
| Suggested category | Education | Productivity |
| Languages | English and Polish | English and Polish |
| Name and summary | Supplied by the localized manifest | Supplied by the localized manifest |
| Description | [English](listings/en/description.txt) · [Polish](listings/pl/description.txt) | Use the same localized descriptions |
| Icon or logo | [128 × 128 PNG](artwork/chrome-128x128.png), also inside the ZIP | [300 × 300 PNG](artwork/edge-300x300.png) for each language |
| Small promotional tile | [440 × 280](artwork/promo-440x280.png) | Same image for both languages |
| Marquee or large tile | [1400 × 560](artwork/promo-1400x560.png) | Same image for both languages |
| Screenshots | Five 1280 × 800 PNGs per locale | Same five per locale |
| Search terms | Use the description as written | [English](listings/en/search-terms.txt) · [Polish](listings/pl/search-terms.txt), one term per line |
| Privacy and permissions | [Field text](review/) | Same explanations |
| Test instructions | [Reviewer notes](review/testing-notes.txt) | Paste under Notes for certification |

### Screenshot order

| Feature | English | Polish |
| --- | --- | --- |
| 1 · Background playback | [![English toolbar](screenshots/en/01-background-play.png)](screenshots/en/01-background-play.png) | [![Polish toolbar](screenshots/pl/01-background-play.png)](screenshots/pl/01-background-play.png) |
| 2 · Auto-next | [![English delay control](screenshots/en/02-auto-next.png)](screenshots/en/02-auto-next.png) | [![Polish delay control](screenshots/pl/02-auto-next.png)](screenshots/pl/02-auto-next.png) |
| 3 · Button picker | [![English picker](screenshots/en/03-picker.png)](screenshots/en/03-picker.png) | [![Polish picker](screenshots/pl/03-picker.png)](screenshots/pl/03-picker.png) |
| 4 · Site rules | [![English site rules](screenshots/en/04-site-rules.png)](screenshots/en/04-site-rules.png) | [![Polish site rules](screenshots/pl/04-site-rules.png)](screenshots/pl/04-site-rules.png) |
| 5 · Safety stop | [![English limits](screenshots/en/05-safety-stop.png)](screenshots/en/05-safety-stop.png) | [![Polish limits](screenshots/pl/05-safety-stop.png)](screenshots/pl/05-safety-stop.png) |

These are captures of the extension in disposable browser profiles with local example pages. The gallery uses explanatory captions outside the controls. Both promotional tiles are language-neutral. No third-party site or endorsement is depicted.

## Privacy and reviewer fields

- **Privacy policy URL** — https://github.com/jomardyan/Background-Play-extension/blob/main/PRIVACY.md
- **Polish policy** — https://github.com/jomardyan/Background-Play-extension/blob/main/store/privacy-pl.md
- **Support** — https://github.com/jomardyan/Background-Play-extension/issues
- **Project information** — https://github.com/jomardyan/Background-Play-extension

Use [single purpose](review/single-purpose.txt) for both forms. The separate justifications cover [activeTab](review/activeTab.txt), [scripting](review/scripting.txt), [storage](review/storage.txt), [notifications](review/notifications.txt) and [optional host permissions](review/host-access.txt). The [remote code](review/remote-code.txt) answer for this build is **No**.

Review [data use](review/data-use.txt) against the exact questions in each dashboard. For fields covering handling, the relevant categories are **Web history** for page and player origins, **User activity** for interaction and playback timing, and **Website content** for media elements, control labels and selectors. There is no log of visited pages. Processing is local, with optional browser-managed settings sync. The developer receives no telemetry. If a form specifically asks about transmission or collection, use its definition and distinguish browser sync from developer collection.

### Before submitting

1. Confirm this is the first submission of version 1.0.0. An update to a published extension requires a higher manifest version and a rebuilt ZIP.
2. Select your publisher identity, support contact, distribution regions, visibility and any required trader status in the dashboards. This build has no purchases, advertising or mature content.
3. Review the public policy and disclosures, including local use of page information, the optional compatibility setting and browser sync. Confirm the contact channel and that all links work outside your account. Only the publisher can make the final certifications.
4. Save both language listings. Edge needs a description and logo for each language. Review each store preview before submitting. The optional YouTube video field can be left blank.
5. The [local demo](demo/index.html) needs no credentials. From the extracted kit root run `python3 -m http.server 8765 --bind 127.0.0.1 --directory store/demo`, open http://127.0.0.1:8765/ and follow the instructions. The demo remains outside the extension ZIP.

### Official references

[Chrome images](https://developer.chrome.com/docs/webstore/images) · [Chrome listing guidance](https://developer.chrome.com/docs/webstore/best-listing) · [Chrome privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [Chrome user data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) · [Microsoft Edge submission steps](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension) · [Edge policies](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies)
