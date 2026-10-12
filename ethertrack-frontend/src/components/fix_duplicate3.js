const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
const lines = fs.readFileSync(filePath, 'utf8').split('\n');

// Find and remove duplicate credits.map line - more aggressive
for (let i = 1; i < lines.length; i++) {
  if (lines[i].trim() === 'credits.map(c => {' && lines[i - 1].trim().includes('credits.map(c => (')) {
    console.log('Found duplicate at line', i + 1);
    lines.splice(i, 1);
    console.log('Removed duplicate at line', i + 1);
    break;
  }
}

fs.writeFileSync(path.join(__dirname, 'AdminDashboard.js'), lines.join('\n'));
console.log('Fixed duplicate');