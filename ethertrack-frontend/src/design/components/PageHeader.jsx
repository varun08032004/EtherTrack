import React from 'react';
import { colors, spacing, typography } from '../tokens';

export function PageHeader({
  label,
  title,
  subtitle,
  actions,
  className = '',
  style = {},
}) {
  return (
    <header
      className={className}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: spacing[4],
        marginBottom: spacing[6],
        flexWrap: 'wrap',
        ...style,
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        {label && (
          <div
            style={{
              fontSize: typography.fontSizes.xs,
              color: colors.text.muted,
              letterSpacing: typography.letterSpacing.widest,
              fontFamily: typography.fontFamilies.mono,
              fontWeight: typography.fontWeights.medium,
              textTransform: 'uppercase',
              marginBottom: spacing[1],
            }}
          >
            {label}
          </div>
        )}
        {title && (
          <h1
            style={{
              fontSize: typography.fontSizes['5xl'],
              fontWeight: typography.fontWeights.extrabold,
              fontFamily: typography.fontFamilies.display,
              lineHeight: typography.lineHeights.tight,
              color: colors.text.primary,
              margin: 0,
              marginBottom: spacing[1],
            }}
          >
            {title.split(' ').slice(0, -1).join(' ')}
            {title.split(' ').length > 1 && (
              <span style={{ color: colors.green[500] }}>
                {' ' + title.split(' ').pop()}
              </span>
            )}
          </h1>
        )}
        {subtitle && (
          <p
            style={{
              fontSize: typography.fontSizes.md,
              color: colors.text.secondary,
              fontFamily: typography.fontFamilies.sans,
              fontWeight: typography.fontWeights.normal,
              lineHeight: typography.lineHeights.normal,
              margin: 0,
              maxWidth: 600,
            }}
          >
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: spacing[3],
            flexWrap: 'wrap',
            marginTop: spacing[2],
          }}
        >
          {actions}
        </div>
      )}
    </header>
  );
}