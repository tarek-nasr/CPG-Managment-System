import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cpg_cpgsService, Cpg_cpgsModel, Crd04_specialtiesesService, SystemusersService, Cpg_cpgapproversService } from '../../generated';
import { getCurrentSystemUser } from '../../lib/currentUser';
import type { Cpg_cpgs } from '../../generated/models/Cpg_cpgsModel';
import { combineFilters, containsFilter, dateRangeFilter, formatDate, todayISODate } from '../../lib/dataverseHelpers';
import { pickLabel } from '../../lib/optionLabels';
import { useToast } from '../../lib/toast';
import { IconEdit, IconEye, IconPlus, IconSearch, IconRefresh, IconUserCheck } from '../../components/icons';
import { LoadingRow, ButtonContent } from '../../components/Spinner';
import { SearchableSelect } from '../../components/SearchableSelect';
import { Pagination } from '../../components/Pagination';
import { CpgDetailsModal } from './CpgDetailsModal';
import { CpgApprovalModal } from './CpgApprovalModal';
import { CPG_STATUS_IN_APPROVAL } from './cpgFormTypes';

const STATUS_BADGE: Record<string, string> = {
  Draft: 'b-draft',
  'In Approval': 'b-approval',
  Approved: 'b-approved',
  Rejected: 'b-rejected',
};

const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZE_OPTIONS = [25, 50, 100];

export function CpgListPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [rows, setRows] = useState<Cpg_cpgs[]>([]);
  const [loading, setLoading] = useState(true);
  const [specialties, setSpecialties] = useState<{ id: string; label: string }[]>([]);
  const [specialtyFilterOptions, setSpecialtyFilterOptions] = useState<{ id: string; label: string }[]>([]);
  const [approvers, setApprovers] = useState<{ id: string; label: string }[]>([]);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [approvalId, setApprovalId] = useState<string | null>(null);
  const [myReviewableApprovers, setMyReviewableApprovers] = useState<Set<string>>(new Set());

  const [search, setSearch] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [approvedBy, setApprovedBy] = useState('');
  const [approvalFrom, setApprovalFrom] = useState('');
  const [approvalTo, setApprovalTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [totalCount, setTotalCount] = useState<number | undefined>(undefined);
  const [hasNextPage, setHasNextPage] = useState(false);
  // Dataverse Web API has no $skip support — paging is a forward-only cursor. This stack
  // holds the skipToken needed to fetch each page: skipTokens[i] fetches page i+1.
  const skipTokensRef = useRef<(string | undefined)[]>([undefined]);
  const requestSeq = useRef(0);
  // Set right before a filter reset/apply that already triggers its own immediate load(),
  // so the debounced auto-load effect below (which also watches these same filter fields)
  // skips its redundant follow-up fetch instead of double-loading.
  const skipNextAutoLoad = useRef(false);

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
  }, []);

  async function load(overrides?: {
    search?: string; specialty?: string; status?: string; from?: string; to?: string;
    approvedBy?: string; approvalFrom?: string; approvalTo?: string; page?: number; pageSize?: number;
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
      page: overrides?.page ?? page,
      pageSize: overrides?.pageSize ?? pageSize,
    };
    const seq = ++requestSeq.current;
    setLoading(true);
    try {
      const filter = combineFilters([
        f.search && containsFilter('cpg_cpgname', f.search),
        f.specialty && `_cpg_specialty_value eq ${f.specialty}`,
        f.status && `cpg_cpgstatus eq ${Object.entries(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus).find(([, v]) => v === f.status)?.[0]}`,
        f.approvedBy && `_cpg_approvedby_value eq ${f.approvedBy}`,
        ...dateRangeFilter('createdon', f.from, f.to),
        ...dateRangeFilter('cpg_approvaldate', f.approvalFrom, f.approvalTo),
      ]);
      const res = await Cpg_cpgsService.getAll({
        select: ['cpg_cpgid', 'cpg_cpgname', 'cpg_region', '_cpg_specialty_value', 'cpg_cpgstatus', 'createdon', '_cpg_cpgapprover_value'],
        filter,
        orderBy: ['createdon desc'],
        maxPageSize: f.pageSize,
        skipToken: skipTokensRef.current[f.page - 1],
        count: true,
      });
      // Discard this response if a newer filter change has already superseded it,
      // so a slow request can't clobber the table with stale results after a faster one lands.
      if (seq !== requestSeq.current) return;
      setRows(res.data ?? []);
      setTotalCount(res.count);
      setHasNextPage(!!res.skipToken);
      skipTokensRef.current[f.page] = res.skipToken;
      if (!res.success) toast('Failed to load CPGs', res.error?.message, 'alert');
      void computeMyReviewableApprovers(res.data ?? [], seq);
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }

  function goToPage(newPage: number) {
    setPage(newPage);
    load({ page: newPage });
  }

  function changePageSize(newSize: number) {
    skipTokensRef.current = [undefined];
    setPageSize(newSize);
    setPage(1);
    load({ page: 1, pageSize: newSize });
  }

  // Flags which "In Approval" rows the signed-in user can actually act on (they're the
  // assigned approver or delegate), so the Review button can be highlighted for those rows.
  async function computeMyReviewableApprovers(currentRows: Cpg_cpgs[], seq: number) {
    const approverIds = [...new Set(
      currentRows.filter(r => r.cpg_cpgstatus === CPG_STATUS_IN_APPROVAL).map(r => r._cpg_cpgapprover_value).filter((v): v is string => !!v)
    )];
    if (approverIds.length === 0) { if (seq === requestSeq.current) setMyReviewableApprovers(new Set()); return; }

    const currentUser = await getCurrentSystemUser();
    if (!currentUser || seq !== requestSeq.current) return;

    const res = await Cpg_cpgapproversService.getAll({
      select: ['cpg_cpgapproverid', '_cpg_approvername_value', '_cpg_delegate_value'],
      filter: approverIds.map(id => `cpg_cpgapproverid eq ${id}`).join(' or '),
    });
    if (seq !== requestSeq.current) return;
    const matched = (res.data ?? [])
      .filter(a => a._cpg_approvername_value === currentUser.systemuserid || a._cpg_delegate_value === currentUser.systemuserid)
      .map(a => a.cpg_cpgapproverid);
    setMyReviewableApprovers(new Set(matched));
  }

  useEffect(() => {
    if (skipNextAutoLoad.current) { skipNextAutoLoad.current = false; return; }
    const timer = setTimeout(() => { skipTokensRef.current = [undefined]; setPage(1); load({ page: 1 }); }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specialty, status, from, to, approvedBy, approvalFrom, approvalTo]);

  function applySearch() {
    skipTokensRef.current = [undefined];
    setPage(1);
    load({ page: 1 });
  }

  function resetFilters() {
    skipNextAutoLoad.current = true;
    setSearch(''); setSpecialty(''); setStatus(''); setFrom(''); setTo('');
    setApprovedBy(''); setApprovalFrom(''); setApprovalTo(''); setPage(1);
    skipTokensRef.current = [undefined];
    load({ search: '', specialty: '', status: '', from: '', to: '', approvedBy: '', approvalFrom: '', approvalTo: '', page: 1 });
  }

  const filteredRows = useMemo(() => rows, [rows]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Clinical Practice Guidelines</h1>
          <div className="sub">Manage CPGs, their visits, services, and clinical outcomes</div>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/cpgs/new')}>
          <IconPlus /> Create CPG
        </button>
      </div>
      <div className="page-body">
        <div className="filter-bar">
          <div className="filter-field filter-search">
            <label>Search (CPG Name / ICD-10 Code)</label>
            <div className="select-wrap">
              <input className="field-input" placeholder="Search…" value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') applySearch(); }} />
            </div>
          </div>
          <div className="filter-field">
            <label>Specialty</label>
            <SearchableSelect
              options={specialtyFilterOptions}
              value={specialty || undefined}
              onChange={id => setSpecialty(id ?? '')}
              placeholder="All specialties…"
            />
          </div>
          <div className="filter-field">
            <label>CPG Status</label>
            <select className="field-select" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="">All</option>
              {Object.values(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="filter-field">
            <label>Approved By</label>
            <SearchableSelect
              options={approvers}
              value={approvedBy || undefined}
              onChange={id => setApprovedBy(id ?? '')}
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
            <button className="btn btn-primary btn-filter" disabled={loading} onClick={applySearch}><ButtonContent loading={loading} icon={<IconSearch />}>Apply</ButtonContent></button>
            <button className="btn btn-outline btn-filter" disabled={loading} onClick={resetFilters}><IconRefresh /> Reset</button>
          </div>
        </div>

        <div className="table-wrap">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>CPG Name</th>
                  <th>Region</th>
                  <th>Specialty</th>
                  <th>Status</th>
                  <th>Created On</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && <LoadingRow colSpan={6} />}
                {!loading && filteredRows.length === 0 && (
                  <tr><td colSpan={6}>
                    <div className="empty-state">
                      <div className="empty-title">No CPGs found</div>
                      <div className="empty-sub">Try adjusting your filters, or create a new CPG.</div>
                    </div>
                  </td></tr>
                )}
                {!loading && filteredRows.map(row => {
                  const statusLabel = pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus, row.cpg_cpgstatus);
                  const specialtyLabel = specialties.find(s => s.id === row._cpg_specialty_value)?.label;
                  return (
                    <tr key={row.cpg_cpgid}>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{row.cpg_cpgname}</td>
                      <td>{pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_region, row.cpg_region) ?? '—'}</td>
                      <td>{specialtyLabel ?? '—'}</td>
                      <td><span className={`badge ${STATUS_BADGE[statusLabel ?? ''] ?? 'b-draft'}`}>{statusLabel ?? 'Draft'}</span></td>
                      <td style={{ fontFamily: 'var(--mono)' }}>{formatDate(row.createdon)}</td>
                      <td>
                        <div className="row-actions">
                          <button className="btn btn-ghost btn-sm btn-icon" title="Show details" onClick={() => setDetailsId(row.cpg_cpgid)}><IconEye /></button>
                          <button className="btn btn-outline btn-sm btn-icon" title="Edit" onClick={() => navigate(`/cpgs/${row.cpg_cpgid}/edit`)}><IconEdit /></button>
                          {row.cpg_cpgstatus === CPG_STATUS_IN_APPROVAL && (
                            <button
                              className={`btn btn-sm btn-icon ${row._cpg_cpgapprover_value && myReviewableApprovers.has(row._cpg_cpgapprover_value) ? 'btn-outline-success' : 'btn-outline'}`}
                              title={row._cpg_cpgapprover_value && myReviewableApprovers.has(row._cpg_cpgapprover_value) ? 'Review — you are the assigned approver/delegate' : 'Review'}
                              onClick={() => setApprovalId(row.cpg_cpgid)}
                            >
                              <IconUserCheck />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <Pagination
          page={page}
          pageSize={pageSize}
          totalCount={totalCount}
          rowCount={filteredRows.length}
          hasNextPage={hasNextPage}
          onPageChange={goToPage}
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          onPageSizeChange={changePageSize}
          disabled={loading}
        />
      </div>
      {detailsId && <CpgDetailsModal cpgId={detailsId} onClose={() => setDetailsId(null)} />}
      {approvalId && (
        <CpgApprovalModal
          cpgId={approvalId}
          onClose={() => setApprovalId(null)}
          onChanged={() => load()}
        />
      )}
    </>
  );
}
