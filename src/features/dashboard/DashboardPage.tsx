import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cpg_cpgsService, Cpg_cpgsModel, Cpg_cpgrequestsService, Cpg_cpgrequestsModel, Crd04_specialtiesesService } from '../../generated';
import type { Cpg_cpgs } from '../../generated/models/Cpg_cpgsModel';
import type { Cpg_cpgrequests } from '../../generated/models/Cpg_cpgrequestsModel';
import { formatDate } from '../../lib/dataverseHelpers';
import { pickLabel } from '../../lib/optionLabels';
import { IconArrowRight } from '../../components/icons';

const STATUS_BADGE: Record<string, string> = {
  Draft: 'b-draft',
  'In Approval': 'b-approval',
  Approved: 'b-approved',
  Rejected: 'b-rejected',
  Pending: 'b-pending',
  Planned: 'b-planned',
};

const BAR_COLOR: Record<string, string> = {
  Draft: 'var(--muted)',
  'In Approval': 'var(--warning)',
  Pending: 'var(--warning)',
  Planned: 'var(--gold-dark)',
  Approved: 'var(--success)',
  Rejected: 'var(--danger)',
};

interface Breakdown { label: string; count: number; pct: number }

function buildBreakdown<T>(rows: T[], order: string[], getLabel: (row: T) => string | undefined): Breakdown[] {
  const total = rows.length;
  const counts = new Map<string, number>(order.map(o => [o, 0]));
  for (const row of rows) {
    const label = getLabel(row);
    if (label && counts.has(label)) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return order.map(label => {
    const count = counts.get(label) ?? 0;
    return { label, count, pct: total > 0 ? Math.round((count / total) * 100) : 0 };
  });
}

function BarList({ items }: { items: Breakdown[] }) {
  return (
    <>
      {items.map(item => (
        <div className="bar-row" key={item.label}>
          <div className="bar-label">{item.label}</div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${item.pct}%`, background: BAR_COLOR[item.label] ?? 'var(--brand-gold)' }} />
          </div>
          <div className="bar-count">{item.count}</div>
        </div>
      ))}
    </>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [cpgs, setCpgs] = useState<Cpg_cpgs[] | null>(null);
  const [requests, setRequests] = useState<Cpg_cpgrequests[] | null>(null);
  const [specialties, setSpecialties] = useState<{ id: string; label: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [cpgRes, reqRes, specRes] = await Promise.all([
        Cpg_cpgsService.getAll({ select: ['cpg_cpgid', 'cpg_cpgstatus', 'cpg_region', '_cpg_specialty_value', 'cpg_linkedtocoe', 'createdon'] }),
        Cpg_cpgrequestsService.getAll({
          select: ['cpg_cpgrequestid', 'cpg_name', 'cpg_requeststatus', 'cpg_region', '_cpg_specialty_value', 'createdon'],
          orderBy: ['createdon desc'],
        }),
        Crd04_specialtiesesService.getAll({ select: ['crd04_specialtiesid', 'crd04_title'] }),
      ]);
      if (cancelled) return;
      setCpgs(cpgRes.data ?? []);
      setRequests(reqRes.data ?? []);
      setSpecialties((specRes.data ?? []).map(s => ({ id: s.crd04_specialtiesid, label: s.crd04_title })));
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const loading = cpgs === null || requests === null;
  const cpgList = cpgs ?? [];
  const reqList = requests ?? [];

  const totalCpgs = cpgList.length;
  const approvedCpgs = cpgList.filter(c => pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus, c.cpg_cpgstatus) === 'Approved').length;
  const inApprovalCpgs = cpgList.filter(c => pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus, c.cpg_cpgstatus) === 'In Approval').length;
  const totalRequests = reqList.length;
  const pendingRequests = reqList.filter(r => pickLabel(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_requeststatus, r.cpg_requeststatus) === 'Pending').length;

  const cpgStatusBreakdown = buildBreakdown(cpgList, ['Draft', 'In Approval', 'Approved', 'Rejected'],
    c => pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus, c.cpg_cpgstatus));
  const requestStatusBreakdown = buildBreakdown(reqList, ['Draft', 'Pending', 'Planned', 'Approved', 'Rejected'],
    r => pickLabel(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_requeststatus, r.cpg_requeststatus));

  const egyCpgs = cpgList.filter(c => pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_region, c.cpg_region) === 'EGY').length;
  const ksaCpgs = cpgList.filter(c => pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_region, c.cpg_region) === 'KSA').length;
  const linkedToCoe = cpgList.filter(c => !!c.cpg_linkedtocoe).length;
  const linkedToCoePct = totalCpgs > 0 ? Math.round((linkedToCoe / totalCpgs) * 100) : 0;

  const specialtyCounts = new Map<string, number>();
  for (const c of cpgList) {
    if (!c._cpg_specialty_value) continue;
    specialtyCounts.set(c._cpg_specialty_value, (specialtyCounts.get(c._cpg_specialty_value) ?? 0) + 1);
  }
  const topSpecialties = Array.from(specialtyCounts.entries())
    .map(([id, count]) => ({ label: specialties.find(s => s.id === id)?.label ?? 'Unknown', count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const maxSpecialtyCount = Math.max(1, ...topSpecialties.map(s => s.count));

  const recentRequests = reqList.slice(0, 5);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <div className="sub">Overview of clinical practice guidelines and requests</div>
        </div>
      </div>
      <div className="page-body">
        <div className="stat-row-6">
          <div className="stat-card sc-gold">
            <div className="stat-lbl">Total CPGs</div>
            <div className="stat-val">{loading ? '—' : totalCpgs}</div>
          </div>
          <div className="stat-card sc-green">
            <div className="stat-lbl">Approved CPGs</div>
            <div className="stat-val">{loading ? '—' : approvedCpgs}</div>
          </div>
          <div className="stat-card sc-amber">
            <div className="stat-lbl">In Approval</div>
            <div className="stat-val">{loading ? '—' : inApprovalCpgs}</div>
          </div>
          <div className="stat-card sc-info">
            <div className="stat-lbl">Linked to CoE</div>
            <div className="stat-val">{loading ? '—' : `${linkedToCoePct}%`}</div>
          </div>
          <div className="stat-card sc-gold">
            <div className="stat-lbl">Total Requests</div>
            <div className="stat-val">{loading ? '—' : totalRequests}</div>
          </div>
          <div className="stat-card sc-alert">
            <div className="stat-lbl">Pending Requests</div>
            <div className="stat-val">{loading ? '—' : pendingRequests}</div>
          </div>
        </div>

        <div className="dash-grid-2">
          <div className="bento accent-gold">
            <div className="section-title">CPG Status Breakdown</div>
            {loading ? <div className="loading-row"><span className="spinner spinner-inline" />Loading…</div> : <BarList items={cpgStatusBreakdown} />}
          </div>
          <div className="bento accent-green">
            <div className="section-title">Request Status Breakdown</div>
            {loading ? <div className="loading-row"><span className="spinner spinner-inline" />Loading…</div> : <BarList items={requestStatusBreakdown} />}
          </div>
        </div>

        <div className="dash-grid-2">
          <div className="bento accent-amber">
            <div className="section-title">Coverage</div>
            {loading ? <div className="loading-row"><span className="spinner spinner-inline" />Loading…</div> : (
              <BarList items={[
                { label: 'EGY', count: egyCpgs, pct: totalCpgs > 0 ? Math.round((egyCpgs / totalCpgs) * 100) : 0 },
                { label: 'KSA', count: ksaCpgs, pct: totalCpgs > 0 ? Math.round((ksaCpgs / totalCpgs) * 100) : 0 },
                { label: 'Linked to CoE', count: linkedToCoe, pct: linkedToCoePct },
              ]} />
            )}
          </div>
          <div className="bento accent-gold">
            <div className="section-title">Top Specialties by CPG Volume</div>
            {loading ? <div className="loading-row"><span className="spinner spinner-inline" />Loading…</div> : topSpecialties.length === 0 ? (
              <div className="empty-inline">
                <div className="empty-title">No specialty data yet</div>
                <div className="empty-sub">CPGs will appear here once specialties are assigned.</div>
              </div>
            ) : (
              <>
                {topSpecialties.map(s => (
                  <div className="bar-row" key={s.label}>
                    <div className="bar-label">{s.label}</div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${Math.round((s.count / maxSpecialtyCount) * 100)}%`, background: 'var(--brand-gold)' }} />
                    </div>
                    <div className="bar-count">{s.count}</div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        <div className="bento">
          <div className="section-title-row">
            <div className="section-title" style={{ marginBottom: 0 }}>Recently Submitted Requests</div>
            <button className="btn btn-outline btn-sm" onClick={() => navigate('/cpg-requests')}>
              View all <IconArrowRight />
            </button>
          </div>
          <div className="table-wrap">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Request Name</th>
                    <th>Specialty</th>
                    <th>Region</th>
                    <th>Status</th>
                    <th>Submitted On</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr><td colSpan={5}><div className="loading-row"><span className="spinner spinner-inline" />Loading…</div></td></tr>
                  )}
                  {!loading && recentRequests.length === 0 && (
                    <tr><td colSpan={5}>
                      <div className="empty-state">
                        <div className="empty-title">No CPG Requests yet</div>
                        <div className="empty-sub">Requests submitted by physicians will show up here.</div>
                      </div>
                    </td></tr>
                  )}
                  {!loading && recentRequests.map(row => {
                    const statusLabel = pickLabel(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_requeststatus, row.cpg_requeststatus);
                    const specialtyLabel = specialties.find(s => s.id === row._cpg_specialty_value)?.label;
                    return (
                      <tr key={row.cpg_cpgrequestid}>
                        <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{row.cpg_name}</td>
                        <td>{specialtyLabel ?? '—'}</td>
                        <td>{pickLabel(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_region, row.cpg_region) ?? '—'}</td>
                        <td><span className={`badge ${STATUS_BADGE[statusLabel ?? ''] ?? 'b-draft'}`}>{statusLabel ?? 'Pending'}</span></td>
                        <td style={{ fontFamily: 'var(--mono)' }}>{formatDate(row.createdon)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
