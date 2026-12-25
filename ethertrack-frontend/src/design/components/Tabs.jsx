import React from 'react';
import { colors, spacing, typography, radius, transitions } from '../tokens';

export function Tabs({
  tabs,
  activeTab,
  onChange,
  variant = 'default',
  className = '',
  style = {},
}) {
  const isPill = variant === 'pill';
  const isUnderline = variant === 'underline';

  return (
    <div
      className={className}
      style={{
        ...style,
      }}
      role="tablist"
      aria-label="Tabs"
    >
      <div
        style={{
          display: 'flex',
          gap: isPill ? spacing[1] : spacing[1],
          borderBottom: isUnderline ? `1px solid ${colors.border.default}` : 'none',
          paddingBottom: isUnderline ? 0 : undefined,
          marginBottom: isUnderline ? spacing[4] : undefined,
          flexWrap: 'wrap',
        }}
      >
        {tabs.map((tab, index) => {
          const isActive = tab.key === activeTab;
          const isDisabled = tab.disabled;

          let tabStyle;
          if (isPill) {
            tabStyle = {
              padding: `${spacing[2]} ${spacing[4]}`,
              borderRadius: radius.full,
              border: `1px solid ${isActive ? colors.green[500] : colors.border.default}`,
              background: isActive ? colors.green[500] + '15' : 'transparent',
              color: isActive ? colors.green[500] : colors.text.secondary,
              fontWeight: isActive ? typography.fontWeights.semibold : typography.fontWeights.normal,
            };
          } else if (isUnderline) {
            tabStyle = {
              padding: `${spacing[2]} ${spacing[1]}`,
              borderBottom: `2px solid ${isActive ? colors.green[500] : 'transparent'}`,
              color: isActive ? colors.text.primary : colors.text.secondary,
              fontWeight: isActive ? typography.fontWeights.semibold : typography.fontWeights.normal,
              background: 'transparent',
            };
          } else {
            tabStyle = {
              padding: `${spacing[2]} ${spacing[3]}`,
              borderRadius: radius.md,
              border: `1px solid ${isActive ? colors.green[500] : colors.border.default}`,
              background: isActive ? colors.green[500] + '15' : 'transparent',
              color: isActive ? colors.green[500] : colors.text.secondary,
              fontWeight: isActive ? typography.fontWeights.semibold : typography.fontWeights.normal,
            };
          }

          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={isActive}
              aria-controls={`${tab.key}-panel`}
              id={`${tab.key}-tab`}
              disabled={isDisabled}
              onClick={() => !isDisabled && onChange?.(tab.key)}
              style={{
                ...tabStyle,
                fontFamily: typography.fontFamilies.mono,
                fontSize: typography.fontSizes.base,
                letterSpacing: typography.letterSpacing.wide,
                cursor: isDisabled ? 'not-allowed' : 'pointer',
                transition: `all ${transitions.fast}`,
                opacity: isDisabled ? 0.4 : 1,
                whiteSpace: 'nowrap',
              }}
            >
              {tab.icon && <span style={{ marginRight: spacing[1], display: 'inline-flex' }}>{tab.icon}</span>}
              {tab.label}
              {tab.badge !== undefined && (
                <span
                  style={{
                    marginLeft: spacing[1],
                    padding: `${spacing[0.5]} ${spacing[1]}`,
                    borderRadius: radius.full,
                    fontSize: typography.fontSizes.xs,
                    fontWeight: typography.fontWeights.bold,
                    background: isActive ? colors.green[500] : colors.surface.tertiary,
                    color: isActive ? colors.text.inverse : colors.text.muted,
                  }}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TabPanels({ tabs, activeTab, children, className = '', style = {} }) {
  return (
    <div className={className} style={style}>
      {tabs.map((tab) => (
        <div
          key={`${tab.key}-panel`}
          role="tabpanel"
          id={`${tab.key}-panel`}
          aria-labelledby={`${tab.key}-tab`}
          hidden={tab.key !== activeTab}
          style={{
            display: tab.key === activeTab ? 'block' : 'none',
            animation: 'fadeIn 0.2s ease',
          }}
        >
          {typeof children === 'function' ? children(tab.key) : children}
        </div>
      ))}
      <style jsx>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}