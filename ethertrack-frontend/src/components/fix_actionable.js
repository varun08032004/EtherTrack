const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Fix the ActionableEmpty component in credits tab
// Fix the corrupted icon and missing closing bracket
content = content.replace(
  /\{credits\.length === 0 \? \(\s*<ActionableEmpty\s+c=\{c\}\s+icon="dYO�"\s+icon="dYO�"/g,
  '{credits.length === 0 ? (\n                      <ActionableEmpty\n                        c={c}\n                        icon="🌿"'
);

fs.writeFileSync(filePath, content);
console.log('Fixed ActionableEmpty component');