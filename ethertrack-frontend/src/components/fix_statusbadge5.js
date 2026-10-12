const fs = require('fs');
const filePath = 'C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-frontend\\src\\components\\AdminDashboard.js';
let content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');

// Process line by line, keeping track of context
let inKycMap = false;
let inListingsMap = false;
let inBuyOrdersMap = false;
let inTradesMap = false;
let inUsersMap = false;
let inProjectsMap = false;
let inDisputesMap = false;
let inSupportTicketsMap = false;
let inRevenueCreditsMap = false;
let inCompFlagsMap = false;
let inCompTDSMap = false;
let inUserCreditsMap = false;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  
  // Track map contexts
  if (line.includes('kyc.map(k =>')) inKycMap = true;
  if (line.includes('listings.map(l =>')) inListingsMap = true;
  if (line.includes('buyOrders.map(o =>')) inBuyOrdersMap = true;
  if (line.includes('trades.map(t =>')) inTradesMap = true;
  if (line.includes('users.map(u =>')) inUsersMap = true;
  if (line.includes('projects.map(p =>')) inProjectsMap = true;
  if (line.includes('disputes.map(d =>')) inDisputesMap = true;
  if (line.includes('supportTickets.map(t =>')) inSupportTicketsMap = true;
  if (line.includes('revenue.creditsByStandard.map(s =>')) inRevenueCreditsMap = true;
  if (line.includes('compFlags.map(f =>')) inCompFlagsMap = true;
  if (line.includes('compTDS.map(t =>')) inCompTDSMap = true;
  if (line.includes('userCredits.map(c =>')) inUserCreditsMap = true;
  
  // Reset context on closing brace of map
  if (line.trim() === '}))' || line.trim() === '}))}') {
    inKycMap = inListingsMap = inBuyOrdersMap = inTradesMap = inUsersMap = inProjectsMap = inDisputesMap = inSupportTicketsMap = inRevenueCreditsMap = inCompFlagsMap = inCompTDSMap = inUserCreditsMap = false;
  }
  
  // Fix StatusBadge based on context
  if (line.includes('StatusBadge status={} c={c}')) {
    if (inKycMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={k.status} c={c}');
    } else if (inListingsMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={l.standard || \'VCS\'} c={c}');
    } else if (inBuyOrdersMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={o.status} c={c}');
    } else if (inTradesMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={t.status} c={c}');
    } else if (inUsersMap) {
      // Two StatusBadges in users map - first is kyc_status, second is frozen/active
      if (line.includes('kyc_status') || line.includes('u.kyc')) {
        lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={u.kyc_status || \'pending\'} c={c}');
      } else {
        lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={u.frozen ? \'frozen\' : \'active\'} c={c}');
      }
    } else if (inProjectsMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={p.standard} c={c}');
    } else if (inDisputesMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={d.status} c={c}');
    } else if (inSupportTicketsMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={t.status} c={c}');
    } else if (inRevenueCreditsMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={s.standard} c={c}');
    } else if (inCompFlagsMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={f.status} c={c}');
    } else if (inCompTDSMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={t.status} c={c}');
    } else if (inUserCreditsMap) {
      lines[i] = line.replace('StatusBadge status={} c={c}', 'StatusBadge status={c.admin_status} c={c}');
    }
  }
}

content = lines.join('\n');
fs.writeFileSync(filePath, content);
console.log('Fixed StatusBadge calls with context');