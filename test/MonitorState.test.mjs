import test from 'node:test';
import assert from 'node:assert/strict';
import { componentStates } from '../src/MonitorState.mjs';

const now = 1_800_000_000;
const url = 'https://service.example/health';
const components = [{ id: 'demo', name: 'Demo', description: 'A service.', probes: [{ url, expect_status: 200 }] }];
function monitor(state = 'up', changed = now - 300) {
  return {
    target: url, type: 'website', http_method: 'GET', check_frequency: 1, max_redirects: 0,
    accepted_http_codes: [200], triggering_locations: 3, monitor_status: 'active',
    uptime_status: state, last_check: now, last_status_change: changed,
    locations: Object.fromEntries(['new_york', 'amsterdam', 'singapore'].map(name => [name, {
      uptime_status: state, last_check: now,
    }])),
    contact_lists: ['private'], uptime: 99.9, id: 'private',
  };
}
const state = (...monitors) => componentStates(components, monitors, now)[0].state;

test('only current, allowlisted fields are public', () => {
  const [reading] = componentStates(components, [monitor(), {...monitor(), target: 'https://private.example'}], now);
  assert.equal(reading.state, 'operational');
  assert.deepEqual(Object.keys(reading).sort(), ['id', 'name', 'description', 'state', 'checkedAt', 'validUntil'].sort());
  assert.equal(Date.parse(reading.validUntil) - Date.parse(reading.checkedAt), 900_000);
});
test('all regions must fail for two minutes before declaring an outage', () => {
  assert.equal(state(monitor('down', now - 119)), 'checking');
  assert.equal(state(monitor('down', now - 120)), 'outage');
  const partial = monitor('down');
  partial.locations.singapore.uptime_status = 'up';
  assert.equal(state(partial), 'checking');
  partial.locations.singapore.last_check = now - 240;
  assert.equal(state(partial), 'unknown');
});
test('missing, duplicated, paused and misconfigured probes cannot appear operational', () => {
  assert.equal(state(), 'unknown');
  assert.equal(state(monitor(), monitor()), 'unknown');
  for (const patch of [{monitor_status:'paused'}, {triggering_locations:2}, {accepted_http_codes:[200,301]}, {last_check:now-500}]) {
    assert.equal(state({...monitor(), ...patch}), 'unknown');
  }
  assert.equal(state({...monitor(), monitor_status:'maint'}), 'maintenance');
});
test('both key-set probes contribute to the policy component', () => {
  const second = 'https://service.example/keys';
  const pair = [{...components[0], probes: [...components[0].probes, {url:second, expect_status:200}]}];
  assert.equal(componentStates(pair, [monitor()], now)[0].state, 'unknown');
  assert.equal(componentStates(pair, [monitor(), {...monitor('down'),target:second}], now)[0].state, 'outage');
});
