import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hasTopics } from '../src/topics.ts';

test('a topic filter matches by position, with null as any and a list as one of', () => {
  const topics = ['0xaa', '0xbb'] as const;
  assert.equal(hasTopics(topics, undefined), true);
  assert.equal(hasTopics(topics, ['0xAA']), true);
  assert.equal(hasTopics(topics, [null, '0xbb']), true);
  assert.equal(hasTopics(topics, [['0xcc', '0xaa']]), true);
  assert.equal(hasTopics(topics, ['0xbb']), false);
  assert.equal(hasTopics(topics, [null, null, '0xcc']), false);
});
