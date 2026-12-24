import { statusView } from './StatusView.js';

const byId = id => document.getElementById(id);
let snapshot;
let expiryTimer;

function render(data) {
  const view = statusView(data);
  const summary = byId('summary');
  if (summary.textContent !== view.summary) summary.textContent = view.summary;
  summary.dataset.state = view.state;
  const published = byId('published');
  if (published) published.innerHTML = view.publishedTime;
  byId('components').innerHTML = view.rows;
  byId('notices').innerHTML = view.notices;
  byId('incidents').hidden = !data.incidents.length;
  snapshot = data;

  clearTimeout(expiryTimer);
  if (Number.isFinite(view.nextExpiry)) {
    expiryTimer = setTimeout(() => render(snapshot), Math.max(0, view.nextExpiry - Date.now()));
  }
}

async function refresh() {
  try {
    const response = await fetch('./Status.json', { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
    if (!response.ok) return;
    const data = await response.json();
    const publishedAt = Date.parse(data.publishedAt);
    if (Array.isArray(data.components) && Array.isArray(data.incidents) && Number.isFinite(publishedAt) &&
        (!snapshot || publishedAt > Date.parse(snapshot.publishedAt))) render(data);
  } catch {
    // The published snapshot remains visible and each reading still expires on time.
  }
}

const initial = byId('published-status');
if (initial) render(JSON.parse(initial.textContent));
refresh();
setInterval(refresh, 60_000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    if (snapshot) render(snapshot);
    refresh();
  }
});
