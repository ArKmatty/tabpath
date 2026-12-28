// PROTOTYPE. Inject once to start recording, inject again to stop.
// shortcut: accessible name/role are computed by hand, switch to dom-accessibility-api if this grows.
(() => {
  if (window.__tabpath) return window.__tabpath.stop();

  const KEYS = ['Tab', 'Enter', ' ', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const q = (s) => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ') + "'";
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const visible = (el) => !el.closest('[aria-hidden="true"],[inert]') && el.checkVisibility({ visibilityProperty: true });

  function role(el) {
    const explicit = el.getAttribute('role');
    if (explicit) return explicit.split(' ')[0];
    const t = el.tagName, type = el.type;
    if (t === 'A' || t === 'AREA') return el.hasAttribute('href') ? 'link' : null;
    if (t === 'BUTTON' || t === 'SUMMARY') return t === 'BUTTON' ? 'button' : null;
    if (t === 'SELECT') return el.multiple || el.size > 1 ? 'listbox' : 'combobox';
    if (t === 'TEXTAREA') return 'textbox';
    if (t === 'INPUT') {
      if (['button', 'submit', 'reset', 'image'].includes(type)) return 'button';
      if (type === 'checkbox' || type === 'radio') return type;
      if (type === 'range') return 'slider';
      if (type === 'number') return 'spinbutton';
      if (el.list) return 'combobox';
      if (type === 'search') return 'searchbox';
      return ['text', 'email', 'tel', 'url'].includes(type) ? 'textbox' : null;
    }
    return null;
  }

  function content(node) {
    if (node.nodeType === 3) return node.textContent;
    if (node.nodeType !== 1 || !visible(node)) return '';
    const own = node.getAttribute('aria-label') || (node.tagName === 'IMG' ? node.alt : null);
    if (own !== null) return ' ' + own + ' ';
    const inner = [...node.childNodes].map(content).join('');
    return getComputedStyle(node).display === 'inline' ? inner : ' ' + inner + ' ';
  }

  function name(el) {
    const by = el.getAttribute('aria-labelledby');
    if (by) return norm(by.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' '));
    if (el.getAttribute('aria-label')) return norm(el.getAttribute('aria-label'));
    if (el.labels?.length) return norm([...el.labels].map(content).join(' '));
    if (el.tagName === 'INPUT') {
      if (['button', 'submit', 'reset'].includes(el.type)) return norm(el.value);
      if (el.type === 'image') return norm(el.alt);
      return norm(el.title || el.placeholder);
    }
    if (el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return norm(el.title || el.placeholder);
    return norm([...el.childNodes].map(content).join('') || el.title);
  }

  function cssPath(el) {
    const unique = (s) => document.querySelectorAll(s).length === 1;
    const parts = [];
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      if (n.id && unique('#' + CSS.escape(n.id))) { parts.unshift('#' + CSS.escape(n.id)); break; }
      const same = [...n.parentElement.children].filter((c) => c.tagName === n.tagName);
      parts.unshift(n.tagName.toLowerCase() + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : ''));
    }
    return parts.join(' > ');
  }

  function locator(el) {
    const testId = el.getAttribute('data-testid');
    if (testId && document.querySelectorAll(`[data-testid="${CSS.escape(testId)}"]`).length === 1)
      return { code: `page.getByTestId(${q(testId)})` };
    const r = role(el), n = r && name(el);
    if (r && n) {
      const same = [...document.querySelectorAll('*')].filter((o) => role(o) === r && visible(o) && name(o) === n);
      const base = `page.getByRole(${q(r)}, { name: ${q(n)}, exact: true })`;
      if (same.length === 1) return { code: base };
      if (same.includes(el)) return { code: `${base}.nth(${same.indexOf(el)})`, warn: `"${n}" appears ${same.length} times` };
    }
    return { code: `page.locator(${q(cssPath(el))})`, warn: 'no reliable accessible name, falling back to a CSS selector' };
  }

  const lines = [], ready = new Set();
  let initial = null;
  let pending = null, count = 0, last = null, lastEl = null;

  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
  layer.innerHTML = '<svg style="position:absolute;overflow:visible" width="1" height="1"></svg>';
  document.documentElement.append(layer);

  function draw(el) {
    if (el === lastEl) return; // same element (e.g. Enter on a button): do not stack circles
    lastEl = el;
    const b = el.getBoundingClientRect(), p = { x: b.left + scrollX, y: b.top + scrollY };
    if (last) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      Object.entries({ x1: last.x, y1: last.y, x2: p.x, y2: p.y, stroke: '#d6006c', 'stroke-width': 2 }).forEach(([k, v]) => line.setAttribute(k, v));
      layer.firstChild.append(line);
    }
    const dot = document.createElement('div');
    dot.textContent = ++count;
    dot.style.cssText = `position:absolute;left:${p.x - 10}px;top:${p.y - 10}px;min-width:20px;height:20px;border-radius:10px;background:#d6006c;color:#fff;font:bold 12px/20px sans-serif;text-align:center`;
    layer.append(dot);
    last = p;
  }

  // Reads the focus produced by the previous key: runs on the next key and on stop, so no timers.
  function flush() {
    if (!pending) return;
    const el = document.activeElement;
    lines.push(`  await page.keyboard.press(${q(pending)});`);
    if (!el || el === document.body || el === document.documentElement) {
      lines.push('  // WARNING: focus is lost after this key (lands on body)');
    } else {
      const l = locator(el);
      if (l.warn) lines.push(`  // WARNING: ${l.warn}`);
      lines.push(`  await expect(${l.code}).toBeFocused();`);
      if (initial.has(el)) ready.add(`  await expect(${l.code}).toBeEnabled();`);
      draw(el);
    }
    pending = null;
  }

  function onKey(e) {
    if (!e.isTrusted || e.repeat || !KEYS.includes(e.key) || e.ctrlKey || e.altKey || e.metaKey) return;
    // At the first key the page looks ready to the user: snapshot visible elements and starting focus.
    if (!initial) {
      initial = new Set([...document.querySelectorAll('*')].filter(visible));
      const a = document.activeElement;
      if (a && a !== document.body && a !== document.documentElement) ready.add(`  await expect(${locator(a).code}).toBeFocused();`);
    }
    flush();
    pending = (e.shiftKey ? 'Shift+' : '') + (e.key === ' ' ? 'Space' : e.key);
  }
  addEventListener('keydown', onKey, true);

  function stop() {
    flush();
    removeEventListener('keydown', onKey, true);
    layer.remove();
    delete window.__tabpath;
    document.getElementById('tabpath-result')?.remove();
    const code = [
      "import { test, expect } from '@playwright/test';",
      '',
      "test('keyboard path', async ({ page }) => {",
      `  await page.goto(${q(location.href)});`,
      // Late-loading elements change the tab order: wait for the ones on the path before the first key.
      ...ready,
      ...lines,
      '});',
      '',
    ].join('\n');
    const box = document.createElement('div');
    box.id = 'tabpath-result';
    box.style.cssText = 'position:fixed;right:16px;bottom:16px;width:520px;max-width:90vw;z-index:2147483647;background:#111;color:#fff;padding:12px;border-radius:8px;font:13px sans-serif';
    box.innerHTML = '<textarea readonly aria-label="Playwright test" style="width:100%;height:260px;font:12px monospace;box-sizing:border-box"></textarea><button type="button">Copy</button> <button type="button">Close</button>';
    const [area, copy, close] = box.children;
    area.value = code;
    copy.onclick = () => navigator.clipboard.writeText(code).then(() => (copy.textContent = 'Copied'), () => area.select());
    close.onclick = () => box.remove();
    document.body.append(box);
    return code;
  }

  window.__tabpath = { stop };
})();
