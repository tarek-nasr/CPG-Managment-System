import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cpg_cpgsService, Cpg_cpgsModel, Crd04_specialtiesesService } from '../../generated';
import type { Cpg_cpgs } from '../../generated/models/Cpg_cpgsModel';
import { combineFilters, containsFilter, dateRangeFilter, formatDate, todayISODate } from '../../lib/dataverseHelpers';
import { pickLabel } from '../../lib/optionLabels';
import { useToast } from '../../lib/toast';
import { IconEdit, IconEye, IconPlus, IconSearch, IconRefresh } from '../../components/icons';
import { LoadingRow, ButtonContent } from '../../components/Spinner';
import { CpgDetailsModal } from './CpgDetailsModal';

const STATUS_BADGE: Record<string, string> = {
  Draft: 'b-draft',
  'In Approval': 'b-approval',
  Approved: 'b-approved',
  Rejected: 'b-rejected',
};

export function CpgListPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [rows, setRows] = useState<Cpg_cpgs[]>([]);
  const [loading, setLoading] = useState(true);
  const [specialties, setSpecialties] = useState<{ id: string; label: string }[]>([]);
  const [detailsId, setDetailsId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    Crd04_specialtiesesService.getAll({ select: ['crd04_specialtiesid', 'crd04_title'] }).then(res => {
      setSpecialties((res.data ?? []).map(s => ({ id: s.crd04_specialtiesid, label: s.crd04_title })));
    });
  }, []);

  async function load(overrides?: { search?: string; specialty?: string; status?: string; from?: string; to?: string }) {
    const f = {
      search: overrides?.search ?? search,
      specialty: overrides?.specialty ?? specialty,
      status: overrides?.status ?? status,
      from: overrides?.from ?? from,
      to: overrides?.to ?? to,
    };
    setLoading(true);
    try {
      const filter = combineFilters([
        f.search && containsFilter('cpg_cpgname', f.search),
        f.specialty && `_cpg_specialty_value eq ${f.specialty}`,
        f.status && `cpg_cpgstatus eq ${Object.entries(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus).find(([, v]) => v === f.status)?.[0]}`,
        ...dateRangeFilter('createdon', f.from, f.to),
      ]);
      const res = await Cpg_cpgsService.getAll({
        select: ['cpg_cpgid', 'cpg_cpgname', 'cpg_region', '_cpg_specialty_value', 'cpg_cpgstatus', 'createdon'],
        filter,
        orderBy: ['createdon desc'],
        top: 200,
      });
      setRows(res.data ?? []);
      if (!res.success) toast('Failed to load CPGs', res.error?.message, 'alert');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [specialty, status, from, to]);

  function resetFilters() {
    setSearch(''); setSpecialty(''); setStatus(''); setFrom(''); setTo('');
    load({ search: '', specialty: '', status: '', from: '', to: '' });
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
                onKeyDown={e => { if (e.key === 'Enter') load(); }} />
            </div>
          </div>
          <div className="filter-field">
            <label>Specialty</label>
            <select className="field-select" value={specialty} onChange={e => setSpecialty(e.target.value)}>
              <option value="">All</option>
              {specialties.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <div className="filter-field">
            <label>CPG Status</label>
            <select className="field-select" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="">All</option>
              {Object.values(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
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
          <div className="filter-actions">
            <button className="btn btn-primary btn-filter" disabled={loading} onClick={() => load()}><ButtonContent loading={loading}><IconSearch /> Apply</ButtonContent></button>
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
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {detailsId && <CpgDetailsModal cpgId={detailsId} onClose={() => setDetailsId(null)} />}
    </>
  );
}
