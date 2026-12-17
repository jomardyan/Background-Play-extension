import { configFor, defaultSettings, originOf, permissionFor, requiredOrigins, ruleFor, validateSettings } from './settings.js';
import { register, refreshTab } from './registration.js';
import { badge, forgetTab, forTab, frameMessage, readTab, resetForSettings, summary } from './tabs.js';

// Locks serialize read/modify/write operations. Everything needed after worker
// suspension lives in sync storage (settings) or session storage (tab state).
const withSettings = work => navigator.locks.request('settings', work);

async function readSettings() {
  const data = await chrome.storage.sync.get(null);
  const settings = defaultSettings();
  if (data.defaults) settings.defaults = data.defaults;
  for (const [key, rule] of Object.entries(data)) {
    if (key.startsWith('site:')) settings.sites[key.slice(5)] = rule;
  }
  return validateSettings(settings);
}

async function writeSettings(settings, previous) {
  // One sync item per origin avoids Chrome's 8 KiB per-item quota on large lists.
  const data = { defaults: settings.defaults };
  for (const [origin, rule] of Object.entries(settings.sites)) data['site:' + origin] = rule;
  await chrome.storage.sync.set(data);
  const removed = Object.keys(previous.sites).filter(origin => !settings.sites[origin]);
  if (removed.length) await chrome.storage.sync.remove(removed.map(origin => 'site:' + origin));
}

// Synced preferences can arrive on a device which hasn't granted access yet.
async function permittedSettings(settings) {
  const result = structuredClone(settings);
  const granted = origin => chrome.permissions.contains({ origins: [permissionFor(origin)] });
  if (settings.defaults.globalMode) {
    if (await chrome.permissions.contains({ origins: requiredOrigins(settings) })) return result;
    result.defaults.globalMode = false;
  }
  await Promise.all(Object.entries(result.sites).map(async ([origin, rule]) => {
    if (!rule.enabled) return;
    rule.enabled = await granted(origin);
    const allowed = await Promise.all(rule.frameOrigins.map(granted));
    rule.frameOrigins = rule.frameOrigins.filter((_, i) => allowed[i]);
  }));
  return result;
}

async function activeSettings() {
  const { applied } = await chrome.storage.session.get('applied');
  return applied ?? permittedSettings(await readSettings());
}

function exclusions({ defaults, sites }) {
  if (!defaults.globalMode) return [];
  return Object.keys(sites).filter(origin => !sites[origin].enabled).sort();
}

// Chrome storage can return object keys in a different order than an import.
function same(left, right) {
  const sorted = (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value;
  return JSON.stringify(left, sorted) === JSON.stringify(right, sorted);
}

async function reconcile(desired, force = false) {
  const settings = await permittedSettings(desired);
  const { applied } = await chrome.storage.session.get('applied');
  if (!force && same(applied, settings)) return;
  await register(settings);
  const previous = applied || defaultSettings();
  await chrome.storage.session.set({ applied: settings });
  const exclusionsChanged = !same(exclusions(previous), exclusions(settings));
  const tabs = await chrome.tabs.query({});
  await Promise.allSettled(tabs.map(tab => forTab(tab.id, async () => {
    // When site access is revoked Chrome can stop reporting the tab URL.
    const origin = originOf(tab.url) || (await readTab(tab.id))?.origin;
    if (!origin) return;
    const before = configFor(previous, origin);
    const after = configFor(settings, origin);
    if (!force && !exclusionsChanged && same(before, after)) return;
    if (!before.enabled && !after.enabled) return;
    await resetForSettings(tab.id, before, after);
    await badge(tab.id, after.enabled);
    await refreshTab(tab.id, before, after, exclusionsChanged);
  })));
}

async function save(value, previous) {
  const settings = validateSettings(value);
  // A failed permission prompt in the UI never reaches this point.
  await writeSettings(settings, previous);
  await reconcile(settings);
  return settings;
}

async function update(settings, origin, patch) {
  return save({
    ...settings,
    sites: { ...settings.sites, [origin]: { ...ruleFor(settings, origin), ...patch } },
  }, settings);
}

async function popupRequest(message) {
  const settings = await readSettings();
  if (message.type === 'settings') return settings;
  if (message.type === 'save') return save(message.settings, settings);
  const { tabId } = message;
  const tab = await chrome.tabs.get(tabId);
  const origin = originOf(tab.url);
  const rule = ruleFor(settings, origin);
  if (message.type === 'popup') {
    const state = await readTab(tabId);
    rule.enabled = ruleFor(await activeSettings(), origin).enabled;
    return {
      tabId, origin, rule, defaults: settings.defaults,
      status: summary(state?.origin === origin && rule.enabled ? state : null),
    };
  }
  if (!origin) throw new Error('Unsupported tab');
  if (message.type === 'update' && origin === message.origin) {
    await update(settings, origin, message.patch);
    return;
  }
  if (message.type === 'pick' && rule.enabled) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId }, world: 'ISOLATED', files: ['picker.js'],
    });
    if (!result) throw new Error('Picker unavailable');
    return;
  }
  throw new Error('Site changed');
}

async function picked(sender, selector) {
  if (sender.frameId !== 0 || typeof selector !== 'string' || !selector.trim()) return false;
  const state = await readTab(sender.tab.id);
  if (state?.frames[0]?.documentId !== sender.documentId) return false;
  const settings = await readSettings();
  if (!ruleFor(settings, state.origin).enabled) return false;
  await update(settings, state.origin, { nextSelector: selector });
  return true;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  if (sender.url?.startsWith(chrome.runtime.getURL(''))) {
    withSettings(() => popupRequest(message)).then(
      result => respond({ ok: true, result }),
      error => respond({ ok: false, code: error.code || 'saveFailed' }),
    );
  } else if (sender.tab && sender.documentId) {
    const operation = message.type === 'picked'
      ? withSettings(() => picked(sender, message.selector))
      : forTab(sender.tab.id, async () => {
        const needsSettings = ['init', 'ended', 'advanceDue'].includes(message.type);
        return frameMessage(message, sender, needsSettings && await activeSettings());
      });
    operation.then(respond, () => respond(null));
  } else {
    return;
  }
  return true;
});

async function toggle(tab) {
  const origin = originOf(tab?.url);
  if (!origin) return;
  // Show the data-use notice before the first host grant. Subsequent
  // keyboard toggles work directly with the user's existing permission.
  const enabled = ruleFor(await activeSettings(), origin).enabled;
  if (!enabled) {
    const { frameOrigins } = ruleFor(await readSettings(), origin);
    const origins = [...new Set([origin, ...frameOrigins].map(permissionFor))];
    if (!await chrome.permissions.contains({ origins })) {
      // Chrome versions before 127 restrict openPopup to managed installs.
      if (chrome.action.openPopup) {
        try {
          await chrome.action.openPopup();
          return;
        } catch { /* Older browsers use the native permission prompt. */ }
      }
      if (!await chrome.permissions.request({ origins })) return;
    }
  }
  await withSettings(async () => update(await readSettings(), origin, { enabled: !enabled }));
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'toggle-site') toggle(tab).catch(() => chrome.action.openPopup?.());
});

function synchronize(force) {
  return withSettings(async () => reconcile(await readSettings(), force));
}

function startup() {
  chrome.storage.sync.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  chrome.action.setBadgeText({ text: 'OFF' });
  chrome.action.setBadgeBackgroundColor({ color: '#536576' });
  synchronize(true);
}
chrome.runtime.onInstalled.addListener(startup);
chrome.runtime.onStartup.addListener(startup);
chrome.storage.onChanged.addListener((_, area) => {
  if (area === 'sync') synchronize(false);
});
chrome.permissions.onAdded.addListener(() => synchronize(false));
chrome.permissions.onRemoved.addListener(() => synchronize(false));
chrome.tabs.onRemoved.addListener(id => forTab(id, () =>
  chrome.storage.session.remove(['tab:' + id, 'notice:' + id])));
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (change.status !== 'loading') return;
  forTab(id, async () => {
    const origin = originOf(tab.url);
    const state = await readTab(id);
    if (!origin || state?.origin !== origin) await forgetTab(id);
    const enabled = !!origin && ruleFor(await activeSettings(), origin).enabled;
    await badge(id, enabled, state?.origin === origin ? state : null);
  }).catch(() => {}); // A tab can close before the badge update.
});
