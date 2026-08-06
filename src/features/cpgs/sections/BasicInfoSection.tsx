import { useEffect, useState } from 'react';
import { Cpg_cpgsModel, Cpg_icd10diagnosisesService, Crd04_specialtiesesService, Cpg_subspecialtiesesService } from '../../../generated';
import type { Cpg_subspecialtieses } from '../../../generated/models/Cpg_subspecialtiesesModel';
import { SearchableSelect } from '../../../components/SearchableSelect';
import { MultiSelectPicker, type PickerOption } from '../../../components/MultiSelectPicker';
import { PicklistSelect, PicklistCheckboxGroup } from '../../../components/PicklistSelect';
import { SectionHeader } from '../../../components/SectionHeader';
import { IconInfo } from '../../../components/icons';
import { cpgIcd10Links, cpgComprehensiveCare } from '../../../lib/junctionService';
import type { CpgFormState } from '../cpgFormTypes';

interface Props {
  value: CpgFormState;
  onChange: (patch: Partial<CpgFormState>) => void;
}

export function BasicInfoSection({ value, onChange }: Props) {
  const [subspecialties, setSubspecialties] = useState<Cpg_subspecialtieses[]>([]);
  const [icd10Options, setIcd10Options] = useState<PickerOption[]>([]);
  const [specialtyOptions, setSpecialtyOptions] = useState<PickerOption[]>([]);

  useEffect(() => {
    Cpg_subspecialtiesesService.getAll({ select: ['cpg_subspecialtiesid', 'cpg_name', '_cpg_specialty_value'] })
      .then(res => setSubspecialties(res.data ?? []));
    Cpg_icd10diagnosisesService.getAll({ select: ['cpg_icd10diagnosisid', 'cpg_diagnosisname', 'sickleav_icd10code'] })
      .then(res => setIcd10Options((res.data ?? []).map(d => ({ id: d.cpg_icd10diagnosisid, label: d.cpg_diagnosisname, sublabel: d.sickleav_icd10code }))));
    Crd04_specialtiesesService.getAll({ select: ['crd04_specialtiesid', 'crd04_title'] })
      .then(res => setSpecialtyOptions((res.data ?? []).map(s => ({ id: s.crd04_specialtiesid, label: s.crd04_title }))));
  }, []);

  // Resolve the Specialty display name client-side (from the fetched specialties reference
  // list) whenever the subspecialty selection changes, or whenever a specialtyId arrives
  // from an existing record (edit mode) without a name attached yet.
  useEffect(() => {
    if (!value.specialtyId) return;
    if (value.specialtyName) return;
    const match = specialtyOptions.find(s => s.id === value.specialtyId);
    if (match) onChange({ specialtyName: match.label });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.specialtyId, value.specialtyName, specialtyOptions]);

  function onSubspecialtyChange(id: string | undefined) {
    const sub = subspecialties.find(s => s.cpg_subspecialtiesid === id);
    const specialtyId = sub?._cpg_specialty_value;
    const specialtyName = specialtyOptions.find(s => s.id === specialtyId)?.label;
    onChange({ subspecialtyId: id, specialtyId, specialtyName });
  }

  return (
    <div className="bento accent-gold">
      <SectionHeader icon={<IconInfo />} iconClass="cis-gold" title="Basic Information" caption="Core identification, classification, and diagnosis coding for this CPG" />
      <div className="form-grid-3">
        <PicklistSelect label="Region" required options={Cpg_cpgsModel.Cpg_cpgscpg_region} value={value.region} onChange={region => onChange({ region })} />
        <div className="form-field">
          <label className="field-lbl">CPG Name *</label>
          <input className="field-input" value={value.cpgName} onChange={e => onChange({ cpgName: e.target.value })} placeholder="e.g. Type 2 Diabetes Management" />
        </div>
        <PicklistSelect label="Diagnosis Type" options={Cpg_cpgsModel.Cpg_cpgscpg_diagnosistype} value={value.diagnosisType} onChange={diagnosisType => onChange({ diagnosisType })} />
        <PicklistSelect label="Objective Type" options={Cpg_cpgsModel.Cpg_cpgscpg_objectivetype} value={value.objectiveType} onChange={objectiveType => onChange({ objectiveType })} />
        <SearchableSelect
          label="Subspecialty"
          options={subspecialties.map(s => ({ id: s.cpg_subspecialtiesid, label: s.cpg_name, sublabel: specialtyOptions.find(o => o.id === s._cpg_specialty_value)?.label }))}
          value={value.subspecialtyId}
          onChange={onSubspecialtyChange}
        />
        <div className="form-field">
          <label className="field-lbl">Specialty</label>
          <input className="field-input" disabled value={value.specialtyName ?? ''} placeholder="Derived from Subspecialty" />
        </div>
        <div className="form-field">
          <label className="field-lbl">Duration</label>
          <input type="number" className="field-input" value={value.duration ?? ''} onChange={e => onChange({ duration: e.target.value ? Number(e.target.value) : undefined })} />
        </div>
        <PicklistSelect label="Duration Unit" options={Cpg_cpgsModel.Cpg_cpgscpg_durationunit} value={value.durationUnit} onChange={durationUnit => onChange({ durationUnit })} />
        <PicklistCheckboxGroup
          label="Visit Classification"
          options={Cpg_cpgsModel.Cpg_cpgscpg_visitclassification}
          values={value.visitClassification}
          onChange={visitClassification => onChange({ visitClassification })}
        />
      </div>

      <div className="form-grid-2">
        <MultiSelectPicker
          label="ICD-10 Code Diagnosis"
          options={icd10Options}
          selectedIds={value.icd10Ids}
          onChange={ids => onChange({ icd10Ids: ids })}
          configured={cpgIcd10Links.isConfigured}
          placeholder="Search diagnosis or ICD-10 code…"
        />

        <MultiSelectPicker
          label="Comprehensive Care (Specialties)"
          options={specialtyOptions}
          selectedIds={value.comprehensiveCareIds}
          onChange={ids => onChange({ comprehensiveCareIds: ids })}
          configured={cpgComprehensiveCare.isConfigured}
          placeholder="Search specialties…"
        />
      </div>
    </div>
  );
}
