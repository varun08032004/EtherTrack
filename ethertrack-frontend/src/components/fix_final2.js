const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Fix the credits section closing
content = content.replace(
  /                  \);\s*\)\}\)\s*<\/div>\s*\)\}\s*<\/div>\s*\)\}\s*<\/div>\s*\)\}/g,
  '                  );\n                )}\n              </div>\n              </>\n            )}\n          </div>\n        )}\n      </div>'
);

fs.writeFileSync(filePath, content);
console.log('Fixed credits section closing');