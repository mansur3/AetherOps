import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, profileDataset } from './dataProfiler';

test('parses CSV with quoted commas and escaped quotes', () => {
  const csv = 'Region,Revenue,Note\n"North, US",1200,"Q4 ""peak"""\nEurope,800,Normal';
  const parsed = parseCsv(csv);
  assert.deepEqual(parsed.headers, ['Region', 'Revenue', 'Note']);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].Region, 'North, US');
  assert.equal(parsed.rows[0].Note, 'Q4 "peak"');
});

test('profiles numeric statistics, missing values, and duplicate rows', () => {
  const csv = [
    'Region,Revenue,Margin',
    'North,100,0.2',
    'North,100,0.2',
    'South,200,',
    'West,300,0.4',
  ].join('\n');
  const { headers, rows } = parseCsv(csv);
  const profile = profileDataset('sales.csv', headers, rows);

  assert.equal(profile.rowCount, 4);
  assert.equal(profile.duplicateRowCount, 1);

  const rev = profile.columns.find((c) => c.name === 'Revenue');
  assert.equal(rev?.inferredType, 'number');
  assert.equal(rev?.min, 100);
  assert.equal(rev?.max, 300);
  assert.equal(rev?.mean, 175);

  const margin = profile.columns.find((c) => c.name === 'Margin');
  assert.equal(margin?.missingCount, 1);
  assert.equal(margin?.missingPct, 25);
});
