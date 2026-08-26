import type { ReactNode } from 'react';

interface SpinnerProps {
  size?: number;
  inline?: boolean;
}

export function Spinner({ size = 14, inline }: SpinnerProps) {
  return (
    <span
      className={inline ? 'spinner spinner-inline' : 'spinner'}
      style={{ width: size, height: size }}
      aria-label="Loading"
    />
  );
}

interface ButtonSpinnerProps {
  loading?: boolean;
  /** Leading icon shown when not loading — swapped for the spinner (not stacked alongside it) while loading, so the button's width doesn't jump. */
  icon?: ReactNode;
  children: ReactNode;
}

/** Wraps button label text, swapping in a spinner while `loading` is true. */
export function ButtonContent({ loading, icon, children }: ButtonSpinnerProps) {
  return (
    <>
      {loading ? <Spinner size={12} inline /> : icon}
      {children}
    </>
  );
}

export function LoadingRow({ colSpan, label = 'Loading…' }: { colSpan: number; label?: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="loading-row">
        <Spinner inline /> {label}
      </td>
    </tr>
  );
}
