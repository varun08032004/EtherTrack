const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Fix the credits section - handle the ternary properly
content = content.replace(
  /                  }\)\r?\n                \{credits\.map\(c => \{/g,
  '                  )} />) : credits.map(c => ('
);

fs.writeFileSync(filePath, content);
console.log('Fixed credits section');