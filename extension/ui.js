export const byId = id => document.getElementById(id);
export const t = key => chrome.i18n.getMessage(key);

export function localize(root = document) {
  for (const node of root.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const input of root.querySelectorAll('[data-label]')) {
    input.setAttribute('aria-label', t(input.dataset.label));
  }
  for (const input of root.querySelectorAll('[data-placeholder]')) {
    input.placeholder = t(input.dataset.placeholder);
  }
}

export function notice(key, error = false) {
  const box = byId('notice');
  box.hidden = !key;
  box.classList.toggle('error', error);
  box.textContent = key ? t(key) : '';
}

export function showError(error, fallback = 'saveFailed') {
  const keys = ['invalidSettings', 'invalidOrigin', 'invalidSelector', 'duplicateOrigin',
    'permissionDenied', 'unavailable', 'saveFailed'];
  notice(keys.includes(error.code) ? error.code : fallback, true);
}

document.documentElement.lang = chrome.i18n.getUILanguage();
const policy = document.documentElement.lang.startsWith('pl') ? 'store/privacy-pl.md' : 'PRIVACY.md';
document.querySelector('#dataUse a').href =
  'https://github.com/jomardyan/Background-Play-extension/blob/main/' + policy;
localize();
