// Injected on demand in the top frame, in the same isolated world as content.js.
(() => {
  const api = globalThis.backgroundPlay;
  if (window !== top || !api?.enabled || !document.documentElement) return false;
  api.stopPicker?.();

  const t = key => chrome.i18n.getMessage(key);
  const host = document.createElement('div');
  api.pickerHost = host;
  const root = host.attachShadow({ mode: 'open' });
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  let target, selector, saving = false, failed = false;

  function add(tag, parent, text = '') {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  }

  add('style', root, `
    :host { all: initial !important; position: fixed !important; inset: 0 !important;
      z-index: 2147483647 !important; pointer-events: none !important; color-scheme: light !important; }
    div { position: fixed; border-radius: 6px; outline: 3px solid #008574; background: #10b9a424; }
    section { position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
      width: min(440px, calc(100vw - 64px)); padding: 16px;
      color: #152938; background: white; border: 1px solid #d5e0e5; border-radius: 16px;
      box-shadow: 0 8px 40px #06304133;
      font-family: -apple-system-body, ui-sans-serif, -apple-system, BlinkMacSystemFont, system-ui,
        "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", Arial, sans-serif,
        "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji";
      font-size: 16px; line-height: 1.5; }
    strong { font-size: 18px; }
    p { margin: 4px 0 12px; color: #43576b; }
    code { display: block; padding: 7px 10px; font-family: inherit; font-size: 14px; overflow-wrap: anywhere;
      background: #edf8f7; border-radius: 6px; color: #006754; margin: 8px 0; }
    [hidden] { display: none; }
    button { pointer-events: auto; cursor: pointer; border: 0; color: #16384c; font: inherit; font-size: 14px; font-weight: 600;
      border-radius: 8px; padding: 8px 12px; background: #edf3f6; }
    button + button { color: white; background: #007963; margin-left: 8px; }
    button:hover { filter: brightness(.94); }
    button:disabled { opacity: .5; cursor: default; }
  `);
  const box = add('div', root);
  box.hidden = true;
  const panel = add('section', root);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', t('pickNext'));
  add('strong', panel, t('pickNext'));
  const code = add('code', panel);
  code.hidden = true;
  const status = add('p', panel, t('pickerHint'));
  status.setAttribute('role', 'status');
  const cancel = add('button', panel, `${t('pickerCancel')} (Esc)`);
  const save = add('button', panel, t('pickerSave'));
  save.hidden = true;
  save.disabled = true;
  document.documentElement.append(host);

  function unique(query, element) {
    if (query.length > 512 || query.trim() !== query) return false;
    const results = api.matches(query);
    return results.length === 1 && results[0] === element;
  }

  function selectorFor(element) {
    let path = '';
    for (let node = element, depth = 0; node && depth < 6; node = node.parentElement, depth++) {
      const suffix = path ? ' > ' + path : '';
      if (node.id) {
        const query = '#' + CSS.escape(node.id) + suffix;
        if (unique(query, element)) return query;
      }
      for (const name of ['data-testid', 'data-test-id', 'data-test', 'data-cy', 'data-qa', 'aria-label']) {
        const value = node.getAttribute(name);
        if (!value) continue;
        const query = `[${name}="${CSS.escape(value)}"]` + suffix;
        if (unique(query, element)) return query;
      }
      const siblings = Array.from(node.parentNode.children).filter(s => s.localName === node.localName);
      path = CSS.escape(node.localName);
      if (siblings.length > 1) path += `:nth-of-type(${siblings.indexOf(node) + 1})`;
      path += suffix;
      if (unique(path, element)) break;
    }
    return path;
  }

  function highlight(element) {
    box.hidden = !element?.isConnected;
    if (box.hidden) return;
    const { x, y, width, height } = element.getBoundingClientRect();
    Object.assign(box.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' });
    // Keep the control visible when picking navigation near the top edge.
    const dockBelow = y < panel.offsetHeight + 20;
    panel.style.top = dockBelow ? 'auto' : '16px';
    panel.style.bottom = dockBelow ? '16px' : 'auto';
  }

  function verify() {
    if (!host.isConnected) return close();
    if (!target || saving) return;
    highlight(target);
    const results = api.matches(selector);
    const valid = selector.length <= 512 && results.length === 1 && results[0] === target;
    status.textContent = `${t('pickerCount')}: ${results.length}` +
      (!valid ? ' · ' + t('pickerFailed') : failed ? ' · ' + t('saveFailed') : '');
    save.disabled = !valid;
    return valid;
  }

  function capture(event) {
    const path = event.composedPath();
    if (!event.isTrusted || path.includes(host) || saving) return;
    const element = path.find(node => node instanceof HTMLElement &&
      node.matches('a, button, input, [role="button"], [role="link"]')) ||
      path.find(node => node instanceof HTMLElement);
    if (!element) return;
    if (event.type === 'pointermove') {
      if (!target) highlight(element);
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type !== 'click') return;
    target = element;
    failed = false;
    selector = selectorFor(target);
    panel.style.pointerEvents = 'auto';
    save.hidden = false;
    code.hidden = false;
    code.textContent = selector;
    verify();
  }

  save.addEventListener('click', async event => {
    if (!event.isTrusted || !verify()) return;
    saving = true;
    save.disabled = true;
    const saved = await api.send({ type: 'picked', selector });
    status.textContent = t(saved ? 'pickerSaved' : 'saveFailed');
    if (saved) setTimeout(close, 900);
    else {
      failed = true;
      saving = false;
    }
  });
  cancel.addEventListener('click', close);
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  }, options);

  for (const type of ['pointermove', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) {
    window.addEventListener(type, capture, options);
  }
  const clock = setInterval(verify, 300);

  function close() {
    clearInterval(clock);
    listeners.abort();
    host.remove();
    if (api.pickerHost === host) {
      delete api.pickerHost;
      delete api.stopPicker;
    }
  }

  api.stopPicker = close;
  return true;
})();
