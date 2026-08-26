import { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import { Spinner, ButtonContent } from '../../components/Spinner';
import { Cpg_cpgsService, Cpg_cpgapproversService, Cpg_cpgsModel, SystemusersService } from '../../generated';
import { pickLabel } from '../../lib/optionLabels';
import { formatDate } from '../../lib/dataverseHelpers';
import { getCurrentSystemUser } from '../../lib/currentUser';
import { useToast } from '../../lib/toast';
import { CpgDetailsView } from './CpgDetailsView';
import { CPG_STATUS_APPROVED, CPG_STATUS_IN_APPROVAL, CPG_STATUS_REJECTED } from './cpgFormTypes';

interface Props {
  cpgId: string;
  onClose: () => void;
  onChanged: () => void;
}

export function CpgApprovalModal({ cpgId, onClose, onChanged }: Props) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cpgName, setCpgName] = useState('');
  const [cpgStatus, setCpgStatus] = useState<number | undefined>(undefined);
  const [approverName, setApproverName] = useState<string>();
  const [delegateName, setDelegateName] = useState<string>();
  const [approvedByName, setApprovedByName] = useState<string>();
  const [approvalDate, setApprovalDate] = useState<string>();
  const [justification, setJustification] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [cpgRes, currentUser] = await Promise.all([
        Cpg_cpgsService.get(cpgId, {
          select: [
            'cpg_cpgid', 'cpg_cpgname', 'cpg_cpgstatus', '_cpg_cpgapprover_value',
            'cpg_rejectionjustification', 'cpg_approvaldate', '_cpg_approvedby_value',
          ],
        }),
        getCurrentSystemUser(),
      ]);
      if (cancelled || !cpgRes.data) { setLoading(false); return; }
      const cpg = cpgRes.data;
      setCpgName(cpg.cpg_cpgname);
      setCpgStatus(cpg.cpg_cpgstatus);
      setJustification(cpg.cpg_rejectionjustification ?? '');
      setApprovalDate(cpg.cpg_approvaldate);
      setCurrentUserId(currentUser?.systemuserid);

      const lookups: Promise<void>[] = [];

      if (cpg._cpg_approvedby_value) {
        lookups.push(
          SystemusersService.get(cpg._cpg_approvedby_value, { select: ['systemuserid', 'fullname'] })
            .then(res => { if (!cancelled) setApprovedByName(res.data?.fullname); })
        );
      }

      if (cpg._cpg_cpgapprover_value) {
        lookups.push(
          Cpg_cpgapproversService.get(cpg._cpg_cpgapprover_value, {
            select: ['cpg_cpgapproverid', '_cpg_approvername_value', '_cpg_delegate_value'],
          }).then(async approverRes => {
            if (cancelled) return;
            const rec = approverRes.data;
            if (!rec) return;
            const authorizedIds = [rec._cpg_approvername_value, rec._cpg_delegate_value].filter((v): v is string => !!v);
            setAuthorized(!!currentUser && authorizedIds.includes(currentUser.systemuserid));
            if (authorizedIds.length === 0) return;

            const namesRes = await SystemusersService.getAll({
              select: ['systemuserid', 'fullname'],
              filter: authorizedIds.map(v => `systemuserid eq ${v}`).join(' or '),
            });
            if (cancelled) return;
            const nameMap = new Map((namesRes.data ?? []).map(u => [u.systemuserid, u.fullname]));
            if (rec._cpg_approvername_value) setApproverName(nameMap.get(rec._cpg_approvername_value));
            if (rec._cpg_delegate_value) setDelegateName(nameMap.get(rec._cpg_delegate_value));
          })
        );
      }

      await Promise.all(lookups);
      if (cancelled) return;
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [cpgId]);

  async function decide(status: number) {
    if (status === CPG_STATUS_REJECTED && !justification.trim()) {
      toast('Rejection justification is required', undefined, 'alert');
      return;
    }
    setSaving(true);
    try {
      const res = await Cpg_cpgsService.update(cpgId, {
        cpg_cpgstatus: status,
        cpg_approvaldate: new Date().toISOString(),
        cpg_rejectionjustification: status === CPG_STATUS_REJECTED ? justification.trim() : undefined,
        ...(currentUserId ? { 'cpg_ApprovedBy@odata.bind': `/systemusers(${currentUserId})` } : {}),
      } as never);
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to update CPG');
      toast(status === CPG_STATUS_APPROVED ? 'CPG approved' : 'CPG rejected', cpgName, 'success');
      onChanged();
      onClose();
    } catch (e) {
      toast('Failed to save decision', e instanceof Error ? e.message : undefined, 'alert');
    } finally {
      setSaving(false);
    }
  }

  const isPending = cpgStatus === CPG_STATUS_IN_APPROVAL;

  return (
    <Modal
      title={cpgName || 'Review CPG'}
      onClose={onClose}
      wide
      footer={
        authorized && isPending ? (
          <>
            <button className="btn btn-outline" disabled={saving} onClick={onClose}>Cancel</button>
            <button className="btn btn-danger" disabled={saving || loading} onClick={() => decide(CPG_STATUS_REJECTED)}>
              <ButtonContent loading={saving}>Reject</ButtonContent>
            </button>
            <button className="btn btn-primary" disabled={saving || loading} onClick={() => decide(CPG_STATUS_APPROVED)}>
              <ButtonContent loading={saving}>Approve</ButtonContent>
            </button>
          </>
        ) : (
          <button className="btn btn-outline" onClick={onClose}>Close</button>
        )
      }
    >
      {loading ? (
        <div className="loading-row"><Spinner inline /> Loading…</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!authorized && isPending && (
            <div className="alert-box alert-warn">
              <span className="alert-icon">⚠</span>
              <span>
                You are not the assigned approver or delegate for this CPG, so you cannot make a decision here.
                {approverName || delegateName ? ` Assigned approver: ${approverName ?? '—'}${delegateName ? ` (delegate: ${delegateName})` : ''}.` : ''}
              </span>
            </div>
          )}

          <div className="bento">
            <div className="section-title">Decision</div>
            <div className="form-grid-2">
              <div className="form-field">
                <label className="field-lbl">Status</label>
                <div style={{ fontSize: 12, color: 'var(--text-body)' }}>{pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus, cpgStatus) ?? '—'}</div>
              </div>
              {!isPending && (
                <>
                  <div className="form-field">
                    <label className="field-lbl">Decided By</label>
                    <div style={{ fontSize: 12, color: 'var(--text-body)' }}>{approvedByName ?? '—'}</div>
                  </div>
                  <div className="form-field">
                    <label className="field-lbl">Decision Date</label>
                    <div style={{ fontSize: 12, color: 'var(--text-body)' }}>{formatDate(approvalDate)}</div>
                  </div>
                </>
              )}
            </div>

            <div className="form-field">
              <label className="field-lbl">Rejection Justification{isPending && authorized ? ' (required if rejecting)' : ''}</label>
              <textarea
                className="field-input"
                rows={4}
                value={justification}
                onChange={e => setJustification(e.target.value)}
                disabled={!authorized || !isPending}
                placeholder={isPending ? 'Explain why this CPG is being rejected…' : undefined}
              />
            </div>
          </div>

          <CpgDetailsView cpgId={cpgId} />
        </div>
      )}
    </Modal>
  );
}
