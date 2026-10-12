const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Fix the credits section closing with fragment
content = content.replace(
  /                  \);\s*\)\}\s*<\/div>/g,
  '                  );\n                )}\n              </div>\n              </>\n            )}'
);

fs.writeFileSync(filePath, content);
console.log('Fixed credits section closing with fragment properly');