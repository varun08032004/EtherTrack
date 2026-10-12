const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Fix the credits section - from the ternary to the end of the table
content = content.replace(
  /\) : <>\s*\{credits\.map\(c => \([\s\S]*?\)\}\s*<\/div>\s*\)\}\s*<\/div>\s*\)\}\s*<\/div>\s*\)\}/,
  ') : (\n                    <>\n                      {credits.map(c => (\n                  );\n                )}\n              </>\n              )}\n              </div>\n            )}\n          </div>\n        )}\n      </div>'
);

fs.writeFileSync(filePath, content);
console.log('Fixed credits section completely');