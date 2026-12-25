// TradingHistory.jsx — EtherTrack (Refactored with Design System)

import React, { useState, useContext, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePortfolio } from '../context/PortfolioContext';
import { AuthContext } from '../App';
import { tradesAPI } from '../services/api';

import {
  PageContainer,
  PageHeader,
  StatCard,
  StatGrid,
  Button,
  Input,
  Select,
  Table,
  Column,
} from '../design/components';

import { colors, spacing, typography } from '../design/tokens';

const itemsPerPage = 10;

const TradingHistory = () => {
  const navigate = useNavigate();
  const { tradeHistory, loading } = usePortfolio();
  const { dbUser } = useContext(AuthContext);

  const [currentPage, setCurrentPage] = useState(1);
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [search, setSearch] = useState('');

  const isLoading = loading;

  const rows = useMemo(() => tradeHistory.map(t => ({
    id: t.id || t.txHash?.slice(0, 8) || '—',
    idShort: (t.id || t.txHash || '—').slice(0, 8).toUpperCase(),
    market: t.projectName || (t.tokenId ? `Token #${t.tokenId}` : '—'),
    type: t.type || 'Buy',
    size: t.amount || 0,
    priceInr: parseFloat(t.priceINR || t.price_per_credit_inr || 0),
    totalInr: parseFloat(t.totalINR || t.buyer_pays_inr || 0),
    totalEth: parseFloat(t.totalEth || 0),
    time: t.time || '—',
    status: t.isAMM ? 'AMM' : (t.status || 'Confirmed'),
    txHash: t.txHash || null,
    chainStatus: t.chain_status || null,
    chainTxHash: t.chain_tx_hash || null,
    hasInvoice: t.has_invoice === true || t.has_invoice === 'true' || !!t.trade_invoice_number,
    invoiceGeneratedAt: t.trade_invoice_generated_at || null,
    buyerId: t.buyer_id || null,
    paymentMode: t.payment_mode || null,
  })), [tradeHistory]);

  const totalVol = rows.reduce((a, t) => a + t.totalInr, 0);
  const totalBuys = rows.filter(t => t.type === 'Buy').reduce((a, t) => a + t.totalInr, 0);
  const totalSells = rows.filter(t => t.type === 'Sell').reduce((a, t) => a + t.totalInr, 0);

  const filtered = useMemo(() => rows.filter(t => {
    const matchType = filterType === 'all' || t.type.toLowerCase() === filterType;
    const matchStatus = filterStatus === 'all' || t.status.toLowerCase() === filterStatus.toLowerCase();
    const matchSearch = t.market.toLowerCase().includes(search.toLowerCase())
      || t.id.toLowerCase().includes(search.toLowerCase());
    return matchType && matchStatus && matchSearch;
  }), [rows, filterType, filterStatus, search]);

  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const currentEntries = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const fmt = n => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  const fmtEth = n => `${Number(n).toFixed(4)}`;

  const handleExport = () => {
    const csv = [
      'TXN ID,Market,Type,Size,Price (INR),Total (INR),Total (ETH),Time,Status',
      ...rows.map(t =>
        `${t.id},${t.market},${t.type},${t.size},${t.priceInr.toFixed(0)},${t.totalInr.toFixed(0)},${t.totalEth},${t.time},${t.status}`
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'trading_history.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const statusConfig = {
    confirmed: { label: 'Confirmed', color: colors.status.confirmed },
    pending: { label: 'Pending', color: colors.status.pending },
    failed: { label: 'Failed', color: colors.status.failed },
    amm: { label: 'AMM Swap', color: colors.status.processing },
  };

  const columns = useMemo(() => [
    Column({ key: 'id', header: 'TXN ID', width: '80px', minWidth: 72 }),
    Column({ key: 'market', header: 'PROJECT', width: '1fr', minWidth: 180 }),
    Column({ key: 'type', header: 'TYPE', width: '60px', minWidth: 48 }),
    Column({ key: 'size', header: 'SIZE', width: '60px', minWidth: 48, align: 'right' }),
    Column({ key: 'priceInr', header: 'PRICE (₹)', width: '120px', minWidth: 100, align: 'right' }),
    Column({ key: 'totalInr', header: 'TOTAL (₹)', width: '120px', minWidth: 100, align: 'right' }),
    Column({ key: 'totalEth', header: 'ETH', width: '90px', minWidth: 80, align: 'right' }),
    Column({ key: 'status', header: 'STATUS', width: '100px', minWidth: 90 }),
    Column({ key: 'invoice', header: 'INVOICE', width: '100px', minWidth: 90 }),
  ], []);

  const showInvoiceBtn = (t) => {
    if (!t.hasInvoice) return false;
    if (t.type !== 'Buy') return false;
    if (t.paymentMode === 'eth') return false;
    if (t.buyerId && dbUser?.id && t.buyerId !== dbUser.id) return false;
    return true;
  };

  const statCards = [
    { label: 'TOTAL VOLUME', val: fmt(totalVol), sub: 'all transactions', accent: colors.green[500] },
    { label: 'TOTAL BOUGHT', val: fmt(totalBuys), sub: 'credits purchased', accent: colors.green[500] },
    { label: 'TOTAL SOLD', val: fmt(totalSells), sub: 'credits sold', accent: colors.semantic.error },
    { label: 'TOTAL TRADES', val: rows.length, sub: 'transactions', accent: colors.semantic.info },
  ];

  return (
    <PageContainer>
      <PageHeader
        label="TRANSACTION RECORDS"
        title="Trading History"
        subtitle={`Showing ${currentEntries.length} of ${filtered.length} transactions${search || filterType !== 'all' || filterStatus !== 'all' ? ` (filtered from ${rows.length})` : ''}`}
        actions={
          <Button variant="secondary" onClick={handleExport} disabled={isLoading?.trades}>
            Export CSV
          </Button>
        }
      />

      <StatGrid columns={4}>
        {statCards.map(({ label, val, sub, accent }) => (
          <StatCard
            key={label}
            label={label}
            value={isLoading?.trades ? undefined : val}
            subtitle={sub}
            accentColor={accent}
            loading={isLoading?.trades}
          />
        ))}
      </StatGrid>

      <div style={{ background: colors.surface.card, border: `1px solid ${colors.border.default}`, borderRadius: '12px', padding: spacing[5] }}>
        <div style={{ fontSize: typography.fontSizes.xs, color: colors.text.muted, letterSpacing: typography.letterSpacing.widest, fontFamily: typography.fontFamilies.mono, fontWeight: typography.fontWeights.medium, textTransform: 'uppercase', marginBottom: spacing[4] }}>
          ALL TRANSACTIONS
          {rows.length > 0 && <span style={{ color: colors.green[500] + '88', marginLeft: spacing[2] }}>· {rows.length} TOTAL</span>}
        </div>

        <div style={{ display: 'flex', gap: spacing[3], flexWrap: 'wrap', marginBottom: spacing[4], alignItems: 'flex-end' }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <label style={{ display: 'block', fontSize: typography.fontSizes.xs, color: colors.text.muted, letterSpacing: typography.letterSpacing.widest, fontFamily: typography.fontFamilies.mono, fontWeight: typography.fontWeights.medium, textTransform: 'uppercase', marginBottom: spacing[1] }}>
              SEARCH
            </label>
            <Input
              placeholder="TXN ID or project..."
              value={search}
              onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
              disabled={isLoading?.trades}
            />
          </div>
          <div style={{ minWidth: 140 }}>
            <label style={{ display: 'block', fontSize: typography.fontSizes.xs, color: colors.text.muted, letterSpacing: typography.letterSpacing.widest, fontFamily: typography.fontFamilies.mono, fontWeight: typography.fontWeights.medium, textTransform: 'uppercase', marginBottom: spacing[1] }}>
              TYPE
            </label>
            <Select
              value={filterType}
              onChange={e => { setFilterType(e.target.value); setCurrentPage(1); }}
              options={[
                { value: 'all', label: 'All Types' },
                { value: 'buy', label: 'Buy' },
                { value: 'sell', label: 'Sell' },
              ]}
              disabled={isLoading?.trades}
            />
          </div>
          <div style={{ minWidth: 140 }}>
            <label style={{ display: 'block', fontSize: typography.fontSizes.xs, color: colors.text.muted, letterSpacing: typography.letterSpacing.widest, fontFamily: typography.fontFamilies.mono, fontWeight: typography.fontWeights.medium, textTransform: 'uppercase', marginBottom: spacing[1] }}>
              STATUS
            </label>
            <Select
              value={filterStatus}
              onChange={e => { setFilterStatus(e.target.value); setCurrentPage(1); }}
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'confirmed', label: 'Confirmed' },
                { value: 'pending', label: 'Pending' },
                { value: 'failed', label: 'Failed' },
                { value: 'amm', label: 'AMM Swap' },
              ]}
              disabled={isLoading?.trades}
            />
          </div>
        </div>

        <Table
          columns={columns}
          data={currentEntries}
          keyExtractor={(row) => row.id}
          loading={isLoading?.trades}
          emptyMessage={rows.length === 0
            ? 'No trades yet — your transactions will appear here.'
            : 'No transactions match your filters.'}
          onRowClick={(row) => row.txHash && navigate(`/transaction-status?hash=${row.txHash}`)}
          rowStyle={(row) => ({
            background: '#0a0f0c',
          })}
        >
          {(row) => (
            <>
              <span style={{ fontSize: typography.fontSizes.xs, color: colors.text.muted, fontFamily: typography.fontFamilies.mono }}>{row.idShort}</span>
            </>
          )}
          {(row) => (
            <span style={{ color: colors.text.primary }}>{row.market}</span>
          )}
          {(row) => (
            <span style={{
              color: row.type === 'Buy' ? colors.semantic.success : colors.semantic.error,
              fontWeight: typography.fontWeights.semibold,
            }}>
              {row.type}
            </span>
          )}
          {(row) => (
            <span style={{ color: colors.text.primary }}>{row.size}</span>
          )}
          {(row) => (
            <span style={{ color: colors.text.primary }}>{row.priceInr > 0 ? fmt(row.priceInr) : '—'}</span>
          )}
          {(row) => (
            <span style={{ color: colors.text.primary, fontWeight: typography.fontWeights.bold }}>{row.totalInr > 0 ? fmt(row.totalInr) : '—'}</span>
          )}
          {(row) => (
            <span style={{ color: colors.semantic.info + '88', fontSize: typography.fontSizes.sm }}>{row.totalEth > 0 ? fmtEth(row.totalEth) : '—'}</span>
          )}
          {(row) => {
            const sc = statusConfig[row.status.toLowerCase()] || statusConfig.confirmed;
            return (
              <>
                <span style={{
                  fontSize: typography.fontSizes.xs,
                  padding: `${spacing[1]} ${spacing[2]}`,
                  borderRadius: '4px',
                  display: 'inline-block',
                  letterSpacing: typography.letterSpacing.wide,
                  whiteSpace: 'nowrap',
                  background: sc.color.bg,
                  color: sc.color.text,
                  border: `1px solid ${sc.color.border}`,
                }}>
                  {sc.label}
                </span>
                {row.chainStatus && (
                  <a
                    href={row.chainTxHash ? `https://sepolia.etherscan.io/tx/${row.chainTxHash}` : '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    style={{
                      display: 'block',
                      marginTop: spacing[1],
                      fontSize: '7px',
                      padding: '2px 5px',
                      borderRadius: '3px',
                      textDecoration: 'none',
                      whiteSpace: 'nowrap',
                      width: 'fit-content',
                      background: row.chainStatus === 'confirmed' ? colors.status.confirmed.bg : colors.status.pending.bg,
                      color: row.chainStatus === 'confirmed' ? colors.status.confirmed.text + '88' : colors.status.pending.text + '88',
                      border: `1px solid ${row.chainStatus === 'confirmed' ? colors.status.confirmed.border : colors.status.pending.border}`,
                    }}
                  >
                    {row.chainStatus === 'confirmed' ? 'ON-CHAIN' : 'LOGGING'}
                  </a>
                )}
              </>
            );
          }}
          {(row) => (
            <span onClick={e => e.stopPropagation()}>
              {showInvoiceBtn(row) ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => tradesAPI.getInvoice(row.id)}
                  title="Download GST Invoice PDF"
                >
                  ↓ GST PDF
                </Button>
              ) : row.type === 'Buy' && row.paymentMode === 'eth' && row.chainTxHash ? (
                <a
                  href={`https://sepolia.etherscan.io/tx/${row.chainTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: spacing[1],
                    padding: `${spacing[1]} ${spacing[2]}`,
                    borderRadius: '4px',
                    fontSize: typography.fontSizes.xs,
                    border: `1px solid ${colors.green[500]}33`,
                    background: colors.green[500] + '15',
                    color: colors.green[500] + '88',
                    cursor: 'pointer',
                    fontFamily: typography.fontFamilies.mono,
                    letterSpacing: typography.letterSpacing.wide,
                    textDecoration: 'none',
                    whiteSpace: 'nowrap',
                  }}
                  title="View on Etherscan"
                >
                  ⛓ ETHERSCAN
                </a>
              ) : row.type === 'Buy' && row.paymentMode !== 'eth' && !row.hasInvoice && row.invoiceGeneratedAt === null ? (
                <span style={{ color: colors.text.muted, fontSize: typography.fontSizes.xs, letterSpacing: typography.letterSpacing.wide }}>
                  generating
                </span>
              ) : row.type === 'Buy' && row.paymentMode !== 'eth' && !row.hasInvoice ? (
                <span style={{ color: colors.semantic.error + '55', fontSize: typography.fontSizes.xs }} title="Invoice unavailable — contact support">
                  unavailable
                </span>
              ) : (
                <span style={{ color: colors.text.muted + '22', fontSize: typography.fontSizes.xs }}>—</span>
              )}
            </span>
          )}
        </Table>

        {totalPages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: spacing[2], marginTop: spacing[5] }}>
            <Button variant="secondary" size="sm" disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)}>
              ← Prev
            </Button>
            {[...Array(totalPages)].map((_, i) => (
              <Button
                key={i}
                variant={currentPage === i + 1 ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setCurrentPage(i + 1)}
              >
                {i + 1}
              </Button>
            ))}
            <Button variant="secondary" size="sm" disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)}>
              Next →
            </Button>
          </div>
        )}

        {rows.length > 0 && (
          <div style={{ marginTop: spacing[4], paddingTop: spacing[3], borderTop: `1px solid ${colors.border.default}22`, fontSize: typography.fontSizes.xs, color: colors.text.muted + '33', textAlign: 'center', letterSpacing: typography.letterSpacing.wide }}>
            Click any row to view on-chain details · GST invoices available for INR/Razorpay purchases
          </div>
        )}
      </div>
    </PageContainer>
  );
};

export default TradingHistory;