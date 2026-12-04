import assert from 'node:assert/strict';
import test from 'node:test';
import {formatTime} from './timer.js';

test('formats time without milliseconds - English', () => {
  const testDate = new Date(2026, 0, 1, 7, 4, 9, 6);
  const result = formatTime(testDate, 'en');
  assert.match(result, /01\/01\/2026 07:04:09/);
});

test('formats time without milliseconds - Persian', () => {
  const testDate = new Date(2026, 0, 1, 7, 4, 9, 6);
  const result = formatTime(testDate, 'fa');
  // Persian date will be in Jalali calendar with Persian digits
  // Just verify it has the expected format and time part
  assert.ok(result.includes('07:04:09'), 'Time part should be 07:04:09');
  assert.ok(result.includes('/'), 'Should have date separators');
});

test('formats time with default language (English)', () => {
  const testDate = new Date(2026, 0, 1, 7, 4, 9, 6);
  const result = formatTime(testDate);
  assert.match(result, /01\/01\/2026 07:04:09/);
});


