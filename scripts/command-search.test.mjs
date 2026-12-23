import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildFeatureDetails } from '../src/lib/command-details.ts';

const commands = JSON.parse(fs.readFileSync(new URL('../src/data/commands.json', import.meta.url), 'utf8'));

test('examples without a subcommand are adjacent to the default subcommand', () => {
  const upkg = commands.find((command) => command.name === 'upkg');
  const { features, unmatchedExamples } = buildFeatureDetails(upkg);
  const outdated = features.find((feature) => feature.usage === 'outdated');
  assert.deepEqual(outdated.examples.map((example) => example.split('#')[0].trim()), ['upkg', 'upkg --only brew,npm']);
  assert.deepEqual(unmatchedExamples, []);
});

test('examples stay separate if no subcommand is the default', () => {
  const { features, unmatchedExamples } = buildFeatureDetails({
    name: 'demo',
    type: 'function',
    features: ['list    Show the items', 'reset   Restore the default theme'],
    examples: ['demo list work', 'demo --all # show all items'],
  });
  assert.deepEqual(features.map((feature) => feature.examples), [['demo list work'], []]);
  assert.deepEqual(unmatchedExamples, ['demo --all # show all items']);
});
