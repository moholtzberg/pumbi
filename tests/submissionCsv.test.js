import test from 'node:test';
import assert from 'node:assert/strict';
import { submissionRowsFromSheet } from '../src/lib/utils/submissionCsv.js';
test('seller spreadsheet import maps headings and preserves Hebrew, prices and blank fields', () => {
  const rows = submissionRowsFromSheet([['\uFEFFTitle', 'Starting Bid', 'Bid increment', 'Category'], ['ספר', 25, 5, 'Books'], ['', '', '', '']]);
  assert.equal(rows.length, 1); assert.equal(rows[0].title, 'ספר'); assert.equal(rows[0].requestedStartingBid, '25'); assert.equal(rows[0].requestedBidIncrement, '5');
  assert.throws(() => submissionRowsFromSheet([['Wrong header'], ['Item']]));
  assert.throws(() => submissionRowsFromSheet([['Title'], ...Array.from({ length: 101 }, () => ['Item'])]));
});
