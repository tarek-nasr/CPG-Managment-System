import { useEffect, useState } from 'react';
import { Cpg_cpgsuccesscriteriakpisModel, Cpg_coesService } from '../../../generated';
import { MultiSelectPicker, type PickerOption } from '../../../components/MultiSelectPicker';
import { PicklistSelect } from '../../../components/PicklistSelect';
import { IconPlus, IconTrash, IconTarget } from '../../../components/icons';
import { SectionHeader } from '../../../components/SectionHeader';
import { cpgCoeLinks } from '../../../lib/junctionService';
import { nextKey, type CpgFormState, type KpiFormState } from '../cpgFormTypes';

interface Props {
  value: CpgFormState;
  onChange: (patch: Partial<CpgFormState>) => void;
}

export function SuccessCriteriaSection({ value, onChange }: Props) {
  const [coeOptions, setCoeOptions] = useState<PickerOption[]>([]);

  useEffect(() => {
    Cpg_coesService.getAll({ select: ['cpg_coeid', 'cpg_name'] })
      .then(res => setCoeOptions((res.data ?? []).map(c => ({ id: c.cpg_coeid, label: c.cpg_name }))));
  }, []);

  function addKpi() {
    const kpi: KpiFormState = { key: nextKey('kpi'), name: '' };
    onChange({ kpis: [...value.kpis, kpi] });
  }
  function updateKpi(key: string, patch: Partial<KpiFormState>) {
    onChange({ kpis: value.kpis.map(k => k.key === key ? { ...k, ...patch } : k) });
  }
  function removeKpi(key: string) {
    onChange({ kpis: value.kpis.filter(k => k.key !== key) });
  }

  return (
    <div className="bento accent-amber">
      <SectionHeader icon={<IconTarget />} iconClass="cis-amber" title="Success Criteria & Clinical Outcomes" caption="Define how this CPG's impact will be measured and governed" />

      <div className="form-grid-3">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
          <div className="form-field">
            <label className="field-lbl">Linked to COE</label>
            <div className="pill-toggle">
              <button type="button" className={!value.linkedToCoe ? 'active' : ''} onClick={() => onChange({ linkedToCoe: false })}>No</button>
              <button type="button" className={value.linkedToCoe ? 'active' : ''} onClick={() => onChange({ linkedToCoe: true })}>Yes</button>
            </div>
          </div>
          {value.linkedToCoe && (
            <MultiSelectPicker
              label="COEs"
              options={coeOptions}
              selectedIds={value.coeIds}
              onChange={ids => onChange({ coeIds: ids })}
              configured={cpgCoeLinks.isConfigured}
              placeholder="Search COEs…"
            />
          )}
        </div>
        <div className="form-field">
          <label className="field-lbl">Curation Duration (months)</label>
          <input type="number" className="field-input" value={value.curationDurationMonths ?? ''} onChange={e => onChange({ curationDurationMonths: e.target.value ? Number(e.target.value) : undefined })} />
        </div>
        <div className="form-field">
          <label className="field-lbl">Referral Rules</label>
          <textarea className="field-input" rows={3} value={value.referralRules ?? ''} onChange={e => onChange({ referralRules: e.target.value })} />
        </div>
      </div>

      <div className="section-title" style={{ marginTop: 8 }}>
        CPG Success Criteria KPIs
        {value.kpis.length > 0 && <button className="btn btn-outline btn-sm" style={{ marginLeft: 'auto' }} onClick={addKpi}><IconPlus /> Add KPI</button>}
      </div>
      {value.kpis.length === 0 && (
        <div className="empty-inline">
          <span className="empty-icon"><IconTarget /></span>
          <div className="empty-title">No KPIs defined</div>
          <div className="empty-sub">Add measurable indicators to track this CPG's clinical impact.</div>
          <button className="btn btn-outline btn-sm" onClick={addKpi}><IconPlus /> Add KPI</button>
        </div>
      )}
      {value.kpis.map(kpi => (
        <div className="service-card" key={kpi.key}>
          <div className="service-card-hdr">
            <span className="name">{kpi.name || 'New KPI'}</span>
            <button className="btn btn-ghost btn-sm btn-icon" onClick={() => removeKpi(kpi.key)} title="Delete KPI"><IconTrash /></button>
          </div>
          <div className="form-grid-3">
            <PicklistSelect label="KPI Type" options={Cpg_cpgsuccesscriteriakpisModel.Cpg_cpgsuccesscriteriakpiscpg_kpitype} value={kpi.kpiType} onChange={kpiType => updateKpi(kpi.key, { kpiType })} />
            <div className="form-field">
              <label className="field-lbl">KPI Name</label>
              <input className="field-input" value={kpi.name} onChange={e => updateKpi(kpi.key, { name: e.target.value })} />
            </div>
            <PicklistSelect label="Unit/Formula" options={Cpg_cpgsuccesscriteriakpisModel.Cpg_cpgsuccesscriteriakpiscpg_unitformula} value={kpi.unitFormula} onChange={unitFormula => updateKpi(kpi.key, { unitFormula })} />
            <PicklistSelect label="Benchmark Source" options={Cpg_cpgsuccesscriteriakpisModel.Cpg_cpgsuccesscriteriakpiscpg_benchmarksource} value={kpi.benchmarkSource} onChange={benchmarkSource => updateKpi(kpi.key, { benchmarkSource })} />
          </div>
          <div className="form-grid-2">
            <div className="form-field">
              <label className="field-lbl">KPI Definition</label>
              <textarea className="field-input" rows={2} value={kpi.definition ?? ''} onChange={e => updateKpi(kpi.key, { definition: e.target.value })} />
            </div>
            <div className="form-field">
              <label className="field-lbl">Expected COE Impact</label>
              <textarea className="field-input" rows={2} value={kpi.expectedCoeImpact ?? ''} onChange={e => updateKpi(kpi.key, { expectedCoeImpact: e.target.value })} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
