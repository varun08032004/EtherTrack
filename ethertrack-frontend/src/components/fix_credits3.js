const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
const lines = fs.readFileSync(filePath, 'utf8').split('\n');

// Find line with "                  )}" followed by "                {credits.map"
for (let i = 0; i < lines.length - 1; i++) {
  if (lines[i].trim() === ')}' && lines[i + 1].trim().startsWith('{credits.map')) {
    console.log('Found at line', i + 1);
    lines[i] = '                  )} />) : credits.map(c => (';
    console.log('Fixed line', i + 1);
    break;
  }
}

fs.writeFileSync(path.join(__dirname, 'AdminDashboard.js'), lines.join('\n'));
console.log('Fixed credits section');