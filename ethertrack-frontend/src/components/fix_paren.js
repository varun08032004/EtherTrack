const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Fix the duplicate closing paren before the ternary colon
content = content.replace(
  /\)\s*\)\s*:\s*creditsList/g,
  ') : creditsList'
);

fs.writeFileSync(filePath, content);
console.log('Fixed duplicate paren before ternary colon');