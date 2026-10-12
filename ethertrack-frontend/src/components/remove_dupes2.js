const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Remove the duplicate map code (from "const moreItems = [];" after the creditsList to the end of the old map)
content = content.replace(
  /\) : creditsList\s*\}\)}"}\s*const moreItems = \[\];[\s\S]*?\)\}\)\s*<\/>\s*\)\s*}\)\s*<\/div>\s*\)\}\)\s*<\/div>/,
  ') : creditsList\n              </div>\n            )}"}'
);

fs.writeFileSync(filePath, content);
console.log('Removed duplicate map code');