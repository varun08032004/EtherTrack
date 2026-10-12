const fs = require('fs');
const filePath = 'C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-frontend\\src\\components\\AdminDashboard.js';
let content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');

// Fix specific lines (1-indexed)
const fixes = {
  977: 'k.status',
  1089: 'l.standard || \'VCS\'',
  1123: 'o.status',
  1153: 't.status',
  1203: 'u.kyc_status || \'pending\'',
  1204: 'u.frozen ? \'frozen\' : \'active\'',
  1232: 'p.standard',
  1261: 'd.status',
  1369: 't.status',
  1460: 's.standard',
  1627: 'f.status',
  1657: 't.status',
  1932: 'c.admin_status',
};

Object.keys(fixes).forEach(lineNum => {
  const idx = parseInt(lineNum) - 1;
  if (idx < lines.length) {
    lines[idx] = lines[idx].replace('status={}', `status={${fixes[lineNum]}}`);
  }
});

content = lines.join('\n');
fs.writeFileSync(filePath, content);
console.log('Fixed StatusBadge calls by line number');