import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { statusDocument } from '../src/StatusDocument.mjs';
import { statusView } from '../site/StatusView.js';

const template = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
const registry = JSON.parse(await readFile(new URL('../src/Components.json', import.meta.url), 'utf8'));
const now = Date.parse('2026-12-24T02:05:00Z');
const iso = ms => new Date(ms).toISOString();
const components = registry.map(({ id, name, description }, index) => {
  const checked = now - 5_000 + index * 1_000;
  return { id, name, description, state: 'operational', checkedAt: iso(checked), validUntil: iso(checked + 900_000) };
});
const healthy = { publishedAt: iso(now), components, incidents: [] };

test('the published HTML, link preview and JSON describe the same readings without JavaScript', () => {
  const { html, json } = statusDocument(template, healthy);
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
  assert.match(main, /data-state="operational">All systems operational<\/p>/);
  assert.doesNotMatch(main, /unavailable/i);
  const rows = [...main.matchAll(/<li class="component">([\s\S]*?)<\/li>/g)];
  assert.equal(rows.length, components.length);
  for (const [index, { name, checkedAt, validUntil }] of components.entries()) {
    const row = rows[index][1];
    assert.ok(row.includes('<h3>' + name + '</h3>'));
    assert.ok(row.includes('data-state="operational">Operational</span>'));
    assert.ok(row.includes('Checked <time datetime="' + checkedAt + '"'));
    assert.ok(row.includes('Valid until <time datetime="' + validUntil + '"'));
  }
  const preview = html.match(/property="og:description" content="([^"]+)"/)[1];
  assert.match(preview, /All systems operational.*02:05:00 UTC.*02:19:55 UTC/);
  assert.ok(html.includes('name="description" content="' + preview + '"'));
  assert.deepEqual(JSON.parse(html.match(/type="application\/json">([\s\S]*?)<\/script>/)[1]), JSON.parse(json));
  assert.deepEqual(JSON.parse(json), healthy);
});

test('an outage and an operator update remain visible and incident copy survives HTML serialization', () => {
  const message = 'Checking A & B. The report contains the literal </script> and $&.';
  const incident = { state: 'Investigating', message, components: [components[0].id, components[1].id], updatedAt: iso(now) };
  const snapshot = { ...healthy, components: [{ ...components[0], state: 'outage' }, components[1]], incidents: [incident] };
  const { html } = statusDocument(template, snapshot);
  assert.match(html, /role="status" data-state="outage">Service disruption/);
  assert.match(html, /class="reading" data-state="outage">Service disruption/);
  assert.match(html, /class="reading" data-state="incident">Investigating/);
  assert.match(html, /<section id="incidents" aria-labelledby/);
  assert.ok(html.includes('Checking A &amp; B. The report contains the literal &lt;/script&gt; and $&amp;.'));
  assert.deepEqual(JSON.parse(html.match(/type="application\/json">([\s\S]*?)<\/script>/)[1]).incidents, [incident]);
});

test('missing and expired readings are unavailable at publication', () => {
  const snapshot = { ...healthy, components: [
    { ...components[0], validUntil: iso(now) },
    { ...components[1], state: 'unknown', checkedAt: null, validUntil: null },
    components[2],
  ] };
  const { html } = statusDocument(template, snapshot);
  assert.match(html, /data-state="unknown">Some current readings are unavailable/);
  assert.equal(html.match(/class="reading" data-state="unknown"/g).length, 2);
  assert.equal(statusView({ ...healthy, components: [] }, now).state, 'unknown');
});

test('the browser keeps the published snapshot on a failed fetch and expires readings individually', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now });
  const elements = Object.fromEntries(['published-status', 'summary', 'published', 'components', 'notices', 'incidents']
    .map(id => [id, { dataset: {}, textContent: '' }]));
  elements['published-status'].textContent = JSON.stringify(healthy);
  globalThis.document = { getElementById: id => elements[id], addEventListener() {} };
  t.after(() => { delete globalThis.document; });
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('Offline'); });
  await import('../site/StatusPage.js');
  assert.equal(elements.summary.dataset.state, 'operational');
  const firstExpiry = Date.parse(components[0].validUntil);
  t.mock.timers.tick(firstExpiry - now - 1);
  assert.doesNotMatch(elements.components.innerHTML, /Status unavailable/);
  t.mock.timers.tick(1);
  assert.equal(elements.summary.dataset.state, 'unknown');
  assert.equal(elements.components.innerHTML.match(/Status unavailable/g).length, 1);
  t.mock.timers.tick(4_000);
  assert.equal(elements.components.innerHTML.match(/Status unavailable/g).length, components.length);
});
