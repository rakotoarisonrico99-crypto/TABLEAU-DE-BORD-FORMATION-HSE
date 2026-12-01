const fs = require('fs');
const path = require('path');

const csvPath = path.join(__dirname, '../public/assets/aistudio/Sylabus_AI_e685e4a8.csv');
let raw = fs.readFileSync(csvPath, 'latin1');
raw = raw.replace(/\x92/g, "'").replace(/\x93/g, '"').replace(/\x94/g, '"').replace(/\x96/g, '-').replace(/\x97/g, '—').replace(/\x9c/g, 'œ');

function parseCSV(content) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const c = content[i];
    const next = content[i + 1];

    if (c === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ';' && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((c === '\r' || c === '\n') && !inQuotes) {
      if (c === '\r' && next === '\n') i++;
      row.push(cell.trim());
      if (row.length > 1 || (row.length === 1 && row[0] !== '')) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += c;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows;
}

const table = parseCSV(raw);
const headers = table[0];
console.log('Headers:', headers);

const courses = [];
for (let i = 1; i < table.length; i++) {
  const r = table[i];
  if (!r[0]) continue;
  const course = {};
  headers.forEach((h, idx) => {
    course[h] = r[idx] || '';
  });
  courses.push(course);
}

console.log('Found courses:', courses.map(c => c['Formation']));

const outDir = path.join(__dirname, '../src/data');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}
fs.writeFileSync(path.join(outDir, 'syllabusData.json'), JSON.stringify(courses, null, 2), 'utf8');
console.log('Saved to src/data/syllabusData.json');
