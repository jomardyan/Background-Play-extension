// Keep the portable JSON format in sync with docs/settings.schema.json.
export function defaultSettings() {
  return {
    version: 1,
    defaults: {
      intentMs: 1000,
      delayMs: 2500,
      safetyStop: 0,
      globalMode: false,
      autoNext: false,
      harden: false,
    },
    sites: {},
  };
}

function invalid(code = 'invalidSettings') {
  throw Object.assign(new Error(code), { code });
}

function record(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  if (keys && (Object.keys(value).length !== keys.length ||
    keys.some(key => !Object.hasOwn(value, key)))) invalid();
}

function integer(value, max) {
  if (!Number.isInteger(value) || value < 0 || value > max) invalid();
}

export function originOf(url) {
  try {
    const { protocol, hostname, origin } = new URL(url);
    if ((protocol === 'http:' || protocol === 'https:') && !hostname.includes('*')) {
      return origin;
    }
  } catch {
    // Missing URLs and internal browser pages don't support a rule.
  }
  return '';
}

function checkedOrigin(value) {
  // URL() alone would silently discard credentials, normalize paths, or
  // interpret a wildcard host as an all-sites permission.
  if (typeof value !== 'string' ||
      !/^https?:\/\/(?:\[[a-f\d:.]+\]|[^\s:/?#\\@*%\[\]]+)(?::\d{1,5})?\/?$/i.test(value)) {
    invalid('invalidOrigin');
  }
  return originOf(value) || invalid('invalidOrigin');
}

function checkedSelector(value) {
  if (typeof value !== 'string' || value.length > 512) invalid('invalidSelector');
  const selector = value.trim();
  // Imports run in the options page, where the browser's CSS parser is
  // available. The service worker can also load the same stored settings.
  if (selector && typeof document !== 'undefined') {
    try {
      document.querySelector(selector);
    } catch {
      invalid('invalidSelector');
    }
  }
  return selector;
}

export function validateSettings(value) {
  record(value, ['version', 'defaults', 'sites']);
  if (value.version !== 1) invalid();
  const { defaults } = value;
  record(defaults, Object.keys(defaultSettings().defaults));
  integer(defaults.intentMs, 10000);
  integer(defaults.delayMs, 60000);
  integer(defaults.safetyStop, 1000);
  for (const key of ['globalMode', 'autoNext', 'harden']) {
    if (typeof defaults[key] !== 'boolean') invalid();
  }

  record(value.sites);
  const sites = {};
  for (const [key, rule] of Object.entries(value.sites)) {
    const origin = checkedOrigin(key);
    if (Object.hasOwn(sites, origin)) invalid('invalidOrigin');
    record(rule, ['enabled', 'autoNext', 'delayMs', 'nextSelector', 'frameOrigins']);
    if (typeof rule.enabled !== 'boolean' || typeof rule.autoNext !== 'boolean' ||
        !Array.isArray(rule.frameOrigins)) invalid();
    integer(rule.delayMs, 60000);
    sites[origin] = {
      ...rule,
      nextSelector: checkedSelector(rule.nextSelector),
      frameOrigins: [...new Set(rule.frameOrigins.map(checkedOrigin))],
    };
  }
  return { version: 1, defaults: { ...defaults }, sites };
}

export function ruleFor({ defaults, sites }, origin) {
  const key = originOf(origin);
  const rule = sites[key];
  if (rule) return { ...rule, frameOrigins: [...rule.frameOrigins] };
  return {
    enabled: !!key && defaults.globalMode,
    autoNext: defaults.autoNext,
    delayMs: defaults.delayMs,
    nextSelector: '',
    frameOrigins: [],
  };
}

export function configFor(settings, origin) {
  return { ...settings.defaults, ...ruleFor(settings, origin) };
}

// In Chromium an omitted port matches *every* port, even for the default
// HTTP(S) port. Scope both registrations and grants to the precise origin.
export function patternFor(origin) {
  const { protocol, hostname, port } = new URL(checkedOrigin(origin));
  return `${protocol}//${hostname}:${port || (protocol === 'https:' ? 443 : 80)}/*`;
}

export { patternFor as permissionFor };

export function requiredOrigins({ defaults, sites }) {
  if (defaults.globalMode) return ['http://*/*', 'https://*/*'];
  const permissions = new Set();
  for (const [origin, rule] of Object.entries(sites)) {
    if (!rule.enabled) continue;
    permissions.add(patternFor(origin));
    for (const frame of rule.frameOrigins) permissions.add(patternFor(frame));
  }
  return [...permissions];
}
