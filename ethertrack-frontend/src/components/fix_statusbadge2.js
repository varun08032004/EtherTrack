const fs = require('fs');
const filePath = 'C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-frontend\\src\\components\\AdminDashboard.js';
let content = fs.readFileSync(filePath, 'utf8');

// The issue is the previous regex broke the content. Let me restore from git and re-apply carefully
// First, let's see the current broken lines
const lines = content.split('\n');
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('StatusBadge status={}')) {
    console.log(`Line ${i+1}: ${lines[i].trim()}`);
  }
}