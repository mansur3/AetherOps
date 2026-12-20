import type { ColumnProfile, DatasetProfile } from '../types/platform';

export function parseCsv(raw: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v !== '')) lines.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== '')) lines.push(row);

  if (lines.length === 0) return { headers: [], rows: [] };

  const headers = lines[0].map((h, idx) => h || `column_${idx + 1}`);
  const rows = lines.slice(1).map((values) => {
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = values[idx] ?? '';
    });
    return record;
  });

  return { headers, rows };
}

function inferType(nonEmpty: string[]): ColumnProfile['inferredType'] {
  if (nonEmpty.length === 0) return 'string';
  let numCount = 0;
  let boolCount = 0;
  let dateCount = 0;

  for (const val of nonEmpty) {
    const cleaned = val.replace(/[$,%]/g, '');
    if (cleaned !== '' && !Number.isNaN(Number(cleaned)) && Number.isFinite(Number(cleaned))) {
      numCount++;
    } else if (/^(true|false|yes|no)$/i.test(val)) {
      boolCount++;
    } else if (/^\d{4}-\d{2}-\d{2}/.test(val) || !Number.isNaN(Date.parse(val)) && val.length >= 8 && /\d/.test(val)) {
      dateCount++;
    }
  }

  const ratio = nonEmpty.length;
  if (numCount / ratio >= 0.85) return 'number';
  if (boolCount / ratio >= 0.85) return 'boolean';
  if (dateCount / ratio >= 0.85) return 'date';
  if (numCount > 0 || boolCount > 0) return 'mixed';
  return 'string';
}

export function profileDataset(name: string, headers: string[], rows: Record<string, string>[]): DatasetProfile {
  const seenRows = new Set<string>();
  let duplicateRowCount = 0;

  for (const r of rows) {
    const key = headers.map((h) => r[h] ?? '').join('\u0001');
    if (seenRows.has(key)) duplicateRowCount++;
    else seenRows.add(key);
  }

  const columns: ColumnProfile[] = headers.map((header) => {
    const values = rows.map((r) => (r[header] ?? '').trim());
    const nonEmpty = values.filter((v) => v !== '' && v.toLowerCase() !== 'null' && v.toLowerCase() !== 'na');
    const missingCount = values.length - nonEmpty.length;
    const freq = new Map<string, number>();
    nonEmpty.forEach((v) => freq.set(v, (freq.get(v) ?? 0) + 1));

    const inferredType = inferType(nonEmpty);
    const col: ColumnProfile = {
      name: header,
      inferredType,
      totalCount: values.length,
      missingCount,
      missingPct: values.length === 0 ? 0 : Number(((missingCount / values.length) * 100).toFixed(1)),
      uniqueCount: freq.size,
      topValues: [...freq.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([value, count]) => ({ value, count })),
    };

    if (inferredType === 'number') {
      const nums = nonEmpty
        .map((v) => Number(v.replace(/[$,%]/g, '')))
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);
      if (nums.length > 0) {
        const min = nums[0];
        const max = nums[nums.length - 1];
        const mean = nums.reduce((s, n) => s + n, 0) / nums.length;
        const mid = Math.floor(nums.length / 2);
        const median = nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
        const variance = nums.reduce((s, n) => s + Math.pow(n - mean, 2), 0) / nums.length;
        col.min = Number(min.toFixed(2));
        col.max = Number(max.toFixed(2));
        col.mean = Number(mean.toFixed(2));
        col.median = Number(median.toFixed(2));
        col.stdDev = Number(Math.sqrt(variance).toFixed(2));
      }
    }

    return col;
  });

  const memoryEstimateKb = Number(((JSON.stringify(rows).length + JSON.stringify(headers).length) / 1024).toFixed(1));

  return {
    name,
    rowCount: rows.length,
    columnCount: headers.length,
    duplicateRowCount,
    memoryEstimateKb,
    headers,
    rows,
    columns,
  };
}
