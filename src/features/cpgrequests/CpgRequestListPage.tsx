import { useEffect, useState } from 'react';
import { Cpg_cpgrequestsService, Cpg_cpgrequestsModel, Crd04_specialtiesesService } from '../../generated';
import type { Cpg_cpgrequests } from '../../generated/models/Cpg_cpgrequestsModel';
import { combineFilters, containsFilter, dateRangeFilter, formatDate, todayISODate } from '../../lib/dataverseHelpers';
import { pickLabel } from '../../lib/optionLabels';
import { useToast } from '../../lib/toast';
import { IconEdit, IconEye, IconPlus, IconSearch, IconRefresh } from '../../components/icons';
import { LoadingRow, ButtonContent, Spinner } from '../../components/Spinner';
import { CpgRequestFormModal } from './CpgRequestFormModal';
import { CpgRequestReviewModal } from './CpgRequestReviewModal';
import { emptyCpgRequestForm, type CpgRequestFormState } from './cpgRequestFormTypes';
import { REGION_EGY, REGION_KSA } from '../cpgs/cpgFormTypes';
import { cpgRequestEgyServices, cpgRequestKsaServices, cpgRequestIcd10Links, cpgRequestCoeLinks } from '../../lib/junctionService';

const STATUS_BADGE: Record<string, string> = {
  Draft: 'b-draft',
  Pending: 'b-pending',
  Planned: 'b-planned',
  Approved: 'b-approved',
  Rejected: 'b-rejected',
};

export function CpgRequestListPage() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Cpg_cpgrequests[]>([]);
  const [loading, setLoading] = useState(true);
  const [specialties, setSpecialties] = useState<{ id: string; label: string }[]>([]);

  const [search, setSearch] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [status, setStatus] = useState('');
  const [doctorLevel, setDoctorLevel] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [formState, setFormState] = useState<CpgRequestFormState | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);

  useEffect(() => {
    Crd04_specialtiesesService.getAll({ select: ['crd04_specialtiesid', 'crd04_title'] }).then(res => {
      setSpecialties((res.data ?? []).map(s => ({ id: s.crd04_specialtiesid, label: s.crd04_title })));
    });
  }, []);

  async function load(overrides?: { search?: string; specialty?: string; status?: string; doctorLevel?: string; from?: string; to?: string }) {
    const f = {
      search: overrides?.search ?? search,
      specialty: overrides?.specialty ?? specialty,
      status: overrides?.status ?? status,
      doctorLevel: overrides?.doctorLevel ?? doctorLevel,
      from: overrides?.from ?? from,
      to: overrides?.to ?? to,
    };
    setLoading(true);
    try {
      const filter = combineFilters([
        f.search && containsFilter('cpg_name', f.search),
        f.specialty && `_cpg_specialty_value eq ${f.specialty}`,
        f.status && `cpg_requeststatus eq ${Object.entries(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_requeststatus).find(([, v]) => v === f.status)?.[0]}`,
        f.doctorLevel && `cpg_doctorlevel eq ${Object.entries(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_doctorlevel).find(([, v]) => v === f.doctorLevel)?.[0]}`,
        ...dateRangeFilter('createdon', f.from, f.to),
      ]);
      const res = await Cpg_cpgrequestsService.getAll({
        select: [
          'cpg_cpgrequestid', 'cpg_name', '_cpg_specialty_value',
          '_cpg_physicianname_value', 'cpg_doctorlevel', 'cpg_region',
          'cpg_requeststatus', 'cpg_linkedtocoe', 'cpg_reasonforrequest', 'createdon',
        ],
        filter,
        orderBy: ['createdon desc'],
        top: 200,
      });
      setRows(res.data ?? []);
      if (!res.success) toast('Failed to load CPG Requests', res.error?.message, 'alert');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [specialty, status, doctorLevel, from, to]);

  function resetFilters() {
    setSearch(''); setSpecialty(''); setStatus(''); setDoctorLevel(''); setFrom(''); setTo('');
    load({ search: '', specialty: '', status: '', doctorLevel: '', from: '', to: '' });
  }

  async function openEdit(row: Cpg_cpgrequests) {
    setEditingRowId(row.cpg_cpgrequestid);
    try {
      const suggestedRelation = row.cpg_region === REGION_EGY ? cpgRequestEgyServices : row.cpg_region === REGION_KSA ? cpgRequestKsaServices : undefined;
      const [suggestedServiceIds, icd10Ids, coeIds] = await Promise.all([
        suggestedRelation?.getForParent(row.cpg_cpgrequestid) ?? Promise.resolve([]),
        cpgRequestIcd10Links.getForParent(row.cpg_cpgrequestid),
        cpgRequestCoeLinks.getForParent(row.cpg_cpgrequestid),
      ]);
      setFormState({
        id: row.cpg_cpgrequestid,
        name: row.cpg_name,
        physicianId: row._cpg_physicianname_value,
        specialtyId: row._cpg_specialty_value,
        doctorLevel: row.cpg_doctorlevel,
        region: row.cpg_region,
        reasonForRequest: row.cpg_reasonforrequest,
        suggestedServiceIds,
        icd10Ids,
        linkedToCoe: !!row.cpg_linkedtocoe,
        coeIds,
      });
    } finally {
      setEditingRowId(null);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>CPG Requests</h1>
          <div className="sub">Physician-submitted requests for new or updated clinical practice guidelines</div>
        </div>
        <button className="btn btn-primary" onClick={() => setFormState(emptyCpgRequestForm())}>
          <IconPlus /> New CPG Request
        </button>
      </div>
      <div className="page-body">
        <div className="filter-bar">
          <div className="filter-field filter-search">
            <label>Search (ICD-10 Code Diagnosis)</label>
            <input className="field-input" placeholder="Search…" value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') load(); }} />
          </div>
          <div className="filter-field">
            <label>Specialty</label>
            <select className="field-select" value={specialty} onChange={e => setSpecialty(e.target.value)}>
              <option value="">All</option>
              {specialties.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <div className="filter-field">
            <label>Request Status</label>
            <select className="field-select" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="">All</option>
              {Object.values(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_requeststatus).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="filter-field">
            <label>Doctor Level</label>
            <select className="field-select" value={doctorLevel} onChange={e => setDoctorLevel(e.target.value)}>
              <option value="">All</option>
              {Object.values(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_doctorlevel).map(d => <option key={d} value={d}>{d}</option>)}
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
                  <th>Request Name</th>
                  <th>Specialty</th>
                  <th>Doctor Level</th>
                  <th>Region</th>
                  <th>Status</th>
                  <th>Created On</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && <LoadingRow colSpan={7} />}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={7}>
                    <div className="empty-state">
                      <div className="empty-title">No CPG Requests found</div>
                      <div className="empty-sub">Try adjusting your filters, or submit a new request.</div>
                    </div>
                  </td></tr>
                )}
                {!loading && rows.map(row => {
                  const statusLabel = pickLabel(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_requeststatus, row.cpg_requeststatus);
                  const specialtyLabel = specialties.find(s => s.id === row._cpg_specialty_value)?.label;
                  return (
                    <tr key={row.cpg_cpgrequestid}>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{row.cpg_name}</td>
                      <td>{specialtyLabel ?? '—'}</td>
                      <td>{pickLabel(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_doctorlevel, row.cpg_doctorlevel) ?? '—'}</td>
                      <td>{pickLabel(Cpg_cpgrequestsModel.Cpg_cpgrequestscpg_region, row.cpg_region) ?? '—'}</td>
                      <td><span className={`badge ${STATUS_BADGE[statusLabel ?? ''] ?? 'b-draft'}`}>{statusLabel ?? 'Pending'}</span></td>
                      <td style={{ fontFamily: 'var(--mono)' }}>{formatDate(row.createdon)}</td>
                      <td>
                        <div className="row-actions">
                          <button className="btn btn-ghost btn-sm btn-icon" title="Show details" onClick={() => setReviewId(row.cpg_cpgrequestid)}><IconEye /></button>
                          <button className="btn btn-outline btn-sm btn-icon" title="Edit" disabled={editingRowId === row.cpg_cpgrequestid} onClick={() => openEdit(row)}>
                            {editingRowId === row.cpg_cpgrequestid ? <Spinner size={12} inline /> : <IconEdit />}
                          </button>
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

      {formState && (
        <CpgRequestFormModal
          initial={formState}
          onClose={() => setFormState(null)}
          onSaved={() => { setFormState(null); load(); }}
        />
      )}
      {reviewId && (
        <CpgRequestReviewModal
          requestId={reviewId}
          onClose={() => setReviewId(null)}
          onChanged={load}
        />
      )}
    </>
  );
}
