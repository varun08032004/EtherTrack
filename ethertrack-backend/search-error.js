const fs = require('fs');
const path = require('path');

function searchInDir(dir, searchText) {
  const files = fs.readdirSync(dir);
  files.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      searchInDir(fullPath, searchText);
    } else if (file.endsWith('.ts') || file.endsWith('.js')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      if (content.includes(searchText)) {
        console.log('Found in:', fullPath);
      }
    }
  });
}

searchInDir('src', 'activityType is not defined');
searchInDir('src', 'activity type is not defined');