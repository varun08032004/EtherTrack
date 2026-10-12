const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Fix the duplicate creditsList line - more aggressive
content = content.replace(
  /\) : creditsList\s*\n\s*\) : creditsList/g,
  ') : creditsList'
);

// Also fix any remaining duplicates
content = content.replace(
  /\) : creditsList\s*\n\s*\) : creditsList/g,
  ') : creditsList'
);

fs.writeFileSync(path.join(__dirname, 'AdminDashboard.js'), content);
console.log('Fixed duplicate creditsList line');