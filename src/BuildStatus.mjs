import { cp, readFile, writeFile } from 'node:fs/promises';
import { componentStates } from './MonitorState.mjs';

const readJson = async filename => JSON.parse(await readFile(new URL(filename, import.meta.url), 'utf8'));
const components = await readJson('./Components.json');
const incidents = await readJson('./Incidents.json');
const ids = new Set(components.map(component => component.id));
for (const incident of incidents) {
  if (!Array.isArray(incident.components) || !incident.components.length || !incident.components.every(id => ids.has(id)) ||
      !['Investigating', 'Identified', 'Monitoring', 'Maintenance'].includes(incident.state) ||
      typeof incident.message !== 'string' || !incident.message.trim() ||
      !Number.isFinite(Date.parse(incident.updatedAt))) throw new Error('Invalid public incident record');
}

let monitors = [];
try {
  const token = process.env.HETRIXTOOLS_MONITOR_TOKEN;
  if (!token) throw new Error('Monitor secret is missing');
  const response = await fetch('https://api.hetrixtools.com/v3/uptime-monitors?per_page=200', {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    redirect: 'error', signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error('Monitor request failed (HTTP ' + response.status + ')');
  const body = await response.json();
  if (!Array.isArray(body.monitors)) throw new Error('Monitor response is missing the list');
  monitors = body.monitors;
} catch {
  // Publish an explicit unknown state, including any operator updates, even if the provider is unreachable.
  console.error('::warning::Monitor readings unavailable. Publishing unknown states.');
}
const readings = componentStates(components, monitors);
console.log('Components: ' + readings.map(({ name, state }) => name + ' (' + state + ')').join(', '));
const output = new URL('../dist/', import.meta.url);
await cp(new URL('../site/', import.meta.url), output, { recursive: true });
await writeFile(new URL('Status.json', output), JSON.stringify({
  publishedAt: new Date().toISOString(), components: readings, incidents,
}) + '\n');

// Render the registry even when a client has JavaScript disabled or the live JSON request fails.
const escapeText = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const indexUrl = new URL('../site/index.html', import.meta.url);
const template = await readFile(indexUrl, 'utf8');
const fallback = components.map(({ name, description }) =>
  '<li class="component"><div><h3>' + escapeText(name) + '</h3><p>' + escapeText(description) +
  '</p></div><div class="meta"><span class="reading" data-state="unknown">Status unavailable</span></div></li>'
).join('\n');
await writeFile(new URL('index.html', output), template.replace('<!-- COMPONENTS -->', fallback));
