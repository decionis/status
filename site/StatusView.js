const labels = {
  operational: 'Operational', outage: 'Service disruption', checking: 'Checking',
  maintenance: 'Maintenance', unknown: 'Status unavailable',
};
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'medium',
});

function escapeText(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function formatTime(value) {
  return clock.format(new Date(value)) + ' UTC';
}

function timestamp(value) {
  return '<time datetime="' + new Date(value).toISOString() + '">' + formatTime(value) + '</time>';
}

function summary(states, incidents) {
  if (states.includes('outage')) return ['outage', 'Service disruption'];
  if (incidents.length) return ['incident', 'An incident update is available'];
  if (states.includes('checking')) return ['checking', 'Checking a possible disruption'];
  if (states.includes('maintenance')) return ['maintenance', 'Maintenance in progress'];
  if (states.every(state => state === 'unknown')) return ['unknown', 'Current readings are unavailable'];
  if (states.includes('unknown')) return ['unknown', 'Some current readings are unavailable'];
  return ['operational', 'All systems operational'];
}

function componentRow(component, state, incidents) {
  const incident = incidents.find(entry => entry.components.includes(component.id));
  const showIncident = incident && state !== 'outage';
  const checked = component.checkedAt ? '<small>Checked ' + timestamp(component.checkedAt) + '</small>' : '';
  const expiry = component.validUntil ? '<small>Valid until ' + timestamp(component.validUntil) + '</small>' : '';
  return `<li class="component"><div><h3>${escapeText(component.name)}</h3><p>${escapeText(component.description)}</p></div>
    <div class="meta"><span class="reading" data-state="${showIncident ? 'incident' : state}">${showIncident ? escapeText(incident.state) : labels[state]}</span>${checked}${expiry}</div></li>`;
}

function incidentNotice(incident, components) {
  const names = components.filter(component => incident.components.includes(component.id)).map(component => component.name);
  return `<article class="notice"><h3>${escapeText(incident.state)} · ${escapeText(names.join(', '))}</h3><p>${escapeText(incident.message)}</p>${timestamp(incident.updatedAt)}</article>`;
}

// The publisher and browser use the same expiry boundary and incident precedence.
export function statusView({ publishedAt, components, incidents }, now = Date.now()) {
  const expiries = components.map(component => Date.parse(component.validUntil));
  const states = components.map((component, index) =>
    now < expiries[index] && Object.hasOwn(labels, component.state) ? component.state : 'unknown');
  const nextExpiry = Math.min(...expiries.filter(expiry => expiry > now));
  const [state, text] = summary(states, incidents);
  const rows = components.map((component, index) => componentRow(component, states[index], incidents)).join('\n');
  const notices = incidents.map(incident => incidentNotice(incident, components)).join('\n');
  const description = text + '. Snapshot published ' + formatTime(publishedAt) + '.' +
    (Number.isFinite(nextExpiry) ? ' Earliest reading expires ' + formatTime(nextExpiry) + '.' : '');
  return { state, summary: text, publishedTime: timestamp(publishedAt), rows, notices, description, nextExpiry };
}
