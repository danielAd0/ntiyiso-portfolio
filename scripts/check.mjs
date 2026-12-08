import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { server } from '../server.mjs';

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../dist/styles.css', import.meta.url), 'utf8');
const utilities = await readFile(new URL('../dist/tailwind.css', import.meta.url), 'utf8');
const tailwindInput = await readFile(new URL('../src/tailwind.css', import.meta.url), 'utf8');
assert.ok(html.includes('href="/tailwind.css"'), 'Generated utilities must be linked');
assert.ok(!tailwindInput.includes('@import "tailwindcss";') && !tailwindInput.includes('preflight.css'), 'Preflight must remain disabled');
for (const file of ['index.html', 'app.js', 'enhancements.js']) assert.ok(tailwindInput.includes(`@source "../dist/${file}"`));
assert.ok(/background-color:\s*var\(--page-bg\)/.test(utilities) && /color:\s*var\(--ink\)/.test(utilities), 'Theme utilities must reference the live palette');
assert.ok(/prefers-reduced-motion:\s*no-preference/.test(utilities), 'Motion utilities must respect reduced motion');
const app = await readFile(new URL('../dist/app.js', import.meta.url), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'HTML IDs must be unique');
for (const section of ['home', 'about', 'experience', 'projects', 'contact']) assert.ok(ids.includes(section));
for (const match of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(match[1]), `Missing anchor: ${match[1]}`);
for (const match of html.matchAll(/(?:for|aria-controls|aria-labelledby)="([^"]+)"/g)) {
  for (const id of match[1].split(' ')) assert.ok(ids.includes(id), `Missing label target: ${id}`);
}
assert.ok(!/hobby-football|football-turn/.test(html + css));
assert.equal([...html.matchAll(/mafori_screenshot[123][.]webp/g)].length, 3);
assert.equal([...html.matchAll(/<details class="project-card\b/g)].length, 4);
assert.ok(html.includes('Mafori Group') && html.includes('IT / Software Developer'));
assert.ok(html.includes('datetime="2026-09"') && html.includes('Diploma in Computer Science'));
assert.ok(!/Budget Tracker|Inventory System|Task Manager|Dan Adoration/.test(html));
assert.ok(css.includes('max-width:900px') && css.includes('max-width:560px'));
assert.ok(css.includes('prefers-reduced-motion:reduce') && css.includes('animation:none !important'));

function mockBrowser({ reduced = false, observers = true } = {}) {
  const elements = new Map();
  const observerList = [];
  const media = new Map();
  let copied = '';
  let downloaded = null;
  let revoked = false;
  let selected = false;
  let rejectCopy = false;
  function element() {
    const attrs = new Map();
    const classes = new Set();
    const handlers = new Map();
    return {
      textContent: '', hidden: false, disabled: false, focused: false,
      classList: { add: value => classes.add(value), remove: value => classes.delete(value),
        contains: value => classes.has(value), toggle(value, enabled) { if (enabled) classes.add(value); else classes.delete(value); } },
      setAttribute: (key, value) => attrs.set(key, value),
      getAttribute: key => attrs.get(key),
      removeAttribute: key => attrs.delete(key),
      addEventListener(type, handler) { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(handler); },
      async fire(type, event = {}) { for (const handler of handlers.get(type) || []) await handler(event); },
      focus() { this.focused = true; },
      reportValidity() { return this.valid !== false; },
      append() {}, remove() {},
      click() { downloaded = this; },
      querySelector() { return this.child; }
    };
  }
  for (const id of ids) elements.set('#' + id, element());
  const menu = element();
  menu.child = element();
  menu.setAttribute('aria-expanded', 'false');
  elements.set('.menu-toggle', menu);
  const links = ['home', 'about', 'experience', 'projects', 'contact'].map(id => {
    const link = element(); link.setAttribute('href', '#' + id); return link;
  });
  const sections = links.map((link, index) => ({ id: link.getAttribute('href').slice(1), top: index * 1000, getBoundingClientRect() { return { top: this.top }; } }));
  const reveal = [element(), element()];
  const document = Object.assign(element(), {
    documentElement: element(), body: element(),
    querySelector(selector) { assert.ok(elements.has(selector), `JS selector must exist: ${selector}`); return elements.get(selector); },
    querySelectorAll(selector) { return ({ '#main-nav a': links, 'main > section': sections, '[data-reveal]': reveal })[selector] || []; },
    createElement: element,
    createRange: () => ({ selectNodeContents() { selected = true; } })
  });
  const window = {
    addEventListener() {},
    requestAnimationFrame(callback) { callback(); },
    getComputedStyle() { return { scrollPaddingTop:'120px' }; },
    scrollY:0,
    matchMedia(query) {
      if (!media.has(query)) media.set(query, Object.assign(element(), { matches: query.includes('reduced-motion') && reduced }));
      return media.get(query);
    },
    setTimeout(callback) { callback(); },
    getSelection: () => ({ removeAllRanges() {}, addRange() {} })
  };
  class Observer {
    constructor(callback) { this.callback = callback; this.targets = new Set(); observerList.push(this); }
    observe(target) { this.targets.add(target); }
    unobserve(target) { this.targets.delete(target); }
    disconnect() { this.targets.clear(); }
  }
  if (observers) window.IntersectionObserver = Observer;
  const context = {
    document, window, Blob, IntersectionObserver: Observer,
    navigator: { clipboard: { async writeText(text) { if (rejectCopy) throw Error('Clipboard unavailable'); copied = text; } } },
    URL: { createObjectURL: () => 'blob:local-draft', revokeObjectURL() { revoked = true; } },
    FormData: class { constructor(form) { return new Map(Object.entries(form.data)); } }
  };
  runInNewContext(app, context, { filename: 'dist/app.js' });
  return { elements, document, media, links, sections, reveal, observerList,
    get copied() { return copied; }, get downloaded() { return downloaded; },
    get revoked() { return revoked; }, get selected() { return selected; },
    failClipboard() { rejectCopy = true; } };
}

const browser = mockBrowser();
const get = selector => browser.elements.get(selector);
assert.equal(get('#contact-submit').disabled, false);
await get('.menu-toggle').fire('click');
assert.equal(get('.menu-toggle').getAttribute('aria-expanded'), 'true');
assert.ok(get('#main-nav').classList.contains('is-open'));
await browser.document.fire('keydown', { key: 'Escape' });
assert.equal(get('.menu-toggle').getAttribute('aria-expanded'), 'false');
assert.ok(get('.menu-toggle').focused);
await get('.menu-toggle').fire('click');
await get('#main-nav').fire('click', { target: { closest: () => browser.links[2] } });
assert.equal(get('.menu-toggle').getAttribute('aria-expanded'), 'false');

const form = get('#contact-form');
assert.ok(html.includes('action="https://formsubmit.co/adorenti12@gmail.com"'));
assert.ok(!html.includes('id="message-result"'));
form.elements = { namedItem: name => form.fields[name] };
form.fields = { name: { value: ' Alex ' }, email: { value: ' alex@example.com ' }, message: { value: ' Hello ' } };
form.valid = false;
let prevented = false;
await form.fire('submit', { preventDefault() { prevented = true; } });
assert.ok(prevented);
form.valid = true;
prevented = false;
await form.fire('submit', { preventDefault() { prevented = true; } });
assert.equal(prevented, false, 'Valid forms must submit to the email provider');
assert.equal(form.fields.message.value, 'Hello');
assert.ok(get('#contact-status').textContent.includes('verification'));

assert.equal(browser.observerList.length, 1);
browser.observerList[0].callback([{ isIntersecting: true, target: browser.reveal[0] }]);
assert.ok(browser.reveal[0].classList.contains('is-revealed'));
await browser.media.get('(prefers-reduced-motion: reduce)').fire('change', { matches: true });
assert.equal(browser.observerList[0].targets.size, 0);
assert.equal(mockBrowser({ reduced: true }).observerList.length, 0);
assert.equal(mockBrowser({ observers: false }).observerList.length, 0);

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const [path, type] of [['/', 'text/html'], ['/styles.css', 'text/css'], ['/tailwind.css', 'text/css'], ['/app.js', 'text/javascript']]) {
    const result = await fetch(base + path);
    assert.equal(result.status, 200, `${path} must load`);
    assert.ok(result.headers.get('content-type').includes(type));
    assert.ok((await result.text()).length > 100);
  }
  assert.equal((await fetch(base + '/missing-file')).status, 404);
  assert.equal((await fetch(base + '/.openai/hosting.json')).status, 404);
  assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405);
  const head = await fetch(base + '/', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  console.log('PASS: structure, experience, placeholders, navigation, contact submission, motion preferences and Node HTTP routes. Interaction checks use a DOM simulation; run scripts/browser-audit.mjs for browser verification.');
} finally {
  await new Promise(resolve => server.close(resolve));
}
