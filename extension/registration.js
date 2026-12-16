import { patternFor, requiredOrigins } from './settings.js';

export function pageScripts({ harden }, allowFrame = false) {
  return [
    ...allowFrame ? ['allow-frame.js'] : [],
    ...harden ? ['harden.js'] : [],
    'inject-main.js',
  ];
}

export function registrations(settings) {
  const { defaults, sites } = settings;
  const enabled = [];
  const excluded = [];
  const embedded = new Set();
  for (const [origin, rule] of Object.entries(sites)) {
    if (rule.enabled) {
      enabled.push(patternFor(origin));
      for (const frame of rule.frameOrigins) embedded.add(patternFor(frame));
    } else {
      excluded.push(patternFor(origin));
    }
  }

  const common = {
    allFrames: true,
    persistAcrossSessions: true,
    matchOriginAsFallback: true,
    runAt: 'document_start',
  };
  if (!defaults.globalMode && !enabled.length) return [];

  const matches = defaults.globalMode ? requiredOrigins(settings) : enabled;
  return [
    {
      ...common, id: 'background-play-main', world: 'MAIN',
      matches,
      ...(defaults.globalMode && excluded.length ? { excludeMatches: excluded } : {}),
      // With exceptions, cross-origin frames need the top-level rule checked first.
      js: pageScripts(defaults, defaults.globalMode && !excluded.length),
    },
    {
      ...common, id: 'background-play-content', world: 'ISOLATED',
      matches: defaults.globalMode ? matches : [...new Set([...matches, ...embedded])],
      js: ['content.js'],
    },
  ];
}

export async function register(settings) {
  const scripts = registrations(settings);
  const existing = await chrome.scripting.getRegisteredContentScripts();
  const ids = existing.map(script => script.id);
  if (!scripts.length) {
    if (ids.length) await chrome.scripting.unregisterContentScripts({ ids });
    return;
  }
  const add = scripts.filter(script => !ids.includes(script.id));
  const update = scripts.filter(script => ids.includes(script.id))
    .map(script => ({ excludeMatches: [], ...script }));
  if (add.length) await chrome.scripting.registerContentScripts(add);
  if (update.length) await chrome.scripting.updateContentScripts(update);
}

// Settings can change while a lesson is playing. Re-initialize in place, keeping
// the playback position. Cross-origin frames get the page script only after init.
export async function refreshTab(tabId, before, after, exclusionsChanged) {
  const target = { tabId, allFrames: true };
  const inject = (world, files) => chrome.scripting.executeScript({
    target, world, files, injectImmediately: true,
  });
  if (!after.enabled) {
    // Stop playback handling even when host access has just been revoked.
    await chrome.tabs.sendMessage(tabId, { type: 'configure', config: null }).catch(() => {});
  }
  if (before.enabled && (!after.enabled || exclusionsChanged || before.harden !== after.harden ||
      before.globalMode !== after.globalMode ||
      JSON.stringify(before.frameOrigins) !== JSON.stringify(after.frameOrigins))) {
    await inject('MAIN', ['restore.js']);
  }
  if (after.enabled) {
    await inject('MAIN', pageScripts(after));
    await inject('ISOLATED', ['content.js']);
  }
}
