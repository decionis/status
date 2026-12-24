import { statusView } from '../site/StatusView.js';

export function statusDocument(template, snapshot) {
  const json = JSON.stringify(snapshot);
  const view = statusView(snapshot, Date.parse(snapshot.publishedAt));
  const fields = {
    ...view,
    incidentVisibility: snapshot.incidents.length ? '' : ' hidden',
    // A literal closing script tag in a public incident must stay inside the JSON data block.
    snapshot: json.replaceAll('<', '\\u003c'),
  };
  const html = template.replace(/{{(\w+)}}/g, (_, key) => {
    if (!Object.hasOwn(fields, key)) throw new Error('Unknown status page field: ' + key);
    return fields[key];
  });
  return { html, json: json + '\n' };
}
