import { getPopup, startPicker, updateSite } from './ui-api.js';
import { byId, notice, showError, t } from './ui.js';

const enabled = byId('enabled');
const autoNext = byId('autoNext');
const delay = byId('delayMs');
const time = new Intl.DateTimeFormat(chrome.i18n.getUILanguage(), {
  hour: 'numeric', minute: '2-digit', second: '2-digit',
});

let page;
let pending = 0;
let revision = 0;

function render() {
  const { origin, rule, status } = page;
  byId('controls').hidden = !origin;
  if (!origin) {
    byId('state').textContent = t('extensionName');
    byId('origin').textContent = t('unsupported');
    enabled.checked = false;
    enabled.disabled = true;
    notice('unsupportedHint');
    return;
  }

  byId('origin').textContent = new URL(origin).host;
  byId('origin').title = origin;
  enabled.checked = rule.enabled;
  enabled.disabled = false;
  byId('site').classList.toggle('active', rule.enabled);
  byId('state').textContent = t(rule.enabled ? 'enabledHere' : 'disabledHere');
  byId('quick').disabled = !rule.enabled;
  autoNext.checked = rule.autoNext;
  if (document.activeElement !== delay) delay.value = rule.delayMs;
  byId('selector').textContent = rule.nextSelector || t('automatic');
  byId('selector').title = rule.nextSelector;
  byId('count').textContent = status.count;
  byId('lastResume').textContent = status.lastResume ? time.format(status.lastResume) : '—';

  if (!byId('notice').classList.contains('error')) {
    if (rule.enabled && status.warning) notice('loopWarning');
    else if (rule.enabled && rule.autoNext && status.stopped) notice('stopped');
    else notice();
  }
}

async function refresh() {
  if (pending) return;
  const request = ++revision;
  try {
    const current = await getPopup();
    if (request !== revision) return;
    page = current;
    render();
  } catch (error) {
    if (request !== revision) return;
    byId('state').textContent = t('unavailable');
    enabled.disabled = true;
    byId('quick').disabled = true;
    showError(error, 'loadFailed');
  }
}

async function update(patch) {
  // Start the permission request within the click's user gesture.
  ++revision;
  ++pending;
  // A delay edit commits on blur. Keep the next click usable while the
  // worker serializes the delay update and any action that follows it.
  if ('enabled' in patch) {
    enabled.disabled = true;
    byId('quick').disabled = true;
  }
  notice();
  try {
    await updateSite(page.tabId, page.origin, patch);
  } catch (error) {
    showError(error);
  } finally {
    --pending;
    await refresh();
  }
}

enabled.addEventListener('change', () => update({ enabled: enabled.checked }));
autoNext.addEventListener('change', () => update({ autoNext: autoNext.checked }));
delay.addEventListener('change', () => {
  if (delay.reportValidity()) update({ delayMs: delay.valueAsNumber });
});
delay.addEventListener('keydown', event => {
  if (event.key === 'Enter' && delay.reportValidity()) delay.blur();
});

byId('pickNext').addEventListener('click', async () => {
  try {
    await startPicker(page.tabId);
    window.close();
  } catch (error) {
    showError(error, 'unavailable');
  }
});
byId('options').addEventListener('click', () => chrome.runtime.openOptionsPage());

chrome.commands.getAll().then(commands => {
  const toggle = commands.find(command => !command.name.startsWith('_'));
  if (!toggle?.shortcut) return;
  byId('keys').textContent = toggle.shortcut.replaceAll('+', ' + ');
  byId('shortcut').hidden = false;
});
chrome.storage.onChanged.addListener((_, area) => {
  if (area === 'session' || area === 'sync') refresh();
});
refresh();
