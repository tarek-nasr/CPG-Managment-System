interface PicklistSelectProps {
  label?: string;
  options: Record<number, string>;
  value?: number;
  onChange: (value: number | undefined) => void;
  required?: boolean;
  placeholder?: string;
  disabled?: boolean;
}

export function PicklistSelect({ label, options, value, onChange, required, placeholder, disabled }: PicklistSelectProps) {
  return (
    <div className="form-field">
      {label && <label className="field-lbl">{label}{required && ' *'}</label>}
      <select
        className="field-select"
        disabled={disabled}
        value={value ?? ''}
        onChange={e => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
      >
        <option value="">{placeholder ?? 'Select…'}</option>
        {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>
  );
}

interface PicklistCheckboxGroupProps {
  label: string;
  options: Record<number, string>;
  values: number[];
  onChange: (values: number[]) => void;
}

export function PicklistCheckboxGroup({ label, options, values, onChange }: PicklistCheckboxGroupProps) {
  return (
    <div className="form-field">
      <label className="field-lbl">{label}</label>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        {Object.entries(options).map(([key, optLabel]) => {
          const num = Number(key);
          const checked = values.includes(num);
          return (
            <label key={key} className="checkbox-row" style={{ fontSize: 12 }}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onChange(checked ? values.filter(v => v !== num) : [...values, num])}
              />
              {optLabel}
            </label>
          );
        })}
      </div>
    </div>
  );
}
