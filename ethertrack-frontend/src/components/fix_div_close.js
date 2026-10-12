const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Fix the credits section - replace the fragment with a div and properly close the variable assignment
content = content.replace(
  /\)\}\s*<\/>\s*\)\s*\{loading/g,
  ')})}\n              </div>\n            )\n            {loading'
);

fs.writeFileSync(filePath, content);
console.log('Fixed credits section');