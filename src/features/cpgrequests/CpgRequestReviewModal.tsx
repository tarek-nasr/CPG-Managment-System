import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../../components/Modal';
import { PicklistSelect } from '../../components/PicklistSelect';
import { Spinner, ButtonContent } from '../../components/Spinner';
import {
  Cpg_cpgrequestsModel, Cpg_cpgrequestsService, Crd04_specialtiesesService, SystemusersService,
  Cpg_icd10diagnosisesService, Cpg_coesService, Opd_servicesService, Opd_ksaservicesesService,
} from '../../generated';
import type { Cpg_cpgrequests } from '../../generated/models/Cpg_cpgrequestsModel';
import { useToast } from '../../lib/toast';
import { formatDate } from '../../lib/dataverseHelpers';
import { pickLabel } from '../../lib/optionLabels';
import { REGION_EGY, REGION_KSA, REQUEST_STATUS_PENDING } from '../cpgs/cpgFormTypes';
import { cpgRequestEgyServices, cpgRequestKsaServices, cpgRequestIcd10Links, cpgRequestCoeLinks } from '../../lib/junctionService';

interface Props {
  requestId: string;
  onClose: () => void;
  onChanged: () => void;
}

function Field({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div className="form-field">
      <label className="field-lbl">{label}</label>
      <div style={{ fontSize: 12, color: 'var(--text-body)' }}>{value === undefined || value === null || value === '' ? '—' : value}</div>
    </div>
  );
}

export function CpgRequestReviewModal({ requestId, onClose, onChanged }: Props) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [request, setRequest] = useState<Cpg_cpgrequests | null>(null);
  const [specialtyName, setSpecialtyName] = useState<string | undefined>(undefined);
  const [physicianName, setPhysicianName] = useState<string | undefined>(undefined);
  const [suggestedServiceNames, setSuggestedServiceNames] = useState<string[]>([]);
  const [icd10Names, setIcd10Names] = useState<string[]>([]);
  const [coeNames, setCoeNames] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [status, setStatus] = useState<number | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await Cpg_cpgrequestsService.get(requestId, {
        select: [
          'cpg_cpgrequestid', 'cpg_name', 'cpg_reasonforrequest', 'cpg_clinicalgovernancecomment',
          '_cpg_physicianname_value', '_cpg_specialty_value',
          'cpg_doctorlevel', 'cpg_region', 'cpg_linkedtocoe',
          'cpg_requeststatus', 'createdon',
        ],
      });
      if (cancelled || !res.data) { setLoading(false); return; }
      const data = res.data;
      setRequest(data);
      setComment(data.cpg_clinicalgovernancecomment ?? '');
      setStatus(data.cpg_requeststatus ?? REQUEST_STATUS_PENDING);

      const suggestedRelation = data.cpg_region === REGION_EGY ? cpgRequestEgyServices : data.cpg_region === REGION_KSA ? cpgRequestKsaServices : undefined;

      const [specialtyRes, physicianRes, suggestedIds, icd10Ids, coeIds] = await Promise.all([
        data._cpg_specialty_value
          ? Crd04_specialtiesesService.get(data._cpg_specialty_value, { select: ['crd04_specialtiesid', 'crd04_title'] })
          : Promise.resolve(null),
        data._cpg_physicianname_value
          ? SystemusersService.get(data._cpg_physicianname_value, { select: ['systemuserid', 'fullname'] })
          : Promise.resolve(null),
        suggestedRelation?.getForParent(requestId) ?? Promise.resolve([]),
        cpgRequestIcd10Links.getForParent(requestId),
        cpgRequestCoeLinks.getForParent(requestId),
      ]);
      if (cancelled) return;
      setSpecialtyName(specialtyRes?.data?.crd04_title);
      setPhysicianName(physicianRes?.data?.fullname);

      const [suggestedAll, icd10All, coesAll] = await Promise.all([
        suggestedIds.length
          ? (data.cpg_region === REGION_EGY
            ? Opd_servicesService.getAll({ select: ['opd_serviceid', 'opd_name'] }).then(r => (r.data ?? []).map(s => ({ id: s.opd_serviceid, label: s.opd_name })))
            : Opd_ksaservicesesService.getAll({ select: ['opd_ksaservicesid', 'opd_newcolumn', 'opd_servicename'] }).then(r => (r.data ?? []).map(s => ({ id: s.opd_ksaservicesid, label: s.opd_servicename || s.opd_newcolumn }))))
          : Promise.resolve([]),
        icd10Ids.length ? Cpg_icd10diagnosisesService.getAll({ select: ['cpg_icd10diagnosisid', 'cpg_diagnosisname'] }).then(r => r.data ?? []) : Promise.resolve([]),
        coeIds.length ? Cpg_coesService.getAll({ select: ['cpg_coeid', 'cpg_name'] }).then(r => r.data ?? []) : Promise.resolve([]),
      ]);
      if (cancelled) return;
      setSuggestedServiceNames(suggestedAll.filter(s => suggestedIds.includes(s.id)).map(s => s.label));
      setIcd10Names(icd10All.filter(d => icd10Ids.includes(d.cpg_icd10diagnosisid)).map(d => d.cpg_diagnosisname));
      setCoeNames(coesAll.filter(c => coeIds.includes(c.cpg_coeid)).map(c => c.cpg_name));
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [requestId]);

  async function persist() {
    const res = await Cpg_cpgrequestsService.update(requestId, {
      cpg_clinicalgovernancecomment: comment,
      cpg_requeststatus: status,
    } as never);
    if (!res.success) throw new Error(res.error?.message ?? 'Failed to update request');
  }

  async function handleSaveChanges() {
    setSaving(true);
    try {
      await persist();
      toast('Changes saved', request?.cpg_name, 'success');
      onChanged();
      onClose();
    } catch (e) {
      toast('Failed to save changes', e instanceof Error ? e.message : undefined, 'alert');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateCpg() {
    setSaving(true);
    try {
      await persist();
      onChanged();
      navigate('/cpgs/new', {
        state: {
          region: request?.cpg_region,
          specialtyId: request?._cpg_specialty_value,
          specialtyName,
        },
      });
    } catch (e) {
      toast('Failed to save changes', e instanceof Error ? e.message : undefined, 'alert');
      setSaving(false);
    }
  }

  return (
    <Modal
      title={request?.cpg_name ?? 'CPG Request'}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn btn-outline" disabled={saving} onClick={onClose}>Cancel</button>
          <button className="btn btn-success" disabled={saving || loading} onClick={handleCreateCpg}><ButtonContent loading={saving}>Create CPG</ButtonContent></button>
          <button className="btn btn-primary" disabled={saving || loading} onClick={handleSaveChanges}><ButtonContent loading={saving}>Save Changes</ButtonContent></button>
        </>
      }
    >
      {loading || !request ? (
        <div className="loading-row"><Spinner inline /> Loading…</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-grid-3">
            <Field label="Physician" value={physicianName} />
            <Field label="Specialty" value={specialtyName} />
            <Field label="Doctor Level" value={pickLabel(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_doctorlevel, request.cpg_doctorlevel)} />
            <Field label="Region" value={pickLabel(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_region, request.cpg_region)} />
            <Field label="Linked to COE" value={request.cpg_linkedtocoe ? 'Yes' : 'No'} />
            <Field label="Created On" value={formatDate(request.createdon)} />
          </div>
          <Field label="Reason for Request" value={request.cpg_reasonforrequest} />
          <Field label="Suggested Services / Procedures" value={suggestedServiceNames.length ? suggestedServiceNames.join(', ') : undefined} />
          <Field label="ICD-10 Code Diagnosis" value={icd10Names.length ? icd10Names.join(', ') : undefined} />
          {request.cpg_linkedtocoe && <Field label="COE Name" value={coeNames.length ? coeNames.join(', ') : undefined} />}

          <div className="bento">
            <div className="section-title">Clinical Governance Review</div>
            <div className="form-grid-2">
              <div className="form-field">
                <label className="field-lbl">Clinical Governance Comment</label>
                <textarea className="field-input" rows={3} value={comment} onChange={e => setComment(e.target.value)} />
              </div>
              <PicklistSelect label="Request Status" options={Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_requeststatus} value={status} onChange={setStatus} />
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
