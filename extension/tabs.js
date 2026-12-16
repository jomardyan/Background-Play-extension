import { configFor, originOf } from './settings.js';
import { pageScripts } from './registration.js';

const key = tabId => 'tab:' + tabId;
export const forTab = (tabId, work) => navigator.locks.request(key(tabId), work);

export async function readTab(tabId) {
  return (await chrome.storage.session.get(key(tabId)))[key(tabId)];
}

export function forgetTab(tabId) {
  return chrome.storage.session.remove(key(tabId));
}

export function summary(state) {
  const frames = Object.values(state?.frames ?? {});
  return {
    count: frames.reduce((sum, frame) => sum + frame.count, 0),
    warning: frames.some(frame => frame.warning),
    lastResume: state?.lastResume ?? 0,
    stopped: !!state?.stopped,
  };
}

export async function badge(tabId, enabled, state) {
  const { count, warning } = summary(state);
  const text = !enabled ? 'OFF' : warning ? '!' : count ? String(count) : 'ON';
  const color = !enabled ? '#536576' : warning ? '#b54c0b' : '#00756e';
  const icon = enabled ? 'icon' : 'off';
  const path = Object.fromEntries([16, 32, 48].map(size => [size, 'icons/' + icon + size + '.png']));
  await Promise.all([
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setBadgeBackgroundColor({ tabId, color }),
    chrome.action.setIcon({ tabId, path }),
  ]);
}

async function persist(tabId, state) {
  await chrome.storage.session.set({ [key(tabId)]: state });
}

export async function resetForSettings(tabId, before, after) {
  if (!before.enabled || !after.enabled) return forgetTab(tabId);
  const state = await readTab(tabId);
  if (!state) return;
  state.frames = {};
  delete state.pending;
  if (before.autoNext !== after.autoNext || before.safetyStop !== after.safetyStop) {
    state.consecutive = 0;
    state.stopped = false;
  }
  await persist(tabId, state);
}

// A document ID cannot be reused by an unrelated page after navigation.
async function send(tabId, documentId, message) {
  if (!documentId) return false;
  try {
    return await chrome.tabs.sendMessage(tabId, message, { documentId });
  } catch {
    return false; // The frame may have navigated or been removed.
  }
}

async function init(sender, state, settings) {
  const { tab, frameId, documentId } = sender;
  const frame = originOf(sender.origin || sender.url);
  const origin = frameId === 0 ? frame : originOf(tab.url);
  const config = configFor(settings, origin);
  if (!origin || !frame || !config.enabled) return null;
  if (frame !== origin) {
    if (config.globalMode ? settings.sites[frame]?.enabled === false : !config.frameOrigins.includes(frame)) {
      return null;
    }
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, documentIds: [documentId] },
      world: 'MAIN', files: pageScripts(config, true), injectImmediately: true,
    });
  }

  if (state?.origin !== origin) {
    state = { origin, frames: {}, consecutive: 0 };
  }
  if (frameId === 0 && state.frames[0] && state.frames[0].documentId !== documentId) {
    // A normal same-site lesson navigation keeps the safety counter.
    state.frames = {};
    delete state.pending;
  }
  state.frames[frameId] = { documentId, count: 0, warning: false };
  await persist(tab.id, state);
  await badge(tab.id, true, state);
  return { ...config, lastIntent: state.lastIntent || 0 };
}

async function notify(tabId) {
  // Rate limiting is per tab, even through settings changes or navigation.
  const key = 'notice:' + tabId;
  const now = Date.now();
  if (now - ((await chrome.storage.session.get(key))[key] || 0) < 300_000) return;
  await chrome.storage.session.set({ [key]: now });
  await chrome.notifications.create('next-' + tabId, {
    type: 'basic', iconUrl: 'icons/icon128.png',
    title: chrome.i18n.getMessage('extensionName'), message: chrome.i18n.getMessage('noNext'),
  }).catch(() => {}); // The OS or browser may disable notifications.
}

async function autoNext(message, sender, state, config) {
  const tabId = sender.tab.id;
  const main = state.frames[0]?.documentId;
  if (!config.autoNext || state.stopped || !main) return;

  if (message.type === 'ended') {
    if (state.pending) return;
    const token = crypto.randomUUID();
    // A content timer survives worker suspension even for a 60-second delay.
    if (await send(tabId, main, { type: 'wait', token, delayMs: config.delayMs })) {
      state.pending = { token, source: sender.documentId };
    }
  } else {
    if (sender.frameId !== 0 || !state.pending || message.token !== state.pending.token) return;
    const { source } = state.pending;
    delete state.pending;
    const action = { type: 'advance', selector: config.nextSelector };
    // Course navigation is usually outside the embedded player.
    const clicked = await send(tabId, main, action) ||
      (source !== main && await send(tabId, source, action));
    if (clicked) {
      state.consecutive++;
      state.stopped = config.safetyStop > 0 && state.consecutive >= config.safetyStop;
    } else {
      state.consecutive = 0;
      await notify(tabId);
    }
  }
  await persist(tabId, state);
}

export async function frameMessage(message, sender, settings) {
  const { tab: { id }, documentId, frameId } = sender;
  const state = await readTab(id);
  if (message.type === 'init') return init(sender, state, settings);
  const frame = state?.frames[frameId];
  if (!frame || frame.documentId !== documentId) return;
  switch (message.type) {
    case 'status':
      frame.count = message.count;
      frame.warning = message.warning;
      if (message.resumed) state.lastResume = Date.now();
      break;
    case 'leaving':
      delete state.frames[frameId];
      if (!frameId) {
        state.frames = {};
        delete state.pending;
      } else if (documentId === state.pending?.source) {
        delete state.pending;
      }
      break;
    case 'intent':
      state.lastIntent = Date.now();
      // A manual navigation or replay during the countdown takes precedence.
      delete state.pending;
      await Promise.all(Object.values(state.frames)
        .filter(other => other !== frame)
        .map(other => send(id, other.documentId, { type: 'intent', time: state.lastIntent })));
      return persist(id, state);
    case 'ended':
    case 'advanceDue':
      return autoNext(message, sender, state, configFor(settings, state.origin));
    default:
      return;
  }

  await persist(id, state);
  await badge(id, true, state);
}
