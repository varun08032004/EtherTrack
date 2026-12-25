import React, { useId } from 'react';
import { colors, spacing, typography, radius, transitions } from '../tokens';

const baseInputStyle = {
  width: '100%',
  fontFamily: typography.fontFamilies.mono,
  fontSize: typography.fontSizes.base,
  color: colors.text.primary,
  background: colors.surface.input,
  border: `1px solid ${colors.border.default}`,
  borderRadius: radius.md,
  padding: `${spacing[2]} ${spacing[3]}`,
  outline: 'none',
  transition: `border-color ${transitions.fast}, box-shadow ${transitions.fast}, background ${transitions.fast}`,
  boxSizing: 'border-box',
};

export function Input({
  label,
  error,
  disabled = false,
  required = false,
  fullWidth = true,
  className = '',
  style = {},
  id,
  ...props
}) {
  const generatedId = useId();
  const inputId = id || `input-${generatedId}`;
  const errorId = error ? `${inputId}-error` : undefined;
  const helperId = props.helperText ? `${inputId}-helper` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(' ') || undefined;

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing[1],
        width: fullWidth ? '100%' : 'auto',
        ...style,
      }}
    >
      {label && (
        <label
          htmlFor={inputId}
          style={{
            fontSize: typography.fontSizes.xs,
            color: colors.text.muted,
            letterSpacing: typography.letterSpacing.widest,
            fontFamily: typography.fontFamilies.mono,
            fontWeight: typography.fontWeights.medium,
            textTransform: 'uppercase',
          }}
        >
          {label} {required && <span style={{ color: colors.semantic.error }}>•</span>}
        </label>
      )}
      <input
        id={inputId}
        disabled={disabled}
        required={required}
        aria-invalid={!!error}
        aria-describedby={describedBy}
        aria-required={required}
        style={{
          ...baseInputStyle,
          ...(disabled && { background: colors.surface.disabled, color: colors.text.disabled, cursor: 'not-allowed' }),
          ...(error && { borderColor: colors.border.error }),
        }}
        onFocus={(e) => {
          if (!disabled && !error) e.currentTarget.style.borderColor = colors.border.focus;
        }}
        onBlur={(e) => {
          if (!error) e.currentTarget.style.borderColor = colors.border.default;
        }}
        {...props}
      />
      {error && (
        <span id={errorId} role="alert" style={{ fontSize: typography.fontSizes.xs, color: colors.border.error, fontFamily: typography.fontFamilies.sans }}>
          {error}
        </span>
      )}
      {props.helperText && !error && (
        <span id={helperId} style={{ fontSize: typography.fontSizes.xs, color: colors.text.muted, fontFamily: typography.fontFamilies.sans }}>
          {props.helperText}
        </span>
      )}
    </div>
  );
}

export function Textarea({
  label,
  error,
  disabled = false,
  required = false,
  rows = 4,
  className = '',
  style = {},
  id,
  ...props
}) {
  const generatedId = useId();
  const inputId = id || `textarea-${generatedId}`;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing[1],
        width: '100%',
        ...style,
      }}
    >
      {label && (
        <label
          htmlFor={inputId}
          style={{
            fontSize: typography.fontSizes.xs,
            color: colors.text.muted,
            letterSpacing: typography.letterSpacing.widest,
            fontFamily: typography.fontFamilies.mono,
            fontWeight: typography.fontWeights.medium,
            textTransform: 'uppercase',
          }}
        >
          {label} {required && <span style={{ color: colors.semantic.error }}>•</span>}
        </label>
      )}
      <textarea
        id={inputId}
        disabled={disabled}
        required={required}
        rows={rows}
        aria-invalid={!!error}
        aria-describedby={errorId}
        style={{
          ...baseInputStyle,
          resize: 'vertical',
          minHeight: rows * 24,
          ...(disabled && { background: colors.surface.disabled, color: colors.text.disabled, cursor: 'not-allowed' }),
          ...(error && { borderColor: colors.border.error }),
        }}
        onFocus={(e) => {
          if (!disabled && !error) e.currentTarget.style.borderColor = colors.border.focus;
        }}
        onBlur={(e) => {
          if (!error) e.currentTarget.style.borderColor = colors.border.default;
        }}
        {...props}
      />
      {error && (
        <span id={errorId} role="alert" style={{ fontSize: typography.fontSizes.xs, color: colors.border.error, fontFamily: typography.fontFamilies.sans }}>
          {error}
        </span>
      )}
    </div>
  );
}

export function Select({
  label,
  error,
  disabled = false,
  required = false,
  options = [],
  placeholder,
  className = '',
  style = {},
  id,
  ...props
}) {
  const generatedId = useId();
  const inputId = id || `select-${generatedId}`;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing[1],
        width: '100%',
        ...style,
      }}
    >
      {label && (
        <label
          htmlFor={inputId}
          style={{
            fontSize: typography.fontSizes.xs,
            color: colors.text.muted,
            letterSpacing: typography.letterSpacing.widest,
            fontFamily: typography.fontFamilies.mono,
            fontWeight: typography.fontWeights.medium,
            textTransform: 'uppercase',
          }}
        >
          {label} {required && <span style={{ color: colors.semantic.error }}>•</span>}
        </label>
      )}
      <select
        id={inputId}
        disabled={disabled}
        required={required}
        aria-invalid={!!error}
        aria-describedby={errorId}
        style={{
          ...baseInputStyle,
          appearance: 'none',
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%239cafab' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`,
          backgroundRepeat: 'no-repeat',
          backgroundPosition: 'right 12px center',
          paddingRight: 40,
          ...(disabled && { background: colors.surface.disabled, color: colors.text.disabled, cursor: 'not-allowed' }),
          ...(error && { borderColor: colors.border.error }),
        }}
        onFocus={(e) => {
          if (!disabled && !error) e.currentTarget.style.borderColor = colors.border.focus;
        }}
        onBlur={(e) => {
          if (!error) e.currentTarget.style.borderColor = colors.border.default;
        }}
        {...props}
      >
        {placeholder && <option value="" disabled>{placeholder}</option>}
        {options.map((opt, i) => (
          <option key={opt.value || i} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <span id={errorId} role="alert" style={{ fontSize: typography.fontSizes.xs, color: colors.border.error, fontFamily: typography.fontFamilies.sans }}>
          {error}
        </span>
      )}
    </div>
  );
}

export function InputGroup({ children, className = '', style = {}, inline = false }) {
  return (
    <div
      className={className}
      style={{
        display: inline ? 'flex' : 'flex',
        flexDirection: inline ? 'row' : 'column',
        gap: inline ? spacing[3] : spacing[3],
        alignItems: inline ? 'flex-end' : 'stretch',
        width: '100%',
        ...style,
      }}
    >
      {React.Children.map(children, (child) =>
        React.isValidElement(child) ? React.cloneElement(child, { fullWidth: !inline }) : child
      )}
    </div>
  );
}