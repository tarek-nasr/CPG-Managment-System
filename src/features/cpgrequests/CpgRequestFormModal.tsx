import { useEffect, useRef, useState } from 'react';
import { Modal } from '../../components/Modal';
import { SearchableSelect } from '../../components/SearchableSelect';
import { PicklistSelect } from '../../components/PicklistSelect';
import { MultiSelectPicker, type PickerOption } from '../../components/MultiSelectPicker';
import { Spinner, ButtonContent } from '../../components/Spinner';
import {
  Cpg_cpgrequestsModel, Cpg_cpgrequestsService, Crd04_specialtiesesService,
  Cpg_icd10diagnosisesService, Cpg_coesService, Opd_servicesService, Opd_ksaservicesesService,
  SystemusersService, BusinessunitsService,
} from '../../generated';
import { REGION_EGY, REGION_KSA, REQUEST_STATUS_PENDING } from '../cpgs/cpgFormTypes';
import { cpgRequestEgyServices, cpgRequestKsaServices, cpgRequestIcd10Links, cpgRequestCoeLinks } from '../../lib/junctionService';
import { useToast } from '../../lib/toast';
import type { CpgRequestFormState } from './cpgRequestFormTypes';

interface Props {
  initial: CpgRequestFormState;
  onClose: () => void;
  onSaved: () => void;
}

export function CpgRequestFormModal({ initial, onClose, onSaved }: Props) {
  const { toast } = useToast();
  const [form, setForm] = useState<CpgRequestFormState>(initial);
  const [saving, setSaving] = useState(false);
  const [specialtyOptions, setSpecialtyOptions] = useState<PickerOption[]>([]);
  const [icd10Options, setIcd10Options] = useState<PickerOption[]>([]);
  const [coeOptions, setCoeOptions] = useState<PickerOption[]>([]);
  const [serviceOptions, setServiceOptions] = useState<PickerOption[]>([]);
  const [physicianOptions, setPhysicianOptions] = useState<PickerOption[]>([]);
  const [selectedPhysicianLabel, setSelectedPhysicianLabel] = useState<string | undefined>(undefined);
  const [loadingReference, setLoadingReference] = useState(true);
  const [loadingServices, setLoadingServices] = useState(false);
  const isFirstRegionRun = useRef(true);
  const physicianSearchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const businessUnitNameCache = useRef<Map<string, string>>(new Map());

  async function resolveBusinessUnitNames(ids: string[]): Promise<Map<string, string>> {
    const cache = businessUnitNameCache.current;
    const missing = [...new Set(ids)].filter(id => id && !cache.has(id));
    if (missing.length > 0) {
      const filter = missing.map(id => `businessunitid eq ${id}`).join(' or ');
      try {
        const res = await BusinessunitsService.getAll({ select: ['businessunitid', 'name'], filter });
        for (const bu of res.data ?? []) {
          if (bu.businessunitid && bu.name) cache.set(bu.businessunitid, bu.name);
        }
      } catch (err) {
        console.error('Failed to resolve business unit names', err);
      }
    }
    return cache;
  }

  async function toPhysicianOptions(users: { systemuserid: string; fullname?: string; jobtitle?: string; title?: string; internalemailaddress?: string; _businessunitid_value?: string }[]): Promise<PickerOption[]> {
    const buIds = users.map(u => u._businessunitid_value).filter((id): id is string => !!id);
    const buNames = await resolveBusinessUnitNames(buIds);
    return users.filter(u => u.fullname).map(u => {
      const businessUnit = u._businessunitid_value ? buNames.get(u._businessunitid_value) : undefined;
      return {
        id: u.systemuserid,
        label: u.fullname!,
        sublabel: businessUnit,
        details: { title: u.jobtitle || u.title, email: u.internalemailaddress, businessUnit },
      };
    });
  }

  const physicianSelectFields = ['systemuserid', 'fullname', 'jobtitle', 'title', 'internalemailaddress', '_businessunitid_value'];

  function searchPhysicians(query: string) {
    if (physicianSearchTimer.current) clearTimeout(physicianSearchTimer.current);
    const q = query.trim();
    if (!q) return;
    physicianSearchTimer.current = setTimeout(() => {
      const escaped = q.replace(/'/g, "''");
      SystemusersService.getAll({
        select: physicianSelectFields,
        filter: `isdisabled eq false and contains(fullname,'${escaped}')`,
        top: 50,
      }).then(res => toPhysicianOptions(res.data ?? [])).then(setPhysicianOptions)
        .catch(err => console.error('Physician search failed', err));
    }, 300);
  }

  function patch(p: Partial<CpgRequestFormState>) {
    setForm(prev => ({ ...prev, ...p }));
  }

  useEffect(() => {
    setLoadingReference(true);
    Promise.all([
      Crd04_specialtiesesService.getAll({
        select: ['crd04_specialtiesid', 'crd04_title'],
        filter: "Microsoft.Dynamics.CRM.ContainValues(PropertyName='cr18c_tag',PropertyValues=['129990002'])",
        orderBy: ['crd04_title asc'],
      })
        .then(res => setSpecialtyOptions((res.data ?? []).map(s => ({ id: s.crd04_specialtiesid, label: s.crd04_title })))),
      Cpg_icd10diagnosisesService.getAll({ select: ['cpg_icd10diagnosisid', 'cpg_diagnosisname', 'sickleav_icd10code'] })
        .then(res => setIcd10Options((res.data ?? []).map(d => ({ id: d.cpg_icd10diagnosisid, label: d.cpg_diagnosisname, sublabel: d.sickleav_icd10code })))),
      Cpg_coesService.getAll({ select: ['cpg_coeid', 'cpg_name'] })
        .then(res => setCoeOptions((res.data ?? []).map(c => ({ id: c.cpg_coeid, label: c.cpg_name })))),
      SystemusersService.getAll({ select: physicianSelectFields, filter: 'isdisabled eq false', top: 300 })
        .then(res => toPhysicianOptions(res.data ?? [])).then(setPhysicianOptions)
        .catch(err => console.error('Failed to load physicians', err)),
    ]).finally(() => setLoadingReference(false));
  }, []);

  // Ensure the currently-selected physician's name is shown even if they aren't among the
  // default preloaded 300 (large orgs can have far more system users than that).
  useEffect(() => {
    if (!initial.physicianId) return;
    SystemusersService.get(initial.physicianId, { select: ['systemuserid', 'fullname'] })
      .then(res => setSelectedPhysicianLabel(res.data?.fullname));
  }, [initial.physicianId]);

  useEffect(() => {
    // Skip resetting the selection on the very first run (initial mount when editing an
    // existing request) — only clear it when the user actually changes Region afterwards.
    const shouldResetSelection = !isFirstRegionRun.current;
    isFirstRegionRun.current = false;

    setLoadingServices(true);
    const request = form.region === REGION_EGY
      ? Opd_servicesService.getAll({ select: ['opd_serviceid', 'opd_name'], top: 500 })
        .then(res => setServiceOptions((res.data ?? []).map(s => ({ id: s.opd_serviceid, label: s.opd_name }))))
      : form.region === REGION_KSA
        ? Opd_ksaservicesesService.getAll({ select: ['opd_ksaservicesid', 'opd_newcolumn', 'opd_servicename'], top: 500 })
          .then(res => setServiceOptions((res.data ?? []).map(s => ({ id: s.opd_ksaservicesid, label: s.opd_servicename || s.opd_newcolumn }))))
        : Promise.resolve(setServiceOptions([]));

    request.finally(() => setLoadingServices(false));
    if (shouldResetSelection) patch({ suggestedServiceIds: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.region]);

  async function save() {
    const specialtyName = specialtyOptions.find(s => s.id === form.specialtyId)?.label ?? 'General';
    const name = form.name || `${specialtyName} CPG Request ${new Date().toLocaleDateString()}`;
    setSaving(true);
    try {
      const payload = {
        cpg_name: name,
        cpg_doctorlevel: form.doctorLevel,
        cpg_region: form.region,
        cpg_reasonforrequest: form.reasonForRequest,
        cpg_linkedtocoe: form.linkedToCoe,
        ...(form.specialtyId ? { 'cpg_Specialty@odata.bind': `/crd04_specialtieses(${form.specialtyId})` } : {}),
        ...(form.physicianId ? { 'cpg_PhysicianName@odata.bind': `/systemusers(${form.physicianId})` } : {}),
      };
      let requestId = form.id;
      if (requestId) {
        const res = await Cpg_cpgrequestsService.update(requestId, payload as never);
        if (!res.success) throw new Error(res.error?.message ?? 'Failed to update request');
      } else {
        const res = await Cpg_cpgrequestsService.create({ ...payload, cpg_requeststatus: REQUEST_STATUS_PENDING } as never);
        if (!res.success || !res.data) throw new Error(res.error?.message ?? 'Failed to create request');
        requestId = res.data.cpg_cpgrequestid;
      }

      const suggestedRelation = form.region === REGION_EGY ? cpgRequestEgyServices : form.region === REGION_KSA ? cpgRequestKsaServices : undefined;
      await Promise.all([
        suggestedRelation?.sync(requestId, form.suggestedServiceIds),
        cpgRequestIcd10Links.sync(requestId, form.icd10Ids),
        cpgRequestCoeLinks.sync(requestId, form.coeIds),
      ]);

      toast(form.id ? 'CPG Request updated' : 'CPG Request created', name, 'success');
      onSaved();
    } catch (e) {
      toast('Failed to save CPG Request', e instanceof Error ? e.message : undefined, 'alert');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={form.id ? 'Edit CPG Request' : 'New CPG Request'}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn btn-outline" disabled={saving} onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={saving || loadingReference} onClick={save}>
            <ButtonContent loading={saving}>{form.id ? 'Save Changes' : 'Submit Request'}</ButtonContent>
          </button>
        </>
      }
    >
      {loadingReference ? (
        <div className="loading-row"><Spinner inline /> Loading…</div>
      ) : (
      <>
      <div className="form-grid-2">
        <SearchableSelect
          label="Physician Name"
          options={physicianOptions}
          value={form.physicianId}
          onChange={physicianId => patch({ physicianId })}
          onQueryChange={searchPhysicians}
          selectedLabelOverride={selectedPhysicianLabel}
          placeholder="Search physicians…"
        />
        <SearchableSelect label="Specialty" options={specialtyOptions} value={form.specialtyId} onChange={specialtyId => patch({ specialtyId })} />
        <PicklistSelect label="Doctor Level" options={Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_doctorlevel} value={form.doctorLevel} onChange={doctorLevel => patch({ doctorLevel })} />
        <PicklistSelect label="Region" options={Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_region} value={form.region} onChange={region => patch({ region })} />
      </div>
      <div className="form-field">
        <label className="field-lbl">Reason for Request</label>
        <textarea className="field-input" rows={3} value={form.reasonForRequest ?? ''} onChange={e => patch({ reasonForRequest: e.target.value })} />
      </div>

      <MultiSelectPicker
        label="Suggested Services / Procedures"
        options={serviceOptions}
        selectedIds={form.suggestedServiceIds}
        onChange={ids => patch({ suggestedServiceIds: ids })}
        configured={form.region === REGION_EGY ? cpgRequestEgyServices.isConfigured : form.region === REGION_KSA ? cpgRequestKsaServices.isConfigured : true}
        placeholder={loadingServices ? 'Loading services…' : form.region ? 'Search services…' : 'Select a Region first'}
      />

      <MultiSelectPicker
        label="ICD-10 Code Diagnosis"
        options={icd10Options}
        selectedIds={form.icd10Ids}
        onChange={ids => patch({ icd10Ids: ids })}
        configured={cpgRequestIcd10Links.isConfigured}
        placeholder="Search diagnosis or ICD-10 code…"
      />

      <div className="form-field">
        <label className="field-lbl">Linked to COE</label>
        <div className="pill-toggle">
          <button type="button" className={!form.linkedToCoe ? 'active' : ''} onClick={() => patch({ linkedToCoe: false })}>No</button>
          <button type="button" className={form.linkedToCoe ? 'active' : ''} onClick={() => patch({ linkedToCoe: true })}>Yes</button>
        </div>
      </div>
      {form.linkedToCoe && (
        <MultiSelectPicker
          label="COE Name"
          options={coeOptions}
          selectedIds={form.coeIds}
          onChange={ids => patch({ coeIds: ids })}
          configured={cpgRequestCoeLinks.isConfigured}
          placeholder="Search COEs…"
        />
      )}
      </>
      )}
    </Modal>
  );
}
