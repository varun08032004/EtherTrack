import React, { useRef, useEffect, useState } from 'react';
import { colors, spacing, typography, radius, shadows, transitions } from '../tokens';

export function AvatarDropdown({
  user,
  onLogout,
  onProfile,
  onSettings,
  className = '',
  style = {},
}) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target) &&
          buttonRef.current && !buttonRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const initials = user?.full_name
    ? user.full_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : user?.email?.[0]?.toUpperCase() || 'U';

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        display: 'inline-flex',
        ...style,
      }}
    >
      <button
        ref={buttonRef}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="User menu"
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.full,
          border: `1px solid ${colors.border.default}`,
          background: colors.surface.tertiary,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          transition: `all ${transitions.fast}`,
          overflow: 'hidden',
          padding: 0,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = colors.border.focus;
          e.currentTarget.style.background = colors.surface.cardHover;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = colors.border.default;
          e.currentTarget.style.background = colors.surface.tertiary;
        }}
      >
        {user?.avatar_url ? (
          <img
            src={user.avatar_url}
            alt=""
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              borderRadius: radius.full,
            }}
          />
        ) : (
          <span
            style={{
              fontFamily: typography.fontFamilies.mono,
              fontSize: typography.fontSizes.sm,
              fontWeight: typography.fontWeights.bold,
              color: colors.green[500],
              letterSpacing: typography.letterSpacing.normal,
            }}
          >
            {initials}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={dropdownRef}
          role="menu"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            minWidth: 240,
            background: colors.bg.elevated,
            border: `1px solid ${colors.border.default}`,
            borderRadius: radius.xl,
            boxShadow: shadows.xl,
            padding: spacing[2],
            zIndex: 200,
            animation: 'dropIn 0.15s ease',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: spacing[3],
              padding: `${spacing[3]} ${spacing[3]}`,
              borderBottom: `1px solid ${colors.border.default}`,
              margin: `calc(-${spacing[2]}) calc(-${spacing[2]}) 0`,
              borderRadius: `${radius.xl} ${radius.xl} 0 0`,
              background: colors.surface.tertiary,
            }}
          >
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.full,
                background: colors.green[500] + '15',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: colors.green[500],
                fontFamily: typography.fontFamilies.mono,
                fontSize: typography.fontSizes.md,
                fontWeight: typography.fontWeights.bold,
              }}
            >
              {user?.avatar_url ? '' : initials}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{
                fontSize: typography.fontSizes.md,
                fontWeight: typography.fontWeights.semibold,
                color: colors.text.primary,
                fontFamily: typography.fontFamilies.sans,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}>
                {user?.full_name || 'User'}
              </div>
              <div style={{
                fontSize: typography.fontSizes.sm,
                color: colors.text.muted,
                fontFamily: typography.fontFamilies.sans,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}>
                {user?.email}
              </div>
            </div>
          </div>

          <div style={{ padding: spacing[1] }}>
            {onProfile && (
              <button
                role="menuitem"
                onClick={() => { onProfile(); setOpen(false); }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: spacing[3],
                  padding: `${spacing[2]} ${spacing[3]}`,
                  borderRadius: radius.md,
                  border: 'none',
                  background: 'transparent',
                  color: colors.text.secondary,
                  fontFamily: typography.fontFamilies.sans,
                  fontSize: typography.fontSizes.md,
                  fontWeight: typography.fontWeights.normal,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: `all ${transitions.fast}`,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = colors.surface.cardHover;
                  e.currentTarget.style.color = colors.text.primary;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = colors.text.secondary;
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                  <circle cx="12" cy="7" r="4"/>
                </svg>
                Profile
              </button>
            )}
            {onSettings && (
              <button
                role="menuitem"
                onClick={() => { onSettings(); setOpen(false); }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: spacing[3],
                  padding: `${spacing[2]} ${spacing[3]}`,
                  borderRadius: radius.md,
                  border: 'none',
                  background: 'transparent',
                  color: colors.text.secondary,
                  fontFamily: typography.fontFamilies.sans,
                  fontSize: typography.fontSizes.md,
                  fontWeight: typography.fontWeights.normal,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: `all ${transitions.fast}`,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = colors.surface.cardHover;
                  e.currentTarget.style.color = colors.text.primary;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = colors.text.secondary;
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
                  <circle cx="12" cy="12" r="3"/>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                </svg>
                Settings
              </button>
            )}
          </div>

          <div style={{
            borderTop: `1px solid ${colors.border.default}`,
            marginTop: spacing[1],
            paddingTop: spacing[1],
          }}>
            <button
              role="menuitem"
              onClick={() => { onLogout?.(); setOpen(false); }}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: spacing[3],
                padding: `${spacing[2]} ${spacing[3]}`,
                borderRadius: radius.md,
                border: 'none',
                background: 'transparent',
                color: colors.semantic.error + '88',
                fontFamily: typography.fontFamilies.sans,
                fontSize: typography.fontSizes.md,
                fontWeight: typography.fontWeights.normal,
                cursor: 'pointer',
                textAlign: 'left',
                transition: `all ${transitions.fast}`,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = colors.semantic.error + '15';
                e.currentTarget.style.color = colors.semantic.error;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = colors.semantic.error + '88';
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                <polyline points="16 17 21 12 16 7"/>
                <line x1="21" y1="12" x2="9" y2="12"/>
              </svg>
              Logout
            </button>
          </div>
        </div>
      )}

      <style jsx>{`
        @keyframes dropIn {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}