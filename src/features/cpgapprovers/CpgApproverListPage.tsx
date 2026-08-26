import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cpg_cpgapproversModel, Cpg_cpgapproversService, Crd04_specialtiesesService, SystemusersService } from '../../generated';
import type { Cpg_cpgapprovers } from '../../generated/models/Cpg_cpgapproversModel';
import { pickLabel } from '../../lib/optionLabels';
import { useToast } from '../../lib/toast';
import { IconEdit, IconPlus, IconSearch, IconRefresh } from '../../components/icons';
import { LoadingRow, ButtonContent } from '../../components/Spinner';
import { ConfirmDialog } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';

interface ApproverRow extends Cpg_cpgapprovers {
  approverName?: string;
  delegateName?: string;
  specialtyName?: string;
}

const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZE_OPTIONS = [25, 50, 100];

export function CpgApproverListPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [rows, setRows] = useState<ApproverRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [toggleTarget, setToggleTarget] = useState<ApproverRow | null>(null);
  const [toggling, setToggling] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await Cpg_cpgapproversService.getAll({
        select: ['cpg_cpgapproverid', 'cpg_name', 'cpg_region', 'statecode', '_cpg_approvername_value', '_cpg_delegate_value', '_cpg_specialty_value', 'createdon'],
        orderBy: ['createdon desc'],
        top: 500,
      });
      if (!res.success) {
        toast('Failed to load CPG Approvers', res.error?.message, 'alert');
        setRows([]);
        return;
      }
      const approvers = res.data ?? [];

      const userIds = [...new Set(approvers.flatMap(a => [a._cpg_approvername_value, a._cpg_delegate_value]))]
        .filter((id): id is string => !!id);
      const specialtyIds = [...new Set(approvers.map(a => a._cpg_specialty_value))].filter((id): id is string => !!id);

      const [usersRes, specialtiesRes] = await Promise.all([
        userIds.length > 0
          ? SystemusersService.getAll({ select: ['systemuserid', 'fullname'], filter: userIds.map(id => `systemuserid eq ${id}`).join(' or ') })
          : Promise.resolve({ data: [] as { systemuserid: string; fullname?: string }[] }),
        specialtyIds.length > 0
          ? Crd04_specialtiesesService.getAll({ select: ['crd04_specialtiesid', 'crd04_title'], filter: specialtyIds.map(id => `crd04_specialtiesid eq ${id}`).join(' or ') })
          : Promise.resolve({ data: [] as { crd04_specialtiesid: string; crd04_title: string }[] }),
      ]);
      const userMap = new Map((usersRes.data ?? []).map(u => [u.systemuserid, u.fullname ?? '']));
      const specialtyMap = new Map((specialtiesRes.data ?? []).map(s => [s.crd04_specialtiesid, s.crd04_title]));

      setRows(approvers.map(a => ({
        ...a,
        approverName: a._cpg_approvername_value ? userMap.get(a._cpg_approvername_value) : undefined,
        delegateName: a._cpg_delegate_value ? userMap.get(a._cpg_delegate_value) : undefined,
        specialtyName: a._cpg_specialty_value ? specialtyMap.get(a._cpg_specialty_value) : undefined,
      })));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(r =>
      (r.cpg_name ?? '').toLowerCase().includes(q) ||
      (r.approverName ?? '').toLowerCase().includes(q) ||
      (r.delegateName ?? '').toLowerCase().includes(q) ||
      (r.specialtyName ?? '').toLowerCase().includes(q));
  }, [rows, search]);

  const pageRows = useMemo(() => filteredRows.slice((page - 1) * pageSize, page * pageSize), [filteredRows, page, pageSize]);

  function handleSearchChange(value: string) {
    setSearch(value);
    setPage(1);
  }

  function changePageSize(newSize: number) {
    setPageSize(newSize);
    setPage(1);
  }

  async function confirmToggle() {
    if (!toggleTarget) return;
    const activating = toggleTarget.statecode === 1;
    setToggling(true);
    try {
      const res = await Cpg_cpgapproversService.update(toggleTarget.cpg_cpgapproverid, {
        statecode: activating ? 0 : 1,
        statuscode: activating ? 1 : 2,
      } as never);
      if (!res.success) throw new Error(res.error?.message ?? 'Failed to update approver');
      toast(activating ? 'Approver activated' : 'Approver deactivated', toggleTarget.cpg_name, 'success');
      setToggleTarget(null);
      load();
    } catch (e) {
      toast('Failed to update approver', e instanceof Error ? e.message : undefined, 'alert');
    } finally {
      setToggling(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>CPG Approvers</h1>
          <div className="sub">Manage the approvers, delegates, and specialties used when submitting CPGs for approval</div>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/cpg-approvers/new')}>
          <IconPlus /> Create Approver
        </button>
      </div>
      <div className="page-body">
        <div className="filter-bar">
          <div className="filter-field filter-search">
            <label>Search (Name / Approver / Delegate / Specialty)</label>
            <div className="select-wrap">
              <input className="field-input" placeholder="Search…" value={search} onChange={e => handleSearchChange(e.target.value)} />
            </div>
          </div>
          <div className="filter-actions">
            <button className="btn btn-primary btn-filter" disabled={loading} onClick={() => load()}><ButtonContent loading={loading} icon={<IconSearch />}>Refresh</ButtonContent></button>
            <button className="btn btn-outline btn-filter" disabled={loading} onClick={() => handleSearchChange('')}><IconRefresh /> Reset</button>
          </div>
        </div>

        <div className="table-wrap">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Approver Name</th>
                  <th>Delegate</th>
                  <th>Specialty</th>
                  <th>Region</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && <LoadingRow colSpan={7} />}
                {!loading && filteredRows.length === 0 && (
                  <tr><td colSpan={7}>
                    <div className="empty-state">
                      <div className="empty-title">No CPG Approvers found</div>
                      <div className="empty-sub">Try adjusting your search, or create a new approver.</div>
                    </div>
                  </td></tr>
                )}
                {!loading && pageRows.map(row => (
                  <tr key={row.cpg_cpgapproverid}>
                    <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{row.cpg_name}</td>
                    <td>{row.approverName ?? '—'}</td>
                    <td>{row.delegateName ?? '—'}</td>
                    <td>{row.specialtyName ?? '—'}</td>
                    <td>{pickLabel(Cpg_cpgapproversModel.Cpg_cpgapproverscpg_region, row.cpg_region) ?? '—'}</td>
                    <td><span className={`badge ${row.statecode === 0 ? 'b-approved' : 'b-rejected'}`}>{row.statecode === 0 ? 'Active' : 'Inactive'}</span></td>
                    <td>
                      <div className="row-actions">
                        <button className="btn btn-outline btn-sm btn-icon" title="Edit" onClick={() => navigate(`/cpg-approvers/${row.cpg_cpgapproverid}/edit`)}><IconEdit /></button>
                        <button className={`btn btn-sm ${row.statecode === 0 ? 'btn-outline' : 'btn-primary'}`} onClick={() => setToggleTarget(row)}>
                          {row.statecode === 0 ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <Pagination
          page={page}
          pageSize={pageSize}
          totalCount={filteredRows.length}
          rowCount={pageRows.length}
          onPageChange={setPage}
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          onPageSizeChange={changePageSize}
          disabled={loading}
        />
      </div>

      {toggleTarget && (
        <ConfirmDialog
          title={toggleTarget.statecode === 0 ? 'Deactivate Approver' : 'Activate Approver'}
          message={toggleTarget.statecode === 0
            ? `Deactivate "${toggleTarget.cpg_name}"? It will no longer be selectable when submitting CPGs for approval.`
            : `Activate "${toggleTarget.cpg_name}" again?`}
          confirmLabel={toggleTarget.statecode === 0 ? 'Deactivate' : 'Activate'}
          danger={toggleTarget.statecode === 0}
          onConfirm={confirmToggle}
          onCancel={() => !toggling && setToggleTarget(null)}
        />
      )}
    </>
  );
}
