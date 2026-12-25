import React from 'react';
import { colors, spacing, typography, radius, transitions } from '../tokens';

const COL_ALIGN = {
  left: 'flex-start',
  center: 'center',
  right: 'flex-end',
};

export function Table({
  columns,
  data,
  keyExtractor,
  onRowClick,
  loading = false,
  emptyMessage = 'No data available',
  loadingRows = 5,
  stickyHeader = true,
  className = '',
  style = {},
  rowClassName,
  rowStyle,
  sortable = false,
  sortBy,
  sortDir,
  onSort,
}) {
  const getKey = keyExtractor || ((row, i) => row.id || i);
  const isSorted = (col) => sortable && sortBy === col.key;

  const HeaderCell = ({ column }) => (
    <div
      style={{
        ...baseCellStyle(column),
        background: colors.surface.tertiary,
        borderBottom: `1px solid ${colors.border.default}`,
        fontSize: typography.fontSizes.xs,
        color: colors.text.muted,
        letterSpacing: typography.letterSpacing.widest,
        fontFamily: typography.fontFamilies.mono,
        fontWeight: typography.fontWeights.medium,
        textTransform: 'uppercase',
        cursor: sortable && column.sortable ? 'pointer' : 'default',
        userSelect: 'none',
        position: stickyHeader ? 'sticky' : 'relative',
        top: 0,
        zIndex: 1,
      }}
      onClick={() => sortable && column.sortable && onSort?.(column.key)}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: spacing[1] }}>
        {column.header}
        {sortable && column.sortable && (
          <span style={{ fontSize: 10, opacity: isSorted(column) ? 1 : 0.4 }}>
            {isSorted(column) ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
          </span>
        )}
      </span>
    </div>
  );

  const Row = ({ row, index }) => {
    const isClickable = !!onRowClick;
    return (
      <div
        role={isClickable ? 'button' : 'row'}
        tabIndex={isClickable ? 0 : undefined}
        onClick={() => onRowClick?.(row)}
        onKeyDown={(e) => isClickable && (e.key === 'Enter' || e.key === ' ') && onRowClick?.(row)}
        style={{
          display: 'grid',
          gridTemplateColumns: columns.map(c => c.width || '1fr').join(' '),
          gap: 0,
          alignItems: 'center',
          padding: `${spacing[3]} ${spacing[3]}`,
          borderBottom: `1px solid ${colors.border.default}22`,
          fontSize: typography.fontSizes.md,
          color: colors.text.primary,
          fontFamily: typography.fontFamilies.sans,
          background: index % 2 === 0 ? 'transparent' : colors.surface.cardHover,
          transition: `background ${transitions.fast}`,
          cursor: isClickable ? 'pointer' : 'default',
          ...rowStyle?.(row),
        }}
        className={rowClassName?.(row)}
        aria-label={column => column.key === 'name' || column.key === 'title' ? row[column.key] : undefined}
      >
        {columns.map((column) => (
          <div
            key={column.key}
            style={{
              ...baseCellStyle(column),
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {column.render ? column.render(row[column.key], row) : row[column.key] ?? '—'}
          </div>
        ))}
      </div>
    );
  };

  const baseCellStyle = (column) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: COL_ALIGN[column.align] || 'flex-start',
    padding: `0 ${spacing[3]}`,
    minWidth: column.minWidth || 0,
    boxSizing: 'border-box',
  });

  if (loading) {
    return (
      <div className={className} style={{ ...style, minHeight: 300 }}>
        <div style={{ display: 'grid', gridTemplateColumns: columns.map(c => c.width || '1fr').join(' '), gap: 0 }}>
          {columns.map((col) => (
            <div key={col.key} style={{ ...baseCellStyle(col), background: colors.surface.tertiary, borderBottom: `1px solid ${colors.border.default}`, padding: `${spacing[3]} ${spacing[3]}` }}>
              <div style={{ fontSize: typography.fontSizes.xs, color: colors.text.muted, letterSpacing: typography.letterSpacing.widest, fontFamily: typography.fontFamilies.mono, fontWeight: typography.fontWeights.medium, textTransform: 'uppercase' }}>
                {col.header}
              </div>
            </div>
          ))}
        </div>
        {[...Array(loadingRows)].map((_, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: columns.map(c => c.width || '1fr').join(' '), gap: 0, borderBottom: `1px solid ${colors.border.default}22` }}>
            {columns.map((col) => (
              <div key={col.key} style={{ ...baseCellStyle(col), padding: `${spacing[3]} ${spacing[3]}` }}>
                <div style={{ height: 14, background: 'linear-gradient(90deg, #0f2a1a 25%, #0d2e1f 50%, #0f2a1a 75%)', backgroundSize: '200% 100%', animation: 'shimmer 1.5s infinite', borderRadius: radius.sm }} />
              </div>
            ))}
          </div>
        ))}
        <style jsx>{`@keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }`}</style>
      </div>
    );
  }

  return (
    <div
      className={className}
      style={{
        background: colors.surface.card,
        border: `1px solid ${colors.border.default}`,
        borderRadius: radius.xl,
        overflow: 'hidden',
        ...style,
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: columns.map(c => c.width || '1fr').join(' '),
          gap: 0,
          overflow: 'hidden',
        }}
      >
        {columns.map((column) => (
          <HeaderCell key={column.key} column={column} />
        ))}
      </div>
      {data.length === 0 ? (
        <div
          style={{
            padding: spacing[8],
            textAlign: 'center',
            color: colors.text.muted,
            fontSize: typography.fontSizes.md,
            fontFamily: typography.fontFamilies.sans,
          }}
        >
          {emptyMessage}
        </div>
      ) : (
        <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          {data.map((row, i) => (
            <Row key={getKey(row, i)} row={row} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

export function Column({ key, header, width, minWidth, align = 'left', sortable = false, render }) {
  return { key, header, width, minWidth, align, sortable, render };
}