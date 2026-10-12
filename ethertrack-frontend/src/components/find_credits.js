const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
const lines = fs.readFileSync(filePath, 'utf8').split('\n');

// Find all occurrences of credits.map
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('credits.map(c =>')) {
    console.log(`Line ${i + 1}: ${lines[i].trim()}`);
  }
}