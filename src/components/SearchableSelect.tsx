import { useMemo, useState } from 'react';
import type { PickerOption } from './MultiSelectPicker';

interface SearchableSelectProps {
  label?: string;
  options: PickerOption[];
  value?: string;
  onChange: (id: string | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
}

export function SearchableSelect({ label, options, value, onChange, placeholder, disabled, required }: SearchableSelectProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const selectedLabel = useMemo(() => options.find(o => o.id === value)?.label ?? '', [options, value]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 30);
    return options.filter(o => (o.label ?? '').toLowerCase().includes(q) || (o.sublabel ?? '').toLowerCase().includes(q)).slice(0, 30);
  }, [options, query]);

  return (
    <div className="form-field">
      {label && <label className="field-lbl">{label}{required && ' *'}</label>}
      <div className="select-wrap">
        <input
          className="field-input"
          disabled={disabled}
          placeholder={placeholder ?? 'Search…'}
          value={open ? query : selectedLabel}
          onFocus={() => { setQuery(''); setOpen(true); }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => setQuery(e.target.value)}
        />
        {open && !disabled && (
          <div className="chip-options" style={{ position: 'absolute', background: '#fff', width: '100%', zIndex: 5, border: '1px solid var(--border)', borderRadius: 'var(--r-md)', boxShadow: 'var(--shadow-md)' }}>
            {value && (
              <div className="chip-option" style={{ color: 'var(--danger)' }} onMouseDown={() => { onChange(undefined); setQuery(''); }}>Clear selection</div>
            )}
            {filtered.length === 0 && <div className="chip-empty">No matches</div>}
            {filtered.map(o => (
              <div key={o.id} className="chip-option" onMouseDown={() => { onChange(o.id); setQuery(''); }}>
                {o.label}{o.sublabel ? <span style={{ color: 'var(--dim)' }}> · {o.sublabel}</span> : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
