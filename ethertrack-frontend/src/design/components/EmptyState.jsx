import React from 'react';
import { colors, spacing, typography, radius } from '../tokens';
import { Button } from './Button';

export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  className = '',
  style = {},
  compact = false,
}) {
  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: compact ? spacing[4] : spacing[8],
        gap: spacing[3],
        ...style,
      }}
      role="status"
    >
      {icon && (
        <div
          style={{
            width: compact ? 48 : 64,
            height: compact ? 48 : 64,
            borderRadius: radius.full,
            background: colors.green[500] + '15',
            border: `1px solid ${colors.green[500]}22`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: compact ? 20 : 28,
          }}
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      {title && (
        <h3
          style={{
            fontSize: compact ? typography.fontSizes.xl : typography.fontSizes['2xl'],
            fontWeight: typography.fontWeights.bold,
            fontFamily: typography.fontFamilies.display,
            color: colors.text.primary,
            margin: 0,
            lineHeight: typography.lineHeights.tight,
          }}
        >
          {title}
        </h3>
      )}
      {description && (
        <p
          style={{
            fontSize: compact ? typography.fontSizes.md : typography.fontSizes.lg,
            color: colors.text.secondary,
            fontFamily: typography.fontFamilies.sans,
            lineHeight: typography.lineHeights.normal,
            margin: 0,
            maxWidth: 400,
          }}
        >
          {description}
        </p>
      )}
      {(action || secondaryAction) && (
        <div
          style={{
            display: 'flex',
            gap: spacing[3],
            marginTop: compact ? spacing[1] : spacing[2],
            flexWrap: 'wrap',
            justifyContent: 'center',
          }}
        >
          {action && <Button {...action} size={compact ? 'sm' : 'md'} />}
          {secondaryAction && <Button {...secondaryAction} variant="secondary" size={compact ? 'sm' : 'md'} />}
        </div>
      )}
    </div>
  );
}

export const EmptyStatePresets = {
  noData: (onAction) => ({
    icon: '📭',
    title: 'No data yet',
    description: 'Get started by adding your first item.',
    action: { label: 'Add item', onClick: onAction, variant: 'primary' },
  }),
  noResults: (onClear) => ({
    icon: '🔍',
    title: 'No results found',
    description: 'Try adjusting your filters or search terms.',
    secondaryAction: onClear ? { label: 'Clear filters', onClick: onClear, variant: 'secondary' } : undefined,
  }),
  noTrades: () => ({
    icon: '📊',
    title: 'No trades yet',
    description: 'Your transaction history will appear here once you start trading.',
  }),
  noCredits: (onList) => ({
    icon: '🌿',
    title: 'No credits listed',
    description: 'Be the first to tokenize and list carbon credits on-chain.',
    action: { label: 'List Carbon Credits', onClick: onList, variant: 'primary' },
  }),
  noWallet: (onConnect) => ({
    icon: '🦊',
    title: 'Wallet not connected',
    description: 'Connect MetaMask to view your ETH balance and trade on-chain.',
    action: { label: 'Connect Wallet', onClick: onConnect, variant: 'primary' },
  }),
  noPermissions: () => ({
    icon: '🔐',
    title: 'Access restricted',
    description: 'You don\'t have permission to view this page. Contact your administrator.',
  }),
};