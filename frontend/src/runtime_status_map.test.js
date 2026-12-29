import assert from 'node:assert/strict';
import test from 'node:test';
import {
  displayableRuntimeVersion,
  runtimeStatusColors,
  runtimeStatusIcon,
  runtimeStatusLabelKey,
  runtimeStatusTone,
} from './runtime_status_map.js';

test('maps backend runtime statuses to UI labels, icons, and tones', () => {
  assert.deepEqual(
    ['available', 'not_installed', 'not_configured', 'version_incompatible', 'error', 'unavailable']
      .map(runtimeStatusLabelKey),
    [
      'runtime_available',
      'runtime_not_installed',
      'runtime_not_configured',
      'runtime_version_incompatible',
      'runtime_error',
      'runtime_unavailable',
    ],
  );
  assert.equal(runtimeStatusIcon('available'), '✅');
  assert.equal(runtimeStatusIcon('not_installed'), '❌');
  assert.equal(runtimeStatusTone('error'), 'warning');
});

test('falls back safely for unknown statuses', () => {
  assert.equal(runtimeStatusLabelKey('mystery'), 'unknown');
  assert.equal(runtimeStatusIcon('mystery'), '❓');
  assert.deepEqual(runtimeStatusColors('mystery'), runtimeStatusColors('error'));
});

test('uses green for reachable and red or amber for failed statuses', () => {
  assert.equal(runtimeStatusColors('available').badge.background, '#22c55e');
  assert.equal(runtimeStatusColors('not_installed').badge.background, '#ef4444');
  assert.equal(runtimeStatusColors('error').badge.background, '#f59e0b');
});

test('hides empty and placeholder runtime versions', () => {
  assert.equal(displayableRuntimeVersion(null), '');
  assert.equal(displayableRuntimeVersion(''), '');
  assert.equal(displayableRuntimeVersion('  unknown  '), '');
  assert.equal(displayableRuntimeVersion('0.179.0'), '0.179.0');
});
