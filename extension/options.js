import { getSettings, saveSettings, validateSettings } from './ui-api.js';
import { originOf } from './settings.js';
import { byId, localize, notice, showError, t } from './ui.js';

const editor = byId('editor');
const sites = byId('sites');
const template = byId('siteRule').content;
const defaultFields = byId('defaults').querySelectorAll('input');
const file = byId('importFile');
const discard = byId('discard');

document.title = t('extensionName') + ' · ' + t('settings');
localize(template);

function edit() {
  discard.hidden = false;
  notice();
}

function showRows() {
  byId('rules').hidden = !sites.rows.length;
  byId('empty').hidden = !!sites.rows.length;
}

function addRow(origin, rule) {
  const row = template.firstElementChild.cloneNode(true);
  for (const input of row.querySelectorAll('input')) {
    if (input.type === 'checkbox') input.checked = rule[input.name];
    else if (input.name === 'origin') input.value = origin;
    else if (input.name === 'frameOrigins') input.value = rule.frameOrigins.join(', ');
    else input.value = rule[input.name];
  }
  row.querySelector('button').addEventListener('click', () => {
    row.remove();
    showRows();
    edit();
    byId('addSite').focus();
  });
  sites.append(row);
  return row;
}

function render(settings) {
  for (const field of defaultFields) {
    const value = settings.defaults[field.name];
    if (field.type === 'checkbox') field.checked = value;
    else field.value = value;
  }
  sites.replaceChildren();
  for (const [origin, rule] of Object.entries(settings.sites)) addRow(origin, rule);
  showRows();
  discard.hidden = true;
}

function invalid(field, key) {
  field.focus();
  throw Object.assign(new Error(key), { code: key });
}

function collect() {
  const settings = { version: 1, defaults: {}, sites: {} };
  for (const field of defaultFields) {
    settings.defaults[field.name] = field.type === 'checkbox' ? field.checked : field.valueAsNumber;
  }
  const seen = new Set();
  for (const row of sites.rows) {
    const field = name => row.querySelector('[name="' + name + '"]');
    const origin = field('origin').value.trim();
    const normalized = originOf(origin);
    if (!normalized) invalid(field('origin'), 'invalidOrigin');
    if (seen.has(normalized)) invalid(field('origin'), 'duplicateOrigin');
    seen.add(normalized);
    settings.sites[origin] = {
      enabled: field('enabled').checked,
      autoNext: field('autoNext').checked,
      delayMs: field('delayMs').valueAsNumber,
      nextSelector: field('nextSelector').value.trim(),
      frameOrigins: field('frameOrigins').value.split(/[,\s]+/).filter(Boolean),
    };
  }
  return validateSettings(settings);
}

async function load() {
  editor.disabled = true;
  try {
    render(await getSettings());
    notice();
    editor.disabled = false;
  } catch (error) {
    showError(error, 'loadFailed');
  }
}

editor.addEventListener('input', event => {
  if (event.target !== file) edit();
});
discard.addEventListener('click', load);
byId('addSite').addEventListener('click', () => {
  const row = addRow('', {
    enabled: true,
    autoNext: byId('autoNext').checked,
    delayMs: byId('delayMs').value,
    nextSelector: '',
    frameOrigins: [],
  });
  showRows();
  edit();
  row.querySelector('input').focus();
});

byId('settings').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const candidate = collect();
    editor.disabled = true;
    notice('saving');
    render(await saveSettings(candidate));
    notice('saved');
  } catch (error) {
    showError(error);
  } finally {
    editor.disabled = false;
    byId('notice').scrollIntoView({ block: 'nearest' });
  }
});

// Stage imports for review. Only an explicit Save requests site permissions.
byId('import').addEventListener('click', () => file.click());
file.addEventListener('change', async () => {
  const selected = file.files[0];
  if (!selected) return;
  file.value = '';
  try {
    const settings = validateSettings(JSON.parse(await selected.text()));
    render(settings);
    discard.hidden = false;
    notice('importReview');
  } catch (error) {
    showError(error, 'invalidSettings');
  }
});

byId('export').addEventListener('click', () => {
  if (!byId('settings').reportValidity()) return;
  try {
    const json = JSON.stringify(collect(), null, 2);
    const link = document.createElement('a');
    link.download = 'background-play.json';
    link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (error) {
    showError(error, 'invalidSettings');
  }
});

chrome.storage.onChanged.addListener((_, area) => {
  if (area === 'sync' && !editor.disabled && discard.hidden) load();
});
load();
