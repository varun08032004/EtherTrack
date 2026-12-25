import React from 'react';
import { colors, spacing, layout } from '../tokens';

export function PageContainer({ children, className = '', style = {} }) {
  return (
    <div
      className={className}
      style={{
        minHeight: '100vh',
        background: colors.bg.primary,
        fontFamily: 'Inter, Syne, system-ui, sans-serif',
        color: colors.text.primary,
        paddingTop: layout.headerHeight,
        paddingLeft: layout.sidePadding,
        paddingRight: layout.sidePadding,
        paddingBottom: spacing[8],
        maxWidth: layout.maxWidth,
        margin: '0 auto',
        boxSizing: 'border-box',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function PageContent({ children, className = '', style = {} }) {
  return (
    <div
      className={className}
      style={{
        maxWidth: layout.maxWidth,
        margin: '0 auto',
        paddingTop: spacing[4],
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Section({ children, className = '', style = {}, ...props }) {
  return (
    <section
      className={className}
      style={{
        marginBottom: spacing[6],
        ...style,
      }}
      {...props}
    >
      {children}
    </section>
  );
}