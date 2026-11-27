const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const clean = (value) => String(value == null ? '' : value)
  .replace(/\uFEFF/g, '')
  .replace(/[^\w\s@._-]/g, '')
  .trim();

function toUniqueHeaders(values) {
  const used = new Set();
  return values.map((value, index) => {
    const base = clean(value) || `Col${index + 1}`;
    let header = base;
    let suffix = 2;
    while (used.has(header)) {
      header = `${base}_${suffix}`;
      suffix += 1;
    }
    used.add(header);
    return header;
  });
}

function toData(matrix) {
  if (matrix.length === 0) return { headers: [], data: [] };

  const headers = toUniqueHeaders(matrix[0]);
  const data = matrix.slice(1)
    .filter(row => row.some(value => String(value == null ? '' : value).trim() !== ''))
    .map(row => {
      const item = {};
      headers.forEach((header, index) => {
        item[header] = clean(row[index]);
      });
      return item;
    });

  return { headers, data };
}

function parseTxt(filePath) {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const lines = raw.split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length === 0) return { headers: [], data: [] };

  const delimiters = [',', ';', '|', '\t'];
  const delimiter = delimiters.reduce((best, current) =>
    lines[0].split(current).length > lines[0].split(best).length ? current : best
  , ',');
  return toData(lines.map(line => line.split(delimiter)));
}

function parseFile(filePath, originalName) {
  const extension = path.extname(originalName || filePath).toLowerCase();
  if (extension === '.txt') return parseTxt(filePath);

  if (!['.csv', '.xls', '.xlsx'].includes(extension)) {
    const error = new Error('Format file tidak didukung. Gunakan TXT, CSV, XLS, atau XLSX.');
    error.code = 'UNSUPPORTED_FILE_TYPE';
    throw error;
  }

  const workbook = XLSX.readFile(filePath, { cellDates: false });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) return { headers: [], data: [] };

  const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], {
    header: 1,
    raw: false,
    defval: ''
  });
  return toData(matrix);
}

module.exports = { parseTxt, parseFile };
