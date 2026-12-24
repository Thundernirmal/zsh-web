import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commandCaution } from '../src/lib/command-cautions.ts';

test('the caution for extract gives both ways to lose a file', () => {
  const caution = commandCaution({ name: 'extract', mutation: 'write', category: 'files' });
  assert.match(caution, /`tar` replaces files that have the same name and does not ask/);
  assert.match(caution, /`--destination` with an empty directory/);
  assert.match(caution, /removes a `\.gz`.* input after a successful extraction\. Use `--keep`/);
});
