const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Fix the duplicate creditsList in the ternary
content = content.replace(
  /\]\}\s*\)\}\s*\)\s*:\s*creditsList\s*\)\s*:\s*creditsList/g,
  ']}\n                      )\n) : creditsList'
);

fs.writeFileSync(filePath, content);
console.log('Fixed duplicate creditsList in ternary');