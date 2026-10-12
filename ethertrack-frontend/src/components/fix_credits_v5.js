const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Find the credits tab and replace the problematic ternary with a cleaner version
const creditsTabStart = content.indexOf('{tab === \'credits\' && (() => {');
if (creditsTabStart === -1) {
  console.log('Could not find credits tab');
  process.exit(1);
}

const nextTabStart = content.indexOf('{tab === \'retirements\' && (', creditsTabStart);
if (nextTabStart === -1) {
  console.log('Could not find next tab');
  process.exit(1);
}

const newCreditsTab = `{tab === 'credits' && (() => {
            return (
              <div>
                <div style={S.toolbar}>
                  <FilterRow options={['pending','approved','rejected']} value={creditFilter} onChange={v => { setCreditFilter(v); loadCredits(v); }} />
                  {failedMints.length > 0 && (
                    <button style={{ ...S.actReject, padding: '6px 12px', fontSize: 10 }} onClick={retryAllMints} disabled={retryingAll}>
                      {retryingAll ? 'RETRYING...' : \`⚠ RETRY \${failedMints.length} FAILED\`}
                    </button>
                  )}
                </div>
                {loading ? <div style={S.loading}>Loading...</div> : (
                  <div style={S.table}>
                    <div style={{ ...S.thead, gridTemplateColumns: '2fr 1fr 1.5fr 1fr 1fr 1fr 1.5fr 2fr' }}>
                      {['USER', 'STD', 'SERIAL', 'QTY', 'VTG', 'DOC', 'MINT', 'ACTIONS'].map(h => <div key={h} style={S.th}>{h}</div>)}
                    </div>
                    {credits.length === 0 ? (
                      <ActionableEmpty
                        c={c}
                        icon="🌿"
                        title="No Carbon Credits"
                        description={"No " + creditFilter + " carbon credits found. Credits are created when users submit projects for approval."}
                        actions={[
                          { label: 'Refresh', onClick: () => loadCredits(creditFilter), variant: 'secondary' },
                          { label: 'Create Credit Batch', onClick: () => setTab('credits') },
                        ]}
                      )
                    ) : (
                      <div>
                        {credits.map(c => {
                          const moreItems = [];
                          if (c.admin_status === 'pending') moreItems.push({ label: '✎ Correct quantity', onClick: () => { setNewQty(String(c.quantity)); setReason(''); setModal({ type: 'qty_fix', data: c }); } });
                          if (c.admin_status === 'approved' && !c.token_id) {
                            moreItems.push({ label: '✎ Set token ID manually', onClick: () => { setManualTokenId(''); setModal({ type: 'manual_sync', data: c }); } });
                          }
                          moreItems.push({ label: '🔍 Diagnose mint failure', onClick: () => handleLoadMintDiag(c.id) });
                          if (!c.user_wallet) moreItems.push({ label: '🔑 Assign wallet + mint', onClick: () => { setAssignWallet(''); setModal({ type: 'assign_mint', data: c }); } });
                          return (
                            <div key={c.id} style={{ ...S.trow, gridTemplateColumns: '2fr 1fr 1.5fr 1fr 1fr 1fr 1.5fr 2fr', ...(c.admin_status === 'approved' && !c.token_id ? { borderLeft: '2px solid #f8717133' } : {}) }}>
                              <div style={S.td}><div style={{ color: '#f0fdf4', fontSize: 11 }}>{c.full_name}</div><div style={{ color: '#f59e0bcc', fontSize: 9 }}>{c.email}</div></div>
                              <div style={{ ...S.td, fontSize: 9 }}>{c.standard}</div>
                              <div style={{ ...S.td, fontSize: 8, color: '#60a5fadd', fontFamily: 'monospace' }}>{(c.registry_serial || '—').slice(0, 14)}</div>
                              <div style={{ ...S.td, fontSize: 11, color: '#22c55e' }}>{c.quantity}</div>
                              <div style={{ ...S.td, fontSize: 9, color: '#f59e0bbb' }}>{c.vintage_year}</div>
                              <div style={S.td}>{c.doc_ipfs_hash ? <a href={\`\${PG}/\${c.doc_ipfs_hash}\`} target="_blank" rel="noreferrer" style={{ fontSize: 9, color: '#60a5fa', textDecoration: 'none' }}>↗</a> : '—'}</div>
                              <div style={S.td}><MintBadge c={c} /></div>
                              <div style={{ ...S.td, display: 'flex', gap: 4, alignItems: 'center' }}>
                                <button style={S.actView} onClick={() => setModal({ type: 'credit_detail', data: c })}>DETAILS</button>
                                {c.admin_status === 'pending' && <><button style={S.actApprove} onClick={() => setModal({ type: 'credit_approve', data: c })}>✓</button><button style={S.actReject} onClick={() => setModal({ type: 'credit_reject', data: c })}>✕</button></>}
                                {c.admin_status === 'approved' && !c.token_id && <button style={S.actReject} onClick={() => retryMint(c.id)} disabled={retryingId === c.id}>{retryingId === c.id ? '...' : '⟳'}</button>}
                                <MoreMenu items={moreItems} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          )})()}`;

const newContent = content.substring(0, creditsTabStart) + newCreditsTab + content.substring(nextTabStart);
fs.writeFileSync(filePath, newContent);
console.log('Replaced credits tab completely');