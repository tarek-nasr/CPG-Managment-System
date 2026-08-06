import { useEffect, useState } from 'react';
import { Cpg_cpgsService } from '../../generated';
import { Cpg_cpgrequestsService } from '../../generated';
import { CPG_STATUS_APPROVED, CPG_STATUS_DRAFT, REQUEST_STATUS_PENDING } from '../cpgs/cpgFormTypes';

interface Counts {
  totalCpgs: number;
  approvedCpgs: number;
  draftCpgs: number;
  totalRequests: number;
  pendingRequests: number;
}

export function DashboardPage() {
  const [counts, setCounts] = useState<Counts | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [cpgs, requests] = await Promise.all([
        Cpg_cpgsService.getAll({ select: ['cpg_cpgid', 'cpg_cpgstatus'] }),
        Cpg_cpgrequestsService.getAll({ select: ['cpg_cpgrequestid', 'cpg_requeststatus'] }),
      ]);
      if (cancelled) return;
      const cpgList = cpgs.data ?? [];
      const reqList = requests.data ?? [];
      setCounts({
        totalCpgs: cpgList.length,
        approvedCpgs: cpgList.filter(c => c.cpg_cpgstatus === CPG_STATUS_APPROVED).length,
        draftCpgs: cpgList.filter(c => c.cpg_cpgstatus === CPG_STATUS_DRAFT).length,
        totalRequests: reqList.length,
        pendingRequests: reqList.filter(r => r.cpg_requeststatus === REQUEST_STATUS_PENDING).length,
      });
    }
    load();
    return () => { cancelled = true; };
  }, []);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <div className="sub">Overview of clinical practice guidelines and requests</div>
        </div>
      </div>
      <div className="page-body">
        <div className="stat-row">
          <div className="stat-card sc-gold">
            <div className="stat-lbl">Total CPGs</div>
            <div className="stat-val">{counts ? counts.totalCpgs : '—'}</div>
          </div>
          <div className="stat-card sc-green">
            <div className="stat-lbl">Approved CPGs</div>
            <div className="stat-val">{counts ? counts.approvedCpgs : '—'}</div>
          </div>
          <div className="stat-card sc-amber">
            <div className="stat-lbl">Draft CPGs</div>
            <div className="stat-val">{counts ? counts.draftCpgs : '—'}</div>
          </div>
          <div className="stat-card sc-alert">
            <div className="stat-lbl">Pending Requests</div>
            <div className="stat-val">{counts ? counts.pendingRequests : '—'}</div>
          </div>
        </div>
        <div className="bento">
          <div className="section-title">Welcome</div>
          <p style={{ fontSize: 12, color: 'var(--text-body)', margin: 0 }}>
            Use the sidebar to manage Clinical Practice Guidelines and review CPG Requests submitted by physicians.
          </p>
        </div>
      </div>
    </>
  );
}
