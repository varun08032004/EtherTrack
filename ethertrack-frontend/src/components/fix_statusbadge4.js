const fs = require('fs');
const filePath = 'C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-frontend\\src\\components\\AdminDashboard.js';
let content = fs.readFileSync(filePath, 'utf8');

// Do a global replace for all remaining StatusBadge with broken status={}
// We need to find the context and fix appropriately
// Let's do it by searching for patterns around each broken call

// Line 977: in kyc.map(k => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={k.status} c={c} />'
);

// Line 1089: in listings.map(l => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={l.standard || \'VCS\'} c={c} />'
);

// Line 1123: in buyOrders.map(o => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={o.status} c={c} />'
);

// Line 1153: in trades.map(t => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={t.status} c={c} />'
);

// Line 1203: in users.map(u => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={u.kyc_status || \'pending\'} c={c} />'
);

// Line 1204: in users.map(u => ... (second one)
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={u.frozen ? \'frozen\' : \'active\'} c={c} />'
);

// Line 1232: in projects.map(p => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={p.standard} c={c} />'
);

// Line 1261: in disputes.map(d => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={d.status} c={c} />'
);

// Line 1369: in supportTickets.map(t => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={t.status} c={c} />'
);

// Line 1460: in revenue.creditsByStandard.map(s => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={s.standard} c={c} />'
);

// Line 1627: in compFlags.map(f => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={f.status} c={c} />'
);

// Line 1657: in compTDS.map(t => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={t.status} c={c} />'
);

// Line 1932: in userCredits.map(c => ...
content = content.replace(
  '<StatusBadge status={} c={c} />',
  '<StatusBadge status={c.admin_status} c={c} />'
);

fs.writeFileSync(filePath, content);
console.log('Fixed StatusBadge calls sequentially');