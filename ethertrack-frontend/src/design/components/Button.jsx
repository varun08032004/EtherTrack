import React from 'react';
import { colors, spacing, typography, radius, transitions } from '../tokens';

const baseStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: spacing[2],
  fontFamily: typography.fontFamilies.mono,
  fontSize: typography.fontSizes.base,
  fontWeight: typography.fontWeights.medium,
  letterSpacing: typography.letterSpacing.wide,
  borderRadius: radius.md,
  padding: `${spacing[2]} ${spacing[4]}`,
  border: 'none',
  cursor: 'pointer',
  transition: `all ${transitions.fast}`,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  fullWidth = false,
  onClick,
  className = '',
  style = {},
  type = 'button',
  'aria-label': ariaLabel,
  ...props
}) {
  const sizeStyles = {
    sm: { padding: `${spacing[1]} ${spacing[3]}`, fontSize: typography.fontSizes.sm },
    md: { padding: `${spacing[2]} ${spacing[4]}`, fontSize: typography.fontSizes.base },
    lg: { padding: `${spacing[3]} ${spacing[5]}`, fontSize: typography.fontSizes.lg },
  };

  const variantStyles = {
    primary: {
      background: colors.green[500],
      color: colors.text.inverse,
      border: `1px solid ${colors.green[500]}`,
    },
    secondary: {
      background: colors.surface.tertiary,
      color: colors.text.primary,
      border: `1px solid ${colors.border.default}`,
    },
    ghost: {
      background: 'transparent',
      color: colors.text.secondary,
      border: `1px solid ${colors.border.subtle}`,
    },
    danger: {
      background: colors.semantic.error,
      color: colors.text.inverse,
      border: `1px solid ${colors.semantic.error}`,
    },
    outline: {
      background: 'transparent',
      color: colors.green[500],
      border: `1px solid ${colors.green[500]}`,
    },
  };

  const hoverStyles = {
    primary: { background: colors.green[600], borderColor: colors.green[600] },
    secondary: { background: colors.surface.cardHover, borderColor: colors.border.focus },
    ghost: { background: colors.surface.cardHover, color: colors.text.primary, borderColor: colors.border.focus },
    danger: { background: '#dc2626', borderColor: '#dc2626' },
    outline: { background: colors.green[500] + '15', borderColor: colors.green[500] },
  };

  const combinedStyle = {
    ...baseStyle,
    ...sizeStyles[size],
    ...variantStyles[variant],
    ...(disabled && { opacity: 0.4, cursor: 'not-allowed' }),
    ...(fullWidth && { width: '100%' }),
    ...style,
  };

  const handleMouseEnter = (e) => {
    if (!disabled) Object.assign(e.currentTarget.style, hoverStyles[variant]);
  };
  const handleMouseLeave = (e) => {
    if (!disabled) Object.assign(e.currentTarget.style, variantStyles[variant]);
  };
  const handleFocus = (e) => {
    e.currentTarget.style.boxShadow = '0 0 0 2px #22c55e55, 0 0 0 4px #060a07';
  };
  const handleBlur = (e) => {
    e.currentTarget.style.boxShadow = 'none';
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      aria-label={ariaLabel}
      aria-disabled={disabled || loading}
      aria-busy={loading}
      className={className}
      style={combinedStyle}
      {...props}
    >
      {loading && (
        <span
          style={{
            width: 14,
            height: 14,
            border: '2px solid currentColor',
            borderRightColor: 'transparent',
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
            marginRight: spacing[1],
          }}
        />
      )}
      {children}
      <style jsx>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </button>
  );
}

export function ButtonGroup({ children, className = '', style = {} }) {
  return (
    <div
      className={className}
      style={{
        display: 'inline-flex',
        gap: spacing[2],
        ...style,
      }}
    >
      {children}
    </div>
  );
}