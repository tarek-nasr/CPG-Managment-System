import { useEffect, useRef, useState } from 'react';
import { Modal } from '../../components/Modal';
import { SearchableSelect } from '../../components/SearchableSelect';
import { PicklistSelect } from '../../components/PicklistSelect';
import { Spinner, ButtonContent } from '../../components/Spinner';
import type { PickerOption } from '../../components/MultiSelectPicker';
import { Cpg_cpgapproversModel, Cpg_cpgapproversService, Crd04_specialtiesesService, SystemusersService } from '../../generated';
import { useToast } from '../../lib/toast';
import { pickLabel } from '../../lib/optionLabels';

interface Props {
  cpgRegion?: number;
  cpgSpecialty?: string;
  onClose: () => void;
  onConfirm: (approverId: string) => void;
}

export function SelectApproverModal({ cpgRegion, cpgSpecialty, onClose, onConfirm }: Props) {
  const { toast } = useToast();
  const [mode, setMode] = useState<'select' | 'create'>('select');
  const [loadingReference, setLoadingReference] = useState(true);
  const [saving, setSaving] = useState(false);

  // Select-existing mode
  const [approverOptions, setApproverOptions] = useState<PickerOption[]>([]);
  const [selectedApproverId, setSelectedApproverId] = useState<string | undefined>(undefined);
  const [approverDetails, setApproverDetails] = useState<Record<string, { approverName?: string; delegateName?: string; specialtyName?: string; regionName?: string }>>({});

  // Create-new mode
  const [region, setRegion] = useState<number | undefined>(cpgRegion);
  const [approverUserId, setApproverUserId] = useState<string | undefined>(undefined);
  const [delegateUserId, setDelegateUserId] = useState<string | undefined>(undefined);
  const [specialtyId, setSpecialtyId] = useState<string | undefined>(undefined);
  const [approverUserOptions, setApproverUserOptions] = useState<PickerOption[]>([]);
  const [delegateUserOptions, setDelegateUserOptions] = useState<PickerOption[]>([]);
  // Persists id -> name for every user we've ever seen, independent of whatever the current
  // search results happen to contain, so a stale id (e.g. loaded before a rename) still resolves.
  const [userNameById, setUserNameById] = useState<Record<string, string>>({});
  const [specialtyOptions, setSpecialtyOptions] = useState<PickerOption[]>([]);
  const approverSearchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const delegateSearchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    setLoadingReference(true);
    (async () => {
      const [specialtiesRes, usersRes, approversRes] = await Promise.all([
        Crd04_specialtiesesService.getAll({
          select: ['crd04_specialtiesid', 'crd04_title'],
          filter: "Microsoft.Dynamics.CRM.ContainValues(PropertyName='cr18c_tag',PropertyValues=['129990002'])",
          orderBy: ['crd04_title asc'],
        }),
        SystemusersService.getAll({ select: ['systemuserid', 'fullname'], filter: 'isdisabled eq false', top: 300 }),
        // NOTE: the "*name" companion fields (cpg_regionname, cpg_approvernamename, ...) cannot be
        // selected in this environment — the request throws. Select raw values/lookup ids instead
        // and resolve display labels client-side (see optionLabels.ts and the maps below).
        Cpg_cpgapproversService.getAll({
          select: ['cpg_cpgapproverid', 'cpg_name', 'cpg_region', '_cpg_approvername_value', '_cpg_delegate_value', '_cpg_specialty_value'],
          filter: 'statecode eq 0',
          top: 200,
        }),
      ]);

      const specialtyList = specialtiesRes.data ?? [];
      const specialtyMap = new Map(specialtyList.map(s => [s.crd04_specialtiesid, s.crd04_title]));
      setSpecialtyOptions(specialtyList.map(s => ({ id: s.crd04_specialtiesid, label: s.crd04_title })));

      const userList = (usersRes.data ?? []).filter(u => u.fullname);
      const userMap = new Map(userList.map(u => [u.systemuserid, u.fullname!]));
      const userOpts = userList.map(u => ({ id: u.systemuserid, label: u.fullname! }));
      setApproverUserOptions(userOpts);
      setDelegateUserOptions(userOpts);
      setUserNameById(prev => ({ ...prev, ...Object.fromEntries(userMap) }));

      const approvers = approversRes.data ?? [];
      const missingUserIds = [...new Set(approvers.flatMap(a => [a._cpg_approvername_value, a._cpg_delegate_value]))]
        .filter((id): id is string => !!id && !userMap.has(id));
      if (missingUserIds.length > 0) {
        const filter = missingUserIds.map(id => `systemuserid eq ${id}`).join(' or ');
        const res = await SystemusersService.getAll({ select: ['systemuserid', 'fullname'], filter });
        for (const u of res.data ?? []) if (u.fullname) userMap.set(u.systemuserid, u.fullname);
        setUserNameById(prev => ({ ...prev, ...Object.fromEntries(userMap) }));
      }

      setApproverOptions(approvers.map(a => {
        const regionName = pickLabel(Cpg_cpgapproversModel.Cpg_cpgapproverscpg_region, a.cpg_region);
        const approverName = a._cpg_approvername_value ? userMap.get(a._cpg_approvername_value) : undefined;
        const specialtyName = a._cpg_specialty_value ? specialtyMap.get(a._cpg_specialty_value) : undefined;
        return {
          id: a.cpg_cpgapproverid,
          label: a.cpg_name,
          sublabel: [approverName, specialtyName, regionName].filter(Boolean).join(' · '),
        };
      }));
      setApproverDetails(Object.fromEntries(approvers.map(a => [a.cpg_cpgapproverid, {
        approverName: a._cpg_approvername_value ? userMap.get(a._cpg_approvername_value) : undefined,
        delegateName: a._cpg_delegate_value ? userMap.get(a._cpg_delegate_value) : undefined,
        specialtyName: a._cpg_specialty_value ? specialtyMap.get(a._cpg_specialty_value) : undefined,
        regionName: pickLabel(Cpg_cpgapproversModel.Cpg_cpgapproverscpg_region, a.cpg_region),
      }])));

      // Pre-select the approver matching the CPG's region + specialty, if one exists.
      // The dropdown stays editable so the user can still pick a different approver.
      if (cpgRegion !== undefined && cpgSpecialty) {
        const match = approvers.find(a => a.cpg_region === cpgRegion && a._cpg_specialty_value === cpgSpecialty);
        if (match) setSelectedApproverId(match.cpg_cpgapproverid);
      }
    })()
      .catch(err => console.error('Failed to load approver reference data', err))
      .finally(() => setLoadingReference(false));
  }, []);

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
      }).then(res => {
        const found = (res.data ?? []).filter(u => u.fullname);
        setOptions(found.map(u => ({ id: u.systemuserid, label: u.fullname! })));
        setUserNameById(prev => ({ ...prev, ...Object.fromEntries(found.map(u => [u.systemuserid, u.fullname!])) }));
      }).catch(err => console.error('User search failed', err));
    }, 300);
  }

  async function handleConfirm() {
    if (mode === 'select') {
      if (!selectedApproverId) {
        toast('Select an approver', undefined, 'alert');
        return;
      }
      onConfirm(selectedApproverId);
      return;
    }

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
      const res = await Cpg_cpgapproversService.create(payload as never);
      if (!res.success || !res.data) throw new Error(res.error?.message ?? 'Failed to create approver');
      toast('Approver created', undefined, 'success');
      onConfirm(res.data.cpg_cpgapproverid);
    } catch (e) {
      toast('Failed to create approver', e instanceof Error ? e.message : undefined, 'alert');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Select Approver"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn btn-outline" disabled={saving} onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={saving || loadingReference} onClick={handleConfirm}>
            <ButtonContent loading={saving}>Confirm &amp; Submit for Approval</ButtonContent>
          </button>
        </>
      }
    >
      {loadingReference ? (
        <div className="loading-row"><Spinner inline /> Loading…</div>
      ) : (
        <>
          <div className="form-field">
            <label className="field-lbl">Approver</label>
            <div className="pill-toggle">
              <button type="button" className={mode === 'select' ? 'active' : ''} onClick={() => setMode('select')}>Select Existing</button>
              <button type="button" className={mode === 'create' ? 'active' : ''} onClick={() => setMode('create')}>Create New</button>
            </div>
          </div>

          {mode === 'select' ? (
            <>
              <SearchableSelect
                label="Approver"
                options={approverOptions}
                value={selectedApproverId}
                onChange={setSelectedApproverId}
                placeholder="Search approvers…"
                required
              />
              {approverOptions.length === 0 && (
                <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--dim)' }}>
                  No CPG Approvers exist yet. Use "Create New" above, or add one from the CPG Approvers page in the sidebar.
                </p>
              )}
              <div className="form-grid-2">
                <div className="form-field">
                  <label className="field-lbl">Approver Name</label>
                  <input className="field-input" value={(selectedApproverId && approverDetails[selectedApproverId]?.approverName) ?? ''} disabled />
                </div>
                <div className="form-field">
                  <label className="field-lbl">Delegate</label>
                  <input className="field-input" value={(selectedApproverId && approverDetails[selectedApproverId]?.delegateName) ?? ''} disabled />
                </div>
                <div className="form-field">
                  <label className="field-lbl">Specialty</label>
                  <input className="field-input" value={(selectedApproverId && approverDetails[selectedApproverId]?.specialtyName) ?? ''} disabled />
                </div>
                <div className="form-field">
                  <label className="field-lbl">Region</label>
                  <input className="field-input" value={(selectedApproverId && approverDetails[selectedApproverId]?.regionName) ?? ''} disabled />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="form-grid-2">
                <SearchableSelect
                  label="Approver Name"
                  options={approverUserOptions}
                  value={approverUserId}
                  onChange={setApproverUserId}
                  onQueryChange={(q) => searchUsers(q, approverSearchTimer, setApproverUserOptions)}
                  placeholder="Search users…"
                  selectedLabelOverride={approverUserId ? userNameById[approverUserId] : undefined}
                  required
                />
                <SearchableSelect
                  label="Delegate"
                  options={delegateUserOptions}
                  value={delegateUserId}
                  onChange={setDelegateUserId}
                  onQueryChange={(q) => searchUsers(q, delegateSearchTimer, setDelegateUserOptions)}
                  placeholder="Search users…"
                  selectedLabelOverride={delegateUserId ? userNameById[delegateUserId] : undefined}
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
            </>
          )}
        </>
      )}
    </Modal>
  );
}
