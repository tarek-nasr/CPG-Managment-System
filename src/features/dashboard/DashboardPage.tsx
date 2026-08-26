import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cpg_cpgsService, Cpg_cpgsModel, Cpg_cpgrequestsService, Cpg_cpgrequestsModel,
  Crd04_specialtiesesService, SystemusersService,
} from '../../generated';
import type { Cpg_cpgs } from '../../generated/models/Cpg_cpgsModel';
import type { Cpg_cpgrequests } from '../../generated/models/Cpg_cpgrequestsModel';
import { combineFilters, containsFilter, dateRangeFilter, formatDate, todayISODate } from '../../lib/dataverseHelpers';
import { pickLabel } from '../../lib/optionLabels';
import { IconArrowRight, IconSearch, IconRefresh } from '../../components/icons';
import { ButtonContent } from '../../components/Spinner';
import { MultiSelectPicker } from '../../components/MultiSelectPicker';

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

function anyOfFilter(field: string, values: string[]): string | undefined {
  if (values.length === 0) return undefined;
  return values.map(v => `${field} eq ${v}`).join(' or ');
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
  const [cpgsLoading, setCpgsLoading] = useState(true);
  const [requests, setRequests] = useState<Cpg_cpgrequests[] | null>(null);
  const [specialties, setSpecialties] = useState<{ id: string; label: string }[]>([]);
  const [specialtyFilterOptions, setSpecialtyFilterOptions] = useState<{ id: string; label: string }[]>([]);
  const [approvers, setApprovers] = useState<{ id: string; label: string }[]>([]);

  const [search, setSearch] = useState('');
  const [specialty, setSpecialty] = useState<string[]>([]);
  const [status, setStatus] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [approvedBy, setApprovedBy] = useState<string[]>([]);
  const [approvalFrom, setApprovalFrom] = useState('');
  const [approvalTo, setApprovalTo] = useState('');
  const requestSeq = useRef(0);
  // Set right before a filter reset/apply that already triggers its own immediate loadCpgs(),
  // so the debounced auto-load effect below (which also watches these same filter fields)
  // skips its redundant follow-up fetch instead of double-loading.
  const skipNextAutoLoad = useRef(false);

  const statusOptions = Object.entries(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus).map(([code, label]) => ({ id: code, label }));

  useEffect(() => {
    Crd04_specialtiesesService.getAll({ select: ['crd04_specialtiesid', 'crd04_title'] }).then(res => {
      setSpecialties((res.data ?? []).map(s => ({ id: s.crd04_specialtiesid, label: s.crd04_title })));
    });
    Crd04_specialtiesesService.getAll({
      select: ['crd04_specialtiesid', 'crd04_title'],
      filter: "Microsoft.Dynamics.CRM.ContainValues(PropertyName='cr18c_tag',PropertyValues=['129990002'])",
      orderBy: ['crd04_title asc'],
    }).then(res => {
      setSpecialtyFilterOptions((res.data ?? []).map(s => ({ id: s.crd04_specialtiesid, label: s.crd04_title })));
    });
    SystemusersService.getAll({ select: ['systemuserid', 'fullname'], filter: 'isdisabled eq false', top: 300 }).then(res => {
      setApprovers((res.data ?? []).filter(u => u.fullname).map(u => ({ id: u.systemuserid, label: u.fullname! })));
    });
    Cpg_cpgrequestsService.getAll({
      select: ['cpg_cpgrequestid', 'cpg_name', 'cpg_requeststatus', 'cpg_region', '_cpg_specialty_value', 'createdon'],
      orderBy: ['createdon desc'],
    }).then(res => setRequests(res.data ?? []));
  }, []);

  async function loadCpgs(overrides?: {
    search?: string; specialty?: string[]; status?: string[]; from?: string; to?: string;
    approvedBy?: string[]; approvalFrom?: string; approvalTo?: string;
  }) {
    const f = {
      search: overrides?.search ?? search,
      specialty: overrides?.specialty ?? specialty,
      status: overrides?.status ?? status,
      from: overrides?.from ?? from,
      to: overrides?.to ?? to,
      approvedBy: overrides?.approvedBy ?? approvedBy,
      approvalFrom: overrides?.approvalFrom ?? approvalFrom,
      approvalTo: overrides?.approvalTo ?? approvalTo,
    };
    const seq = ++requestSeq.current;
    setCpgsLoading(true);
    try {
      const filter = combineFilters([
        f.search && containsFilter('cpg_cpgname', f.search),
        anyOfFilter('_cpg_specialty_value', f.specialty),
        anyOfFilter('cpg_cpgstatus', f.status),
        anyOfFilter('_cpg_approvedby_value', f.approvedBy),
        ...dateRangeFilter('createdon', f.from, f.to),
        ...dateRangeFilter('cpg_approvaldate', f.approvalFrom, f.approvalTo),
      ]);
      const res = await Cpg_cpgsService.getAll({
        select: ['cpg_cpgid', 'cpg_cpgstatus', 'cpg_region', '_cpg_specialty_value', 'cpg_linkedtocoe', 'createdon'],
        filter,
      });
      if (seq !== requestSeq.current) return;
      setCpgs(res.data ?? []);
    } finally {
      if (seq === requestSeq.current) setCpgsLoading(false);
    }
  }

  useEffect(() => {
    if (skipNextAutoLoad.current) { skipNextAutoLoad.current = false; return; }
    const timer = setTimeout(() => loadCpgs(), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specialty, status, from, to, approvedBy, approvalFrom, approvalTo]);

  function resetFilters() {
    skipNextAutoLoad.current = true;
    setSearch(''); setSpecialty([]); setStatus([]); setFrom(''); setTo('');
    setApprovedBy([]); setApprovalFrom(''); setApprovalTo('');
    loadCpgs({ search: '', specialty: [], status: [], from: '', to: '', approvedBy: [], approvalFrom: '', approvalTo: '' });
  }

  const loading = cpgsLoading || requests === null;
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
        <div className="filter-bar">
          <div className="filter-field filter-search">
            <label>Search (CPG Name)</label>
            <input className="field-input" placeholder="Search…" value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') loadCpgs(); }} />
          </div>
          <div className="filter-field">
            <label>Specialty</label>
            <MultiSelectPicker
              options={specialtyFilterOptions}
              selectedIds={specialty}
              onChange={setSpecialty}
              placeholder="All specialties…"
            />
          </div>
          <div className="filter-field">
            <label>CPG Status</label>
            <MultiSelectPicker
              options={statusOptions}
              selectedIds={status}
              onChange={setStatus}
              placeholder="All statuses…"
            />
          </div>
          <div className="filter-field">
            <label>Approved By</label>
            <MultiSelectPicker
              options={approvers}
              selectedIds={approvedBy}
              onChange={setApprovedBy}
              placeholder="All approvers…"
            />
          </div>
          <div className="filter-field">
            <label>Created From</label>
            <input
              type="date"
              className="field-input"
              value={from}
              max={todayISODate()}
              onChange={e => {
                const newFrom = e.target.value;
                setFrom(newFrom);
                if (to && newFrom && to < newFrom) setTo('');
              }}
            />
          </div>
          <div className="filter-field">
            <label>Created To</label>
            <input
              type="date"
              className="field-input"
              value={to}
              min={from || undefined}
              max={todayISODate()}
              disabled={!from}
              placeholder={!from ? 'Select Created From first' : undefined}
              onChange={e => setTo(e.target.value)}
            />
          </div>
          <div className="filter-field">
            <label>Approval Date From</label>
            <input
              type="date"
              className="field-input"
              value={approvalFrom}
              max={todayISODate()}
              onChange={e => {
                const newFrom = e.target.value;
                setApprovalFrom(newFrom);
                if (approvalTo && newFrom && approvalTo < newFrom) setApprovalTo('');
              }}
            />
          </div>
          <div className="filter-field">
            <label>Approval Date To</label>
            <input
              type="date"
              className="field-input"
              value={approvalTo}
              min={approvalFrom || undefined}
              max={todayISODate()}
              disabled={!approvalFrom}
              placeholder={!approvalFrom ? 'Select Approval Date From first' : undefined}
              onChange={e => setApprovalTo(e.target.value)}
            />
          </div>
          <div className="filter-actions">
            <button className="btn btn-primary btn-filter" disabled={cpgsLoading} onClick={() => loadCpgs()}><ButtonContent loading={cpgsLoading} icon={<IconSearch />}>Apply</ButtonContent></button>
            <button className="btn btn-outline btn-filter" disabled={cpgsLoading} onClick={resetFilters}><IconRefresh /> Reset</button>
          </div>
        </div>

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
