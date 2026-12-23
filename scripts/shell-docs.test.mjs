import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { commandLabel } from '../src/lib/shell-docs.ts';

const commands = JSON.parse(fs.readFileSync(new URL('../src/data/commands.json', import.meta.url), 'utf8'));

test('the label of an action is the command that a user can type', () => {
  const actions = commands.filter((command) => command.type === 'action');
  assert.deepEqual(Object.fromEntries(actions.map((command) => [command.name, commandLabel(command)])), {
    'cgm-check': 'cgm check',
    'cgm-env': 'cgm env',
    'cgm-status': 'cgm status',
    'npkg-remove': 'npkg remove',
    'upkg-plan': 'upkg plan',
  });
  // Each label is the parent command and one of its subcommands.
  for (const action of actions) {
    const [parent, subcommand] = commandLabel(action).split(' ');
    const record = commands.find((command) => command.name === parent);
    assert.ok(record.features.some((feature) => feature.split(/\s+/)[0] === subcommand), action.name);
  }
});

test('the label of each other command is its name', () => {
  for (const command of commands.filter(({ type }) => type !== 'action')) {
    assert.equal(commandLabel(command), command.name);
  }
});

test('an action without a usable usage line keeps its name', () => {
  assert.equal(commandLabel({ name: 'demo-run', type: 'action', usage: '<file>' }), 'demo-run');
});
