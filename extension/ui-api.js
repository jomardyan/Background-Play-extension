import { permissionFor, requiredOrigins, validateSettings } from './settings.js';
export { validateSettings };

function failure(code) {
  return Object.assign(new Error(code), { code });
}

async function request(message) {
  const reply = await chrome.runtime.sendMessage(message);
  if (!reply?.ok) throw failure(reply?.code ?? 'unavailable');
  return reply.result;
}

async function grant(origins) {
  if (origins.length && !await chrome.permissions.request({ origins })) {
    throw failure('permissionDenied');
  }
}

export function getSettings() {
  return request({ type: 'settings' });
}

export async function saveSettings(value) {
  const settings = validateSettings(value);
  await grant(requiredOrigins(settings));
  return request({ type: 'save', settings });
}

let current;
export async function getPopup() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  current = await request({ type: 'popup', tabId: tab.id });
  return current;
}

export async function updateSite(tabId, origin, patch) {
  if (patch.enabled) {
    // Request directly in the popup's click handler, before messaging the worker.
    const frames = current?.origin === origin ? current.rule.frameOrigins : [];
    await grant([...new Set([origin, ...frames].map(permissionFor))]);
  }
  return request({ type: 'update', tabId, origin, patch });
}

export function startPicker(tabId) {
  return request({ type: 'pick', tabId });
}
