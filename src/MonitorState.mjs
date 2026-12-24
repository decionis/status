const secondsForTwoFailedMinutes = 120;
const maxProbeAgeSeconds = 180;
const statesByImpact = ['outage', 'checking', 'maintenance', 'unknown', 'operational'];

function isCurrent(timestamp, now) {
  return Number.isSafeInteger(timestamp) && timestamp > 0 &&
    timestamp <= now + 30 && now - timestamp <= maxProbeAgeSeconds;
}

function probeState(matches, probe, now) {
  const unknown = { state: 'unknown', checkedAt: null };
  if (matches.length !== 1) return unknown;
  const [monitor] = matches;
  const locations = Object.values(monitor.locations ?? {});
  if (monitor.type !== 'website' || monitor.http_method !== 'GET' ||
      monitor.check_frequency !== 1 || monitor.max_redirects !== 0 ||
      monitor.accepted_http_codes?.length !== 1 || monitor.accepted_http_codes[0] !== probe.expect_status ||
      locations.length < 3 || monitor.triggering_locations !== locations.length ||
      !isCurrent(monitor.last_check, now) ||
      locations.some(location => !isCurrent(location?.last_check, now))) return unknown;

  const checkedAt = Math.min(monitor.last_check, ...locations.map(location => location.last_check));
  if (monitor.monitor_status === 'maint' || monitor.monitor_status === 'maint_dnd') {
    return { state: 'maintenance', checkedAt };
  }
  if (monitor.monitor_status !== 'active') return unknown;
  if (monitor.uptime_status === 'up' && locations.every(location => location.uptime_status === 'up')) {
    return { state: 'operational', checkedAt };
  }
  if (monitor.uptime_status === 'down' && locations.every(location => location.uptime_status === 'down') &&
      Number.isSafeInteger(monitor.last_status_change) && monitor.last_status_change > 0 &&
      checkedAt - monitor.last_status_change >= secondsForTwoFailedMinutes) {
    return { state: 'outage', checkedAt };
  }
  if (!['up', 'down'].includes(monitor.uptime_status) ||
      locations.some(location => !['up', 'down'].includes(location.uptime_status))) return unknown;
  return { state: 'checking', checkedAt };
}

export function componentStates(components, monitors, now = Math.floor(Date.now() / 1000)) {
  return components.map(({ id, name, description, probes }) => {
    const readings = probes.map(probe => probeState(monitors.filter(m => m.target === probe.url), probe, now));
    const state = statesByImpact.find(value => readings.some(reading => reading.state === value)) ?? 'unknown';
    const timestamps = readings.filter(reading => reading.checkedAt !== null).map(reading => reading.checkedAt);
    // A confirmed incident on one probe remains visible when a sibling probe has no reading.
    const checkedAt = timestamps.length ? new Date(Math.min(...timestamps) * 1000).toISOString() : null;
    const validUntil = checkedAt ? new Date(Date.parse(checkedAt) + 15 * 60_000).toISOString() : null;
    return { id, name, description, state, checkedAt, validUntil };
  });
}
