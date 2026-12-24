const labels = {
  operational: 'Operational', outage: 'Service disruption', checking: 'Checking',
  maintenance: 'Maintenance', unknown: 'Status unavailable',
};
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});
const byId = id => document.getElementById(id);

function element(tag, text, className) {
  const result = document.createElement(tag);
  if (text) result.textContent = text;
  if (className) result.className = className;
  return result;
}

function timestamp(value) {
  const result = element('time', timeFormat.format(new Date(value)) + ' UTC');
  result.dateTime = value;
  return result;
}

let snapshot;
function render() {
  const summary = byId('summary');
  if (!snapshot) {
    summary.textContent = 'Current readings are unavailable.';
    summary.dataset.state = 'unknown';
    return;
  }
  const states = [];
  const incidents = snapshot.incidents;
  const rows = snapshot.components.map(component => {
    const fresh = Date.now() < Date.parse(component.validUntil);
    const state = fresh && Object.hasOwn(labels, component.state) ? component.state : 'unknown';
    states.push(state);
    const row = element('li', '', 'component');
    const info = element('div');
    info.append(element('h3', component.name), element('p', component.description));
    const meta = element('div', '', 'meta');
    const incident = incidents.find(entry => entry.components.includes(component.id));
    const showIncident = incident && state !== 'outage';
    const reading = element('span', showIncident ? incident.state : labels[state], 'reading');
    reading.dataset.state = showIncident ? 'incident' : state;
    meta.append(reading);
    if (component.checkedAt) meta.append(timestamp(component.checkedAt));
    row.append(info, meta);
    return row;
  });
  byId('components').replaceChildren(...rows);
  byId('incidents').hidden = !incidents.length;
  byId('notices').replaceChildren(...incidents.map(entry => {
    const note = element('article', '', 'notice');
    const names = snapshot.components.filter(component => entry.components.includes(component.id)).map(component => component.name);
    note.append(element('h3', entry.state + ' · ' + names.join(', ')), element('p', entry.message), timestamp(entry.updatedAt));
    return note;
  }));

  let state = 'operational';
  let text = 'All systems operational';
  if (states.includes('outage')) [state, text] = ['outage', 'Service disruption'];
  else if (incidents.length) [state, text] = ['incident', 'An incident update is available'];
  else if (states.includes('checking')) [state, text] = ['checking', 'Checking a possible disruption'];
  else if (states.includes('maintenance')) [state, text] = ['maintenance', 'Maintenance in progress'];
  else if (!states.length || states.includes('unknown')) [state, text] = ['unknown', 'Some current readings are unavailable'];
  summary.dataset.state = state;
  summary.textContent = text;
}

async function refresh() {
  try {
    const response = await fetch('./Status.json', { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data.components) && Array.isArray(data.incidents)) snapshot = data;
    }
  } catch {
    // A previous reading remains usable only up to its published expiry.
  }
  render();
}
refresh();
setInterval(refresh, 60_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
