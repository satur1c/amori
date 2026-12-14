import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import vm from 'node:vm';

const reportsSource = await readFile(new URL('../www/reports.js', import.meta.url), 'utf8');

function startReports(addListener) {
  const events = [];
  const failures = [];
  const context = vm.createContext({
    Capacitor: { isNativePlatform: () => true, Plugins: { WeeklyHighlights: { addListener } } },
    document: { addEventListener: name => events.push(name) },
    console: { error: (...args) => failures.push(args) },
  });
  vm.runInContext(reportsSource, context);
  context.reportSync = () => events.push('sync');
  vm.runInContext('installReports()', context);
  return { events, failures };
}

test('weekly reports start with the Android bridge synchronous listener handle', async () => {
  let registration;
  const { events, failures } = startReports((name, listener) => {
    registration = { name, listener };
    return { remove() {} };
  });

  await setImmediate();

  assert.equal(registration.name, 'weeklyReport');
  assert.equal(typeof registration.listener, 'function');
  assert.deepEqual(events, ['click', 'change', 'visibilitychange', 'sync']);
  assert.deepEqual(failures, []);
});

test('a failed optional native listener does not interrupt report setup', async () => {
  const failure = new Error('Native listener unavailable');
  const { events, failures } = startReports(() => { throw failure; });

  await setImmediate();

  assert.deepEqual(events, ['click', 'change', 'visibilitychange', 'sync']);
  assert.equal(failures[0]?.[1], failure);
});
