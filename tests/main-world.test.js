import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

// Each document gets independent prototypes, just as a new browsing context does.
function realm(ancestorOrigins = []) {
  class Target extends EventTarget {}
  class Document extends Target {
    get hidden() { return true; }
    get visibilityState() { return 'hidden'; }
    hasFocus() { return false; }
  }
  const document = new Document();
  const window = new Target();
  window.origin = 'https://player.test';
  window.top = ancestorOrigins.length ? {} : window;
  const context = createContext({
    window, document, Document, EventTarget: Target, AbortController, location: { ancestorOrigins }
  });
  function run(...scripts) {
    for (const script of scripts) {
      const file = new URL('../extension/' + script + '.js', import.meta.url);
      runInContext(readFileSync(file, 'utf8'), context, { filename: file.pathname });
    }
  }
  return { window, document, Document, Target, run };
}

test('visibility and focus overrides are idempotent and can be removed', () => {
  const { document, Document, Target, run } = realm();
  const native = Target.prototype.addEventListener;
  run('inject-main');
  const patched = Target.prototype.addEventListener;
  assert.notEqual(patched, native);
  run('inject-main');
  assert.equal(Target.prototype.addEventListener, patched);
  for (const target of [document, Document.prototype]) {
    assert.equal(target.hidden, false);
    assert.equal(target.webkitHidden, false);
    assert.equal(target.visibilityState, 'visible');
    assert.equal(target.webkitVisibilityState, 'visible');
    assert.equal(target.hasFocus(), true);
  }
  run('restore', 'restore');
  assert.equal(Target.prototype.addEventListener, native);
  assert.equal(document.hidden, true);
  assert.equal(document.visibilityState, 'hidden');
  assert.equal(document.hasFocus(), false);
  assert.equal('webkitHidden' in document, false);
  assert.equal(Object.hasOwn(document, 'hidden'), false);
});

test('page listeners and handler assignments are ignored without disturbing element events', () => {
  const { window, document, Target, run } = realm();
  run('inject-main');
  const element = new Target();
  let calls = 0;
  const increment = () => calls++;
  for (const type of ['visibilitychange', 'webkitvisibilitychange', 'freeze', 'blur']) {
    for (const page of [window, document]) {
      page.addEventListener(type, increment);
      page['on' + type] = increment;
      assert.equal(page['on' + type], null);
      page.dispatchEvent(new Event(type));
    }
    element.addEventListener(type, increment, { once: true });
    element.dispatchEvent(new Event(type));
    element.dispatchEvent(new Event(type));
  }
  assert.equal(calls, 4);
  window.onpagehide = increment;
  assert.equal(window.onpagehide, null);
  run('restore');
  // The rejected handlers must not become live once the capture guard is removed.
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('blur'));
  assert.equal(calls, 4);
  document.addEventListener('visibilitychange', increment);
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(calls, 5);
});

test('page-level blur and pointer exits are filtered, internal mouse transitions survive', () => {
  const { window, document, Target, run } = realm();
  run('inject-main');
  let calls = 0;
  for (const page of [window, document]) {
    for (const type of ['blur', 'mouseleave', 'mouseout']) {
      page.addEventListener(type, () => calls++, true);
      page.dispatchEvent(new Event(type));
      if (type !== 'blur') {
        page.dispatchEvent(Object.assign(new Event(type), { relatedTarget: new Target() }));
      }
    }
  }
  assert.equal(calls, 4);
  run('restore');
  window.dispatchEvent(new Event('blur'));
  assert.equal(calls, 5);
});

test('default registration excludes third-party frames and consumes overrides only once', () => {
  const same = realm(['https://player.test']);
  same.run('inject-main');
  assert.equal(same.document.hidden, false);
  const frame = realm(['https://player.test', 'https://other.test']);
  frame.run('inject-main');
  assert.equal(frame.document.hidden, true);
  frame.run('allow-frame', 'harden', 'inject-main');
  assert.equal(frame.document.hidden, false);
  assert.match(frame.document.hasFocus.toString(), /\[native code\]/);
  frame.run('restore', 'inject-main');
  assert.equal(frame.document.hidden, true);
  frame.run('allow-frame', 'inject-main');
  assert.doesNotMatch(frame.document.hasFocus.toString(), /\[native code\]/);
});

test('restoring leaves subsequent page changes in place', () => {
  const { document, Document, run } = realm();
  run('inject-main');
  Document.prototype.hasFocus = () => 'page';
  Object.defineProperty(document, 'hidden', { value: 'page' });
  run('restore');
  assert.equal(document.hasFocus(), 'page');
  assert.equal(document.hidden, 'page');
});
