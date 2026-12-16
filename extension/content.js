// Runs in the extension's isolated world. The picker shares only this world's globals.
(() => {
  if (globalThis.backgroundPlay) {
    globalThis.backgroundPlay.refresh();
    return;
  }

  let config = null;
  let revision = 0;
  let lastIntent = 0;
  let listeners, sweepTimer, advanceTimer;
  const roots = new Set();
  const hooked = new Map();

  async function send(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch {
      // The frame may be navigating, or the extension may have been reloaded.
      if (!chrome.runtime?.id) stop();
    }
  }

  function report(resumed = false) {
    const warning = Array.from(hooked.values()).some(state => state.blocked);
    send({ type: 'status', count: hooked.size, warning, resumed });
  }

  function recordIntent(event) {
    if (!event.isTrusted) return;
    // Includes keyboard media keys. Only the fact of input leaves this frame.
    lastIntent = Date.now();
    send({ type: 'intent' });
  }

  function canResume(media) {
    return config && media.isConnected && media.paused && !media.ended && !media.error &&
      media.networkState !== HTMLMediaElement.NETWORK_EMPTY &&
      Date.now() - lastIntent >= config.intentMs;
  }

  function onPause(event) {
    const media = event.currentTarget;
    const state = hooked.get(media);
    if (!event.isTrusted) return;
    clearTimeout(state.timer);
    if (state.blocked || !canResume(media)) return;

    const now = Date.now();
    state.pauses = state.pauses.filter(time => now - time < 10_000);
    if (state.pauses.push(now) > 5) {
      state.blocked = true;
      report();
      return;
    }

    state.timer = setTimeout(async () => {
      // Intent can arrive from a different frame while a resume is pending.
      if (!canResume(media)) return;
      try {
        await media.play();
        if (hooked.get(media) === state) report(true);
      } catch {
        // Respect autoplay policy and interrupted loads. Never retry in a loop.
      }
    }, 150);
  }

  function onEnded(event) {
    if (event.isTrusted && event.currentTarget.ended && config.autoNext) send({ type: 'ended' });
  }

  function hook(element) {
    if (element instanceof HTMLMediaElement && !hooked.has(element)) {
      hooked.set(element, { pauses: [], blocked: false });
      element.addEventListener('pause', onPause, true);
      element.addEventListener('ended', onEnded, true);
    }
    if (element.shadowRoot && element !== globalThis.backgroundPlay.pickerHost) observe(element.shadowRoot);
  }

  function unhook(media) {
    clearTimeout(hooked.get(media).timer);
    media.removeEventListener('pause', onPause, true);
    media.removeEventListener('ended', onEnded, true);
    hooked.delete(media);
  }

  function scan(node) {
    if (node instanceof Element) hook(node);
    for (const child of node.querySelectorAll('*')) hook(child);
  }

  function observe(root) {
    if (roots.has(root)) return;
    roots.add(root);
    observer.observe(root, { subtree: true, childList: true });
    scan(root);
  }

  function prune() {
    let warningRemoved = false;
    for (const media of hooked.keys()) {
      if (!media.isConnected || media.ownerDocument !== document) {
        warningRemoved ||= hooked.get(media).blocked;
        unhook(media);
      }
    }
    for (const root of roots) {
      if (!root.isConnected || (root.host && root.host.ownerDocument !== document)) roots.delete(root);
    }
    return warningRemoved;
  }

  const observer = new MutationObserver(records => {
    const before = hooked.size;
    let removed = false;
    for (const record of records) {
      removed ||= record.removedNodes.length > 0;
      for (const node of record.addedNodes) {
        if (node instanceof Element && node.isConnected) scan(node);
      }
    }
    const warningRemoved = removed && prune();
    if (before !== hooked.size || warningRemoved) report();
  });

  // attachShadow() on an existing host produces no childList mutation.
  function sweep(forceReport = false) {
    if (!chrome.runtime?.id) return stop();
    const before = hooked.size;
    observer.disconnect();
    roots.clear();
    observe(document);
    const warningRemoved = prune();
    if (forceReport || warningRemoved || hooked.size !== before) report();
  }

  function matches(selector) {
    try {
      return Array.from(roots).flatMap(root => Array.from(root.querySelectorAll(selector)));
    } catch {
      return [];
    }
  }

  function usable(element) {
    if (!(element instanceof HTMLElement) || !element.isConnected ||
        element.closest(':disabled, [disabled], [aria-disabled="true"], [hidden], [inert], [aria-hidden="true"]')) return false;
    const anchor = element.closest('a[href]');
    if (anchor && (!/^https?:$/.test(anchor.protocol) || anchor.hasAttribute('download'))) return false;
    const control = element.closest('button, input');
    if (control?.form && ['submit', 'reset', 'image'].includes(control.type)) return false;
    return element.getClientRects().length > 0 && getComputedStyle(element).pointerEvents !== 'none' &&
      element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  }

  // Avoid substring matches such as "Buy next course" or "Continue to payment".
  const nextLabels = [
    /^(?:continue|dalej|kontynuuj)$/iu,
    /^(?:go to |continue to )?(?:the )?next(?: (?:lesson|section|video|chapter|module|lecture|page|unit|part|step|item))?$/iu,
    /^(?:przejdź do )?(?:następn|kolejn)(?:a|y|e|ej|ego)(?: (?:lekcj[ai]|sekcj[ai]|film|wideo|rozdział|moduł|część|części|stron[ay]|krok))?$/iu,
  ];

  function isNext(element) {
    if (element.relList?.contains('next')) return true;
    const labels = [element.ariaLabel, element.title, element.value, element.textContent]
      .filter(label => typeof label === 'string')
      .map(label => label.replace(/[›»→➜⟶❯▶>]+/gu, '').replace(/\s+/gu, ' ').trim())
      .filter(Boolean);
    if (labels.length) return labels.some(label => nextLabels.some(pattern => pattern.test(label)));
    // Icon-only buttons sometimes have just an ID or a class such as next-lesson.
    return [element.id, ...element.classList].some(name => /^next(?:[-_]?(?:lesson|section|video|button))?$/i.test(name));
  }

  function advance(selector) {
    if (!config?.autoNext) return false;
    const targets = selector ? matches(selector) :
      matches('button, a[href], input[type="button"], [role="button"], [role="link"]').filter(isNext);
    const candidates = targets.filter(usable);
    if (candidates.length !== 1) return false;
    candidates[0].click();
    return true;
  }

  function stop() {
    config = null;
    listeners?.abort();
    listeners = null;
    observer.disconnect();
    roots.clear();
    for (const media of hooked.keys()) unhook(media);
    clearInterval(sweepTimer);
    clearTimeout(advanceTimer);
    lastIntent = 0;
    globalThis.backgroundPlay.stopPicker?.();
  }

  function configure(next) {
    revision++;
    if (!next?.enabled) return stop();
    config = next;
    lastIntent = Math.max(lastIntent, config.lastIntent || 0);
    if (!config.autoNext) clearTimeout(advanceTimer);
    if (!listeners) {
      listeners = new AbortController();
      for (const type of ['pointerdown', 'keydown', 'touchstart']) {
        window.addEventListener(type, recordIntent, { capture: true, passive: true, signal: listeners.signal });
      }
      sweepTimer = setInterval(sweep, 2000);
    }
    sweep(true);
  }

  async function refresh() {
    const pending = ++revision;
    const next = await send({ type: 'init' });
    if (pending === revision) configure(next);
  }

  globalThis.backgroundPlay = { refresh, matches, send, get enabled() { return !!config; } };

  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    switch (message.type) {
      case 'configure':
        configure(message.config);
        respond(true);
        break;
      case 'intent':
        if (config) lastIntent = Math.max(lastIntent, message.time);
        respond(true);
        break;
      case 'wait':
        if (window !== top || !config?.autoNext) return respond(false);
        clearTimeout(advanceTimer);
        advanceTimer = setTimeout(() => {
          if (config?.autoNext) send({ type: 'advanceDue', token: message.token });
        }, message.delayMs);
        respond(true);
        break;
      case 'advance':
        respond(advance(message.selector));
        break;
    }
  });

  window.addEventListener('pagehide', event => {
    if (!event.isTrusted) return;
    if (config) send({ type: 'leaving' });
    configure(null);
  });
  window.addEventListener('pageshow', event => {
    if (event.isTrusted && event.persisted) refresh();
  });
  refresh();
})();
