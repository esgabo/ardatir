// npm run content: validate content/ and write public/data/.
// Exits with an error code when the content has errors, so it can gate CI.
// npm run content -- show <id>: summarise one thing instead; reads only, never writes.

import path from 'node:path';
import { buildContent, describe, writeContent } from './build.ts';
import { closestIds, findThings, formatThing } from './show.ts';

const root = path.resolve(import.meta.dirname, '../..');

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const [command, id, ...rest] = process.argv.slice(2);
if (command !== undefined && (command !== 'show' || !id || rest.length)) {
  fail('usage: npm run content [-- show <id>]');
}

const result = buildContent(path.join(root, 'content'));

if (command === 'show') {
  // Content with errors is only half read, so say what is wrong instead of answering from it.
  if (result.errors.length) fail(describe(result));
  const found = findThings(result.index, id);
  if (!found.length) fail(`unknown id "${id}"; closest: ${closestIds(result.index, id).join(', ')}`);
  console.log(found.map(formatThing).join('\n\n'));
} else {
  console.log(describe(result));
  if (result.errors.length) process.exit(1);
  writeContent(result, path.join(root, 'public'));
}
