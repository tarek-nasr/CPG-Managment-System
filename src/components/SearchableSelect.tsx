import { useMemo, useRef, useState } from 'react';
import type { PickerOption } from './MultiSelectPicker';

const DROPDOWN_MAX_HEIGHT = 220;
const MAX_VISIBLE_OPTIONS = 200;

interface SearchableSelectProps {
  label?: string;
  options: PickerOption[];
  value?: string;
  onChange: (id: string | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  /** When provided, called (debounced) with the typed query so the caller can fetch matches
   *  from the server instead of relying solely on the pre-loaded `options` list. */
  onQueryChange?: (query: string) => void;
  /** Label to show for the current `value` when it isn't present in `options` (e.g. remote search
   *  results don't include the previously-selected record). */
  selectedLabelOverride?: string;
}

export function SearchableSelect({ label, options, value, onChange, placeholder, disabled, required, onQueryChange, selectedLabelOverride }: SearchableSelectProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [detailsFor, setDetailsFor] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const selectedLabel = useMemo(() => options.find(o => o.id === value)?.label ?? selectedLabelOverride ?? '', [options, value, selectedLabelOverride]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, MAX_VISIBLE_OPTIONS);
    return options.filter(o => (o.label ?? '').toLowerCase().includes(q) || (o.sublabel ?? '').toLowerCase().includes(q)).slice(0, MAX_VISIBLE_OPTIONS);
  }, [options, query]);

  function openDropdown() {
    // Cancel a pending close from a just-fired blur, otherwise a quick re-click opens and then
    // immediately snaps shut.
    clearTimeout(closeTimer.current);
    if (open) return;
    setQuery('');
    const spaceBelow = inputRef.current ? window.innerHeight - inputRef.current.getBoundingClientRect().bottom : Infinity;
    setOpenUpward(spaceBelow < DROPDOWN_MAX_HEIGHT + 16);
    setOpen(true);
  }

  function select(id: string | undefined) {
    onChange(id);
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  }

  return (
    <div className="form-field">
      {label && <label className="field-lbl">{label}{required && ' *'}</label>}
      <div className="select-wrap">
        <input
          ref={inputRef}
          className="field-input"
          disabled={disabled}
          placeholder={placeholder ?? 'Search…'}
          value={open ? query : selectedLabel}
          onFocus={openDropdown}
          onClick={openDropdown}
          onBlur={() => { closeTimer.current = setTimeout(() => setOpen(false), 150); }}
          onChange={(e) => { setQuery(e.target.value); onQueryChange?.(e.target.value); }}
        />
        {open && !disabled && (
          <div
            className="chip-options"
            style={{
              position: 'absolute', background: '#fff', width: '100%', zIndex: 60,
              border: '1px solid var(--border)', borderRadius: 'var(--r-md)', boxShadow: 'var(--shadow-md)',
              ...(openUpward ? { bottom: 'calc(100% + 4px)', top: 'auto' } : {}),
            }}
            // Keep focus on the input for any press inside the list (row padding, gaps, scrollbar),
            // so a near-miss doesn't blur the input and close the list without selecting.
            onMouseDown={(e) => e.preventDefault()}
          >
            {value && (
              <div className="chip-option" style={{ color: 'var(--danger)' }} onMouseDown={() => select(undefined)}>Clear selection</div>
            )}
            {filtered.length === 0 && <div className="chip-empty">No matches</div>}
            {filtered.map(o => (
              <div key={o.id} className="chip-option" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', position: 'relative' }} onMouseDown={() => select(o.id)}>
                <span style={{ flex: 1, cursor: 'pointer', lineHeight: 1.3 }}>
                  <div>{o.label}</div>
                  {o.sublabel && <div style={{ color: 'var(--dim)', fontSize: '0.82em' }}>{o.sublabel}</div>}
                </span>
                {o.details && (
                  <span
                    role="button"
                    aria-label={`Show details for ${o.label}`}
                    title="Show details"
                    style={{ cursor: 'pointer', color: 'var(--dim)', padding: '0 4px' }}
                    onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); setDetailsFor(prev => prev === o.id ? null : o.id); }}
                  >
                    ⓘ
                  </span>
                )}
                {o.details && detailsFor === o.id && (
                  <div
                    className="chip-option-details"
                    style={{
                      position: 'absolute', top: '100%', right: 0, zIndex: 6, minWidth: '220px',
                      background: '#fff', border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                      boxShadow: 'var(--shadow-md)', padding: '8px 10px', fontSize: '0.85em', color: 'var(--text)',
                    }}
                    onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                  >
                    {o.details.title && <div><strong>Title:</strong> {o.details.title}</div>}
                    {o.details.email && <div><strong>Email:</strong> {o.details.email}</div>}
                    {o.details.businessUnit && <div><strong>Business Unit:</strong> {o.details.businessUnit}</div>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
