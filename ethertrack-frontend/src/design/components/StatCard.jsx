import React from 'react';
import { colors, spacing, typography, radius, transitions } from '../tokens';

export function StatCard({
  label,
  value,
  subtitle,
  trend,
  trendLabel,
  accentColor,
  loading = false,
  className = '',
  style = {},
  onClick,
}) {
  const accent = accentColor || colors.green[500];

  return (
    <div
      className={className}
      style={{
        background: colors.surface.card,
        border: `1px solid ${colors.border.default}`,
        borderRadius: radius.xxl,
        padding: spacing[5],
        position: 'relative',
        overflow: 'hidden',
        transition: `border-color ${transitions.normal}, box-shadow ${transitions.normal}`,
        cursor: onClick ? 'pointer' : 'default',
        ...style,
      }}
      onClick={onClick}
      onMouseEnter={(e) => onClick && (e.currentTarget.style.borderColor = accent)}
      onMouseLeave={(e) => onClick && (e.currentTarget.style.borderColor = colors.border.default)}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => onClick && (e.key === 'Enter' || e.key === ' ') && onClick()}
    >
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 2,
          background: `linear-gradient(90deg, ${accent}22, ${accent})`,
          borderRadius: `${radius.xxl} ${radius.xxl} 0 0`,
        }}
      />
      <div style={{ fontSize: typography.fontSizes.xs, color: colors.text.muted, letterSpacing: typography.letterSpacing.widest, fontFamily: typography.fontFamilies.mono, fontWeight: typography.fontWeights.medium, textTransform: 'uppercase', marginBottom: spacing[2] }}>
        {label}
      </div>
      <div style={{ fontSize: typography.fontSizes['4xl'], fontWeight: typography.fontWeights.extrabold, fontFamily: typography.fontFamilies.display, lineHeight: typography.lineHeights.tight, color: loading ? colors.text.muted : colors.text.primary, marginBottom: spacing[1] }}>
        {loading ? (
          <div style={{ width: 100, height: 28, background: 'linear-gradient(90deg, #0f2a1a 25%, #0d2e1f 50%, #0f2a1a 75%)', backgroundSize: '200% 100%', animation: 'shimmer 1.5s infinite', borderRadius: radius.sm }} />
        ) : (
          value
        )}
      </div>
      {(subtitle || trend !== undefined) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
          {subtitle && (
            <span style={{ fontSize: typography.fontSizes.sm, color: colors.text.secondary, fontFamily: typography.fontFamilies.sans }}>
              {subtitle}
            </span>
          )}
          {trend !== undefined && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: typography.fontSizes.sm,
                fontWeight: typography.fontWeights.semibold,
                fontFamily: typography.fontFamilies.sans,
                color: trend >= 0 ? colors.semantic.success : colors.semantic.error,
              }}
            >
              {trend >= 0 ? '▲' : '▼'} {Math.abs(trend).toFixed(1)}%
              {trendLabel && <span style={{ fontWeight: typography.fontWeights.normal, opacity: 0.8 }}>{trendLabel}</span>}
            </span>
          )}
        </div>
      )}
      <style jsx>{`
        @keyframes shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
    </div>
  );
}

export function StatGrid({ children, className = '', style = {}, columns = 4 }) {
  return (
    <div
      className={className}
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, 1fr)`,
        gap: spacing[3],
        ...style,
      }}
    >
      {children}
    </div>
  );
}