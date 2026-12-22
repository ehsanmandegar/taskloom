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
  // Persian date stays in the Jalali calendar but uses Latin digits (like the clock)
  assert.ok(result.includes('07:04:09'), 'Time part should be 07:04:09');
  assert.match(result, /^\d{4}\/\d{2}\/\d{2} 07:04:09$/, 'Date should use Latin digits');
});

test('formats time with default language (English)', () => {
  const testDate = new Date(2026, 0, 1, 7, 4, 9, 6);
  const result = formatTime(testDate);
  assert.match(result, /01\/01\/2026 07:04:09/);
});


