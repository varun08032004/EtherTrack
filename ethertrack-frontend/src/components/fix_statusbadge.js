const fs = require('fs');
const filePath = 'C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-frontend\\src\\components\\AdminDashboard.js';
let content = fs.readFileSync(filePath, 'utf8');

// Fix broken StatusBadge calls - they all have status={} now, need to restore original
// We need to match the pattern and replace with the correct status variable
const fixes = [
  // Line 977: was k.status
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={k.status} c={c} />' },
  // Line 1089: was l.standard || 'VCS'
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={l.standard || \'VCS\'} c={c} />' },
  // Line 1123: was o.status
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={o.status} c={c} />' },
  // Line 1153: was t.status
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={t.status} c={c} />' },
  // Line 1203: was u.kyc_status || 'pending'
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={u.kyc_status || \'pending\'} c={c} />' },
  // Line 1204: was u.frozen ? 'frozen' : 'active'
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={u.frozen ? \'frozen\' : \'active\'} c={c} />' },
  // Line 1232: was p.standard
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={p.standard} c={c} />' },
  // Line 1261: was d.status
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={d.status} c={c} />' },
  // Line 1369: was t.status
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={t.status} c={c} />' },
  // Line 1460: was s.standard
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={s.standard} c={c} />' },
  // Line 1627: was f.status
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={f.status} c={c} />' },
  // Line 1657: was t.status
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={t.status} c={c} />' },
  // Line 1932: was c.admin_status
  { from: '<StatusBadge status={} c={c} />', to: '<StatusBadge status={c.admin_status} c={c} />' },
];

// Apply fixes sequentially - each replacement only replaces the FIRST occurrence
for (const fix of fixes) {
  content = content.replace(fix.from, fix.to);
}

fs.writeFileSync(filePath, content);
console.log('Fixed StatusBadge calls');