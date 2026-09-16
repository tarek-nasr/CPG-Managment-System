import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Cpg_cpgapproversModel, Cpg_cpgapproversService, Crd04_specialtiesesService, SystemusersService } from '../../generated';
import { SearchableSelect } from '../../components/SearchableSelect';
import { PicklistSelect } from '../../components/PicklistSelect';
import { Spinner, ButtonContent } from '../../components/Spinner';
import type { PickerOption } from '../../components/MultiSelectPicker';
import { useToast } from '../../lib/toast';

export function CpgApproverFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  const [region, setRegion] = useState<number | undefined>(undefined);
  const [approverUserId, setApproverUserId] = useState<string | undefined>(undefined);
  const [delegateUserId, setDelegateUserId] = useState<string | undefined>(undefined);
  const [specialtyId, setSpecialtyId] = useState<string | undefined>(undefined);

  const [approverOptions, setApproverOptions] = useState<PickerOption[]>([]);
  const [delegateOptions, setDelegateOptions] = useState<PickerOption[]>([]);
  const [specialtyOptions, setSpecialtyOptions] = useState<PickerOption[]>([]);
  const [selectedApproverLabel, setSelectedApproverLabel] = useState<string | undefined>(undefined);
  const [selectedDelegateLabel, setSelectedDelegateLabel] = useState<string | undefined>(undefined);
  const approverSearchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const delegateSearchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    Promise.all([
      Crd04_specialtiesesService.getAll({
        select: ['crd04_specialtiesid', 'crd04_title'],
        filter: "Microsoft.Dynamics.CRM.ContainValues(PropertyName='cr18c_tag',PropertyValues=['129990002'])",
        orderBy: ['crd04_title asc'],
      })
        .then(res => setSpecialtyOptions((res.data ?? []).map(s => ({ id: s.crd04_specialtiesid, label: s.crd04_title })))),
      SystemusersService.getAll({ select: ['systemuserid', 'fullname'], filter: 'isdisabled eq false', top: 300 })
        .then(res => {
          const opts = (res.data ?? []).filter(u => u.fullname).map(u => ({ id: u.systemuserid, label: u.fullname! }));
          setApproverOptions(opts);
          setDelegateOptions(opts);
        }),
    ]);
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    Cpg_cpgapproversService.get(id, {
      select: ['cpg_cpgapproverid', 'cpg_name', 'cpg_region', '_cpg_approvername_value', '_cpg_delegate_value', '_cpg_specialty_value'],
    }).then(async res => {
      if (cancelled || !res.data) return;
      const rec = res.data;
      setRegion(rec.cpg_region);
      setSpecialtyId(rec._cpg_specialty_value);
      setApproverUserId(rec._cpg_approvername_value);
      setDelegateUserId(rec._cpg_delegate_value);

      const idsToResolve = [rec._cpg_approvername_value, rec._cpg_delegate_value].filter((v): v is string => !!v);
      if (idsToResolve.length > 0) {
        const usersRes = await SystemusersService.getAll({
          select: ['systemuserid', 'fullname'],
          filter: idsToResolve.map(v => `systemuserid eq ${v}`).join(' or '),
        });
        const map = new Map((usersRes.data ?? []).map(u => [u.systemuserid, u.fullname]));
        if (rec._cpg_approvername_value) setSelectedApproverLabel(map.get(rec._cpg_approvername_value));
        if (rec._cpg_delegate_value) setSelectedDelegateLabel(map.get(rec._cpg_delegate_value));
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [id]);

  function searchUsers(query: string, timerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | undefined>, setOptions: (opts: PickerOption[]) => void) {
    if (timerRef.current) clearTimeout(timerRef.current);
    const q = query.trim();
    if (!q) return;
    timerRef.current = setTimeout(() => {
      const escaped = q.replace(/'/g, "''");
      SystemusersService.getAll({
        select: ['systemuserid', 'fullname'],
        filter: `isdisabled eq false and contains(fullname,'${escaped}')`,
        top: 50,
      }).then(res => setOptions((res.data ?? []).filter(u => u.fullname).map(u => ({ id: u.systemuserid, label: u.fullname! }))))
        .catch(err => console.error('User search failed', err));
    }, 300);
  }

  async function save() {
    if (!approverUserId) {
      toast('Approver Name is required', undefined, 'alert');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        cpg_region: region,
        'cpg_ApproverName@odata.bind': `/systemusers(${approverUserId})`,
        ...(delegateUserId ? { 'cpg_Delegate@odata.bind': `/systemusers(${delegateUserId})` } : {}),
        ...(specialtyId ? { 'cpg_Specialty@odata.bind': `/crd04_specialtieses(${specialtyId})` } : {}),
      };
      if (isEdit && id) {
        const res = await Cpg_cpgapproversService.update(id, payload as never);
        if (!res.success) throw new Error(res.error?.message ?? 'Failed to update approver');
        toast('Approver updated', undefined, 'success');
      } else {
        const res = await Cpg_cpgapproversService.create(payload as never);
        if (!res.success) throw new Error(res.error?.message ?? 'Failed to create approver');
        toast('Approver created', undefined, 'success');
      }
      navigate('/cpg-approvers');
    } catch (e) {
      toast('Failed to save approver', e instanceof Error ? e.message : undefined, 'alert');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="loading-row"><Spinner inline /> Loading CPG Approver…</div>;
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{isEdit ? 'Edit CPG Approver' : 'Create CPG Approver'}</h1>
        </div>
      </div>
      <div className="page-body">
        <div className="form-grid-2">
          <SearchableSelect
            label="Approver Name"
            options={approverOptions}
            value={approverUserId}
            onChange={setApproverUserId}
            onQueryChange={(q) => searchUsers(q, approverSearchTimer, setApproverOptions)}
            selectedLabelOverride={selectedApproverLabel}
            placeholder="Search users…"
            required
          />
          <SearchableSelect
            label="Delegate"
            options={delegateOptions}
            value={delegateUserId}
            onChange={setDelegateUserId}
            onQueryChange={(q) => searchUsers(q, delegateSearchTimer, setDelegateOptions)}
            selectedLabelOverride={selectedDelegateLabel}
            placeholder="Search users…"
          />
          <SearchableSelect
            label="Specialty"
            options={specialtyOptions}
            value={specialtyId}
            onChange={setSpecialtyId}
            placeholder="Search specialties…"
          />
          <PicklistSelect
            label="Region"
            options={Cpg_cpgapproversModel.Cpg_cpgapproverscpg_region}
            value={region}
            onChange={setRegion}
          />
        </div>

        <div className="page-form-footer">
          <button className="btn btn-outline" disabled={saving} onClick={() => navigate('/cpg-approvers')}>Cancel</button>
          <button className="btn btn-primary" disabled={saving} onClick={save}>
            <ButtonContent loading={saving}>{isEdit ? 'Save Changes' : 'Create Approver'}</ButtonContent>
          </button>
        </div>
      </div>
    </>
  );
}
