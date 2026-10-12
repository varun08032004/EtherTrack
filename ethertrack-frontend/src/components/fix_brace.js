const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
const lines = fs.readFileSync(filePath, 'utf8').split('\n');

// Fix line 1499 - missing opening brace after arrow
if (lines[1498].trim().endsWith('credits.map(c => (')) {
  lines[1498] = lines[1498].replace('credits.map(c => (', 'credits.map(c => {');
  console.log('Fixed missing brace at line 1499');
  fs.writeFileSync(path.join(__dirname, 'AdminDashboard.js'), lines.join('\n'));
  console.log('Fixed');
}