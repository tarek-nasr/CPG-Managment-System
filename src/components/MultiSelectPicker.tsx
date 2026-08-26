import { useMemo, useState } from 'react';

export interface PickerOption {
  id: string;
  label: string;
  sublabel?: string;
  details?: { title?: string; email?: string; businessUnit?: string };
}

interface MultiSelectPickerProps {
  label?: string;
  options: PickerOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  configured?: boolean;
  placeholder?: string;
}

export function MultiSelectPicker({ label, options, selectedIds, onChange, configured = true, placeholder }: MultiSelectPickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const selected = useMemo(() => options.filter(o => selectedIds.includes(o.id)), [options, selectedIds]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options
      .filter(o => !selectedIds.includes(o.id))
      .filter(o => !q || (o.label ?? '').toLowerCase().includes(q) || (o.sublabel ?? '').toLowerCase().includes(q))
      .slice(0, 30);
  }, [options, selectedIds, query]);

  function add(id: string) {
    onChange([...selectedIds, id]);
    setQuery('');
  }
  function remove(id: string) {
    onChange(selectedIds.filter(x => x !== id));
  }

  return (
    <div className="form-field">
      {label && <label className="field-lbl">{label}</label>}
      <div className="chip-multiselect">
        {selected.length > 0 && (
          <div className="chip-list">
            {selected.map(s => (
              <span className="chip" key={s.id}>
                {s.label}
                <button type="button" onClick={() => remove(s.id)} aria-label={`Remove ${s.label}`}>×</button>
              </span>
            ))}
          </div>
        )}
        <input
          className="chip-search-input"
          placeholder={placeholder ?? 'Search…'}
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        />
        {open && (
          <div className="chip-options">
            {filtered.length === 0 && <div className="chip-empty">No matches</div>}
            {filtered.map(o => (
              <div key={o.id} className="chip-option" onMouseDown={() => add(o.id)}>
                {o.label}{o.sublabel ? <span style={{ color: 'var(--dim)' }}> · {o.sublabel}</span> : null}
              </div>
            ))}
          </div>
        )}
      </div>
      {!configured && (
        <div className="hint-box warn">This relationship's Dataverse table isn't set up yet — selections here won't be saved until it is (see build plan Stage 0).</div>
      )}
    </div>
  );
}
