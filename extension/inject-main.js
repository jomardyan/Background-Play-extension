// Runs at document_start. Keep extension APIs and site settings in the isolated world.
(() => {
  'use strict';

  function consume(name) {
    const key = Symbol.for(name);
    const enabled = window[key] === true;
    Reflect.deleteProperty(window, key);
    return enabled;
  }

  const allowFrame = consume('backgroundPlay.allowFrame');
  const harden = consume('backgroundPlay.harden');
  const restore = Symbol.for('backgroundPlay.restore');
  if (window[restore]) return;

  // An enabled site can itself be embedded in an unrelated, disabled site.
  // window.origin also accounts for about:blank frames with an inherited origin.
  if (window !== window.top && !allowFrame) {
    const ancestors = location.ancestorOrigins;
    if (window.origin === 'null' || ancestors?.[ancestors.length - 1] !== window.origin) return;
  }

  // Only proxy our replacements. Leave the global Function.prototype.toString intact.
  const wrap = fn => harden ? new Proxy(fn, {}) : fn;
  const listeners = new AbortController();
  const undo = [];

  function patch(target, key, descriptor) {
    const old = Object.getOwnPropertyDescriptor(target, key);
    if (!Reflect.defineProperty(target, key, {
      configurable: true, enumerable: old?.enumerable ?? false, ...descriptor
    })) return;

    undo.push(() => {
      // A page may have installed its own replacement since we ran.
      const current = Object.getOwnPropertyDescriptor(target, key);
      if (!current || current.value !== descriptor.value ||
          current.get !== descriptor.get || current.set !== descriptor.set) return;
      if (old) Reflect.defineProperty(target, key, old);
      else Reflect.deleteProperty(target, key);
    });
  }

  Object.defineProperty(window, restore, {
    configurable: true,
    value() {
      listeners.abort();
      for (const revert of undo) revert();
      Reflect.deleteProperty(window, restore);
    }
  });

  for (const target of [Document.prototype, document]) {
    for (const name of ['hidden', 'webkitHidden', 'visibilityState', 'webkitVisibilityState']) {
      const value = name.endsWith('State') ? 'visible' : false;
      patch(target, name, { get: wrap(() => value) });
    }
  }
  patch(Document.prototype, 'hasFocus', { writable: true, value: wrap(() => true) });

  const pageOnly = new Set(['visibilitychange', 'webkitvisibilitychange', 'freeze']);
  const boundary = new Set(['mouseleave', 'mouseout']);
  const pageTarget = target => target === document || target === window;

  function block(event) {
    const target = event.target;
    if (boundary.has(event.type)) {
      if (event.relatedTarget) return; // Normal movement between elements.
      if (target === document.documentElement || target === document.body) {
        event.stopImmediatePropagation();
        return;
      }
    }
    if (pageTarget(target)) event.stopImmediatePropagation();
  }

  for (const target of [window, document]) {
    for (const type of [...pageOnly, 'blur', ...boundary]) {
      target.addEventListener(type, block, { capture: true, signal: listeners.signal });
    }
    for (const type of [...pageOnly, 'blur', 'pagehide']) {
      patch(target, 'on' + type, { get: wrap(() => null), set: wrap(() => {}) });
    }
  }
  // An exit over a child starts at the child. Let its own hover handlers run
  // before stopping the exit as it bubbles up to the page.
  document.addEventListener('mouseout', event => {
    if (!event.relatedTarget) event.stopImmediatePropagation();
  }, { signal: listeners.signal });

  const original = EventTarget.prototype.addEventListener;
  function addEventListener(type, listener, ...options) {
    if (pageTarget(this) || this == null) {
      if (pageOnly.has(type)) return;
      // Capturing blur on the document is common for form field validation.
      if (type === 'blur' && options[0] !== true && !options[0]?.capture) return;
    }
    return Reflect.apply(original, this, arguments);
  }
  patch(EventTarget.prototype, 'addEventListener', {
    writable: true, value: wrap(addEventListener)
  });
})();
