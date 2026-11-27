
const fs = require('fs');

function parseTxt(filePath) {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const lines = raw.split('\n').filter(line => line.trim() !== '');
  if (lines.length === 0) return { headers: [], data: [] };

  const clean = (text) => text.replace(/[^\w\s@._-]/g, '').trim();
  const splitLine = (line) => line.split(/[,;|\t]+/).map(clean);

  const headers = splitLine(lines[0]);
  const data = lines.slice(1).map(line => {
    const values = splitLine(line);
    const row = {};
    headers.forEach((h, i) => {
      row[h || `Col${i+1}`] = values[i] || '';
    });
    return row;
  });

  return { headers, data };
}

module.exports = { parseTxt };
