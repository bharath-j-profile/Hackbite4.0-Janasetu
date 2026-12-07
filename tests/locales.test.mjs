import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const locale = (name) => JSON.parse(readFileSync(new URL(`../client/src/locales/${name}.json`, import.meta.url), 'utf8'));
const keys = (value, prefix = '') => {
  if (Array.isArray(value)) return value.flatMap((item, index) => keys(item, `${prefix}.${index}`));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key));
  return [prefix];
};

test('Hindi and Kannada locale keys match the English fallback', () => {
  const englishKeys = keys(locale('en')).sort();
  assert.deepEqual(keys(locale('hi')).sort(), englishKeys);
  assert.deepEqual(keys(locale('kn')).sort(), englishKeys);
});

test('each locale includes registration, password sign-in, recovery, and dashboard content', () => {
  for (const language of ['en', 'hi', 'kn']) {
    const copy = locale(language);
    assert.ok(copy.register.title);
    assert.ok(copy.auth.signIn);
    assert.ok(copy.auth.recoveryHelp);
    assert.ok(copy.dashboard.citizenTitle);
  }
});
