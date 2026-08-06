import { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import {
  Cpg_cpgsService, Cpg_cpgvisitsService, Cpg_servicesesService, Cpg_cpgsuccesscriteriakpisService,
  Cpg_icd10diagnosisesService, Crd04_specialtiesesService, Cpg_coesService, Cpg_subspecialtiesesService,
  Opd_servicesService, Opd_ksaservicesesService,
  Cpg_cpgsModel, Cpg_servicesesModel, Cpg_cpgsuccesscriteriakpisModel,
} from '../../generated';
import type { Cpg_cpgs } from '../../generated/models/Cpg_cpgsModel';
import type { Cpg_cpgvisits } from '../../generated/models/Cpg_cpgvisitsModel';
import type { Cpg_serviceses } from '../../generated/models/Cpg_servicesesModel';
import type { Cpg_cpgsuccesscriteriakpis } from '../../generated/models/Cpg_cpgsuccesscriteriakpisModel';
import { formatDate } from '../../lib/dataverseHelpers';
import { pickLabel, pickLabels } from '../../lib/optionLabels';
import { cpgIcd10Links, cpgComprehensiveCare, cpgCoeLinks } from '../../lib/junctionService';
import { REGION_EGY, REGION_KSA } from './cpgFormTypes';
import { Spinner } from '../../components/Spinner';

interface Props { cpgId: string; onClose: () => void }

export function CpgDetailsModal({ cpgId, onClose }: Props) {
  const [cpg, setCpg] = useState<Cpg_cpgs | null>(null);
  const [specialtyName, setSpecialtyName] = useState<string>();
  const [subspecialtyName, setSubspecialtyName] = useState<string>();
  const [visits, setVisits] = useState<Cpg_cpgvisits[]>([]);
  const [servicesByVisit, setServicesByVisit] = useState<Record<string, Cpg_serviceses[]>>({});
  const [productNames, setProductNames] = useState<Record<string, string>>({});
  const [kpis, setKpis] = useState<Cpg_cpgsuccesscriteriakpis[]>([]);
  const [icd10Names, setIcd10Names] = useState<string[]>([]);
  const [comprehensiveCareNames, setComprehensiveCareNames] = useState<string[]>([]);
  const [coeNames, setCoeNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [cpgRes, visitsRes, kpisRes, icd10Ids, comprehensiveCareIds, coeIds] = await Promise.all([
        Cpg_cpgsService.get(cpgId, {
          select: [
            'cpg_cpgid', 'cpg_cpgname', 'cpg_region', '_cpg_specialty_value', '_cpg_subspecialty_value',
            'cpg_diagnosistype', 'cpg_objectivetype', 'cpg_visitclassification',
            'cpg_duration', 'cpg_durationunit', 'cpg_cpgstatus', 'createdon',
            'cpg_linkedtocoe', 'cpg_curationdurationmonths', 'cpg_referralrules',
          ],
        }),
        Cpg_cpgvisitsService.getAll({
          select: ['cpg_cpgvisitid', 'cpg_name', 'cpg_visitorder'],
          filter: `_cpg_cpg_value eq ${cpgId}`, orderBy: ['cpg_visitorder asc'],
        }),
        Cpg_cpgsuccesscriteriakpisService.getAll({
          select: ['cpg_cpgsuccesscriteriakpiid', 'cpg_name', 'cpg_kpitype', 'cpg_unitformula', 'cpg_benchmarksource', 'cpg_kpidefinition', 'cpg_expectedcoeimpact'],
          filter: `_cpg_cpg_value eq ${cpgId}`,
        }),
        cpgIcd10Links.getForParent(cpgId),
        cpgComprehensiveCare.getForParent(cpgId),
        cpgCoeLinks.getForParent(cpgId),
      ]);
      if (cancelled) return;
      const cpgData = cpgRes.data ?? null;
      setCpg(cpgData);
      const visitList = visitsRes.data ?? [];
      setVisits(visitList);
      setKpis(kpisRes.data ?? []);

      const [icd10All, specialtiesAll, coesAll, subspecialtyRes] = await Promise.all([
        icd10Ids.length ? Cpg_icd10diagnosisesService.getAll({ select: ['cpg_icd10diagnosisid', 'cpg_diagnosisname'] }) : Promise.resolve({ data: [] }),
        (comprehensiveCareIds.length || cpgData?._cpg_specialty_value) ? Crd04_specialtiesesService.getAll({ select: ['crd04_specialtiesid', 'crd04_title'] }) : Promise.resolve({ data: [] }),
        coeIds.length ? Cpg_coesService.getAll({ select: ['cpg_coeid', 'cpg_name'] }) : Promise.resolve({ data: [] }),
        cpgData?._cpg_subspecialty_value
          ? Cpg_subspecialtiesesService.get(cpgData._cpg_subspecialty_value, { select: ['cpg_subspecialtiesid', 'cpg_name'] })
          : Promise.resolve(null),
      ]);
      if (cancelled) return;
      setIcd10Names((icd10All.data ?? []).filter(d => icd10Ids.includes(d.cpg_icd10diagnosisid)).map(d => d.cpg_diagnosisname));
      setComprehensiveCareNames((specialtiesAll.data ?? []).filter(s => comprehensiveCareIds.includes(s.crd04_specialtiesid)).map(s => s.crd04_title));
      setCoeNames((coesAll.data ?? []).filter(c => coeIds.includes(c.cpg_coeid)).map(c => c.cpg_name));
      setSpecialtyName((specialtiesAll.data ?? []).find(s => s.crd04_specialtiesid === cpgData?._cpg_specialty_value)?.crd04_title);
      setSubspecialtyName(subspecialtyRes?.data?.cpg_name);

      const svcEntries = await Promise.all(visitList.map(async v => {
        const res = await Cpg_servicesesService.getAll({
          select: [
            'cpg_servicesid', 'cpg_servicename', 'cpg_needs', '_cpg_product_value', '_cpg_ksaproduct_value', 'cpg_category',
            'cpg_gender', 'cpg_servicequantity', 'cpg_frequency', 'cpg_frequencyunit', 'cpg_duration', 'cpg_durationunit',
          ],
          filter: `_cpg_visit_value eq ${v.cpg_cpgvisitid}`,
        });
        return [v.cpg_cpgvisitid, res.data ?? []] as const;
      }));
      if (cancelled) return;
      setServicesByVisit(Object.fromEntries(svcEntries));

      const allServices = svcEntries.flatMap(([, list]) => list);
      const productIds = allServices.map(s => s._cpg_product_value ?? s._cpg_ksaproduct_value).filter((v): v is string => !!v);
      if (productIds.length > 0) {
        const productList = cpgData?.cpg_region === REGION_EGY
          ? (await Opd_servicesService.getAll({ select: ['opd_serviceid', 'opd_name'] })).data?.map(p => ({ id: p.opd_serviceid, label: p.opd_name })) ?? []
          : cpgData?.cpg_region === REGION_KSA
            ? (await Opd_ksaservicesesService.getAll({ select: ['opd_ksaservicesid', 'opd_newcolumn', 'opd_servicename'] })).data?.map(p => ({ id: p.opd_ksaservicesid, label: p.opd_servicename || p.opd_newcolumn })) ?? []
            : [];
        if (cancelled) return;
        setProductNames(Object.fromEntries(productList.map(p => [p.id, p.label])));
      }
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [cpgId]);

  return (
    <Modal title={cpg?.cpg_cpgname ?? 'CPG Details'} onClose={onClose} wide footer={<button className="btn btn-outline" onClick={onClose}>Close</button>}>
      {loading || !cpg ? (
        <div className="loading-row"><Spinner inline /> Loading…</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="bento">
            <div className="section-title">Basic Information</div>
            <div className="form-grid-3">
              <Field label="Region" value={pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_region, cpg.cpg_region)} />
              <Field label="Specialty" value={specialtyName} />
              <Field label="Subspecialty" value={subspecialtyName} />
              <Field label="Diagnosis Type" value={pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_diagnosistype, cpg.cpg_diagnosistype)} />
              <Field label="Objective Type" value={pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_objectivetype, cpg.cpg_objectivetype)} />
              <Field label="Visit Classification" value={pickLabels(Cpg_cpgsModel.Cpg_cpgscpg_visitclassification, cpg.cpg_visitclassification)} />
              <Field label="Duration" value={cpg.cpg_duration != null ? `${cpg.cpg_duration} ${pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_durationunit, cpg.cpg_durationunit) ?? ''}` : undefined} />
              <Field label="Status" value={pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus, cpg.cpg_cpgstatus)} />
              <Field label="Created On" value={formatDate(cpg.createdon)} />
            </div>
            <Field label="ICD-10 Code Diagnosis" value={icd10Names.length ? icd10Names.join(', ') : undefined} block />
            <Field label="Comprehensive Care (Specialties)" value={comprehensiveCareNames.length ? comprehensiveCareNames.join(', ') : undefined} block />
          </div>

          <div className="bento">
            <div className="section-title">Visits &amp; Services</div>
            {visits.length === 0 && <div className="empty-sub">No visits added.</div>}
            {visits.map(v => (
              <div className="repeat-block" key={v.cpg_cpgvisitid}>
                <div className="repeat-block-hdr"><span className="name">{v.cpg_name}</span></div>
                {(servicesByVisit[v.cpg_cpgvisitid] ?? []).map(s => (
                  <div className="service-card" key={s.cpg_servicesid}>
                    <div className="service-card-hdr"><span className="name">{s.cpg_servicename}</span></div>
                    <div className="form-grid-3">
                      <Field label="Needs" value={pickLabel(Cpg_servicesesModel.Cpg_servicesescpg_needs, s.cpg_needs)} />
                      <Field label="Product" value={productNames[s._cpg_product_value ?? s._cpg_ksaproduct_value ?? '']} />
                      <Field label="Category" value={s.cpg_category} />
                      <Field label="Gender" value={pickLabel(Cpg_servicesesModel.Cpg_servicesescpg_gender, s.cpg_gender)} />
                      <Field label="Quantity" value={s.cpg_servicequantity} />
                      <Field label="Frequency" value={s.cpg_frequency != null ? `${s.cpg_frequency} ${pickLabel(Cpg_servicesesModel.Cpg_servicesescpg_frequencyunit, s.cpg_frequencyunit) ?? ''}` : undefined} />
                      <Field label="Duration" value={s.cpg_duration != null ? `${s.cpg_duration} ${pickLabel(Cpg_servicesesModel.Cpg_servicesescpg_durationunit, s.cpg_durationunit) ?? ''}` : undefined} />
                    </div>
                  </div>
                ))}
                {(servicesByVisit[v.cpg_cpgvisitid] ?? []).length === 0 && <div className="empty-sub">No services in this visit.</div>}
              </div>
            ))}
          </div>

          <div className="bento">
            <div className="section-title">Success Criteria &amp; Clinical Outcomes</div>
            <div className="form-grid-3" style={{ marginBottom: 12 }}>
              <Field label="Linked to COE" value={cpg.cpg_linkedtocoe ? 'Yes' : 'No'} />
              <Field label="Curation Duration (months)" value={cpg.cpg_curationdurationmonths} />
            </div>
            {cpg.cpg_linkedtocoe && <Field label="COEs" value={coeNames.length ? coeNames.join(', ') : undefined} block />}
            <Field label="Referral Rules" value={cpg.cpg_referralrules} block />
            {kpis.length === 0 && <div className="empty-sub" style={{ marginTop: 8 }}>No KPIs added.</div>}
            {kpis.map(k => (
              <div className="service-card" key={k.cpg_cpgsuccesscriteriakpiid}>
                <div className="service-card-hdr"><span className="name">{k.cpg_name}</span></div>
                <div className="form-grid-3">
                  <Field label="KPI Type" value={pickLabel(Cpg_cpgsuccesscriteriakpisModel.Cpg_cpgsuccesscriteriakpiscpg_kpitype, k.cpg_kpitype)} />
                  <Field label="Unit/Formula" value={pickLabel(Cpg_cpgsuccesscriteriakpisModel.Cpg_cpgsuccesscriteriakpiscpg_unitformula, k.cpg_unitformula)} />
                  <Field label="Benchmark Source" value={pickLabel(Cpg_cpgsuccesscriteriakpisModel.Cpg_cpgsuccesscriteriakpiscpg_benchmarksource, k.cpg_benchmarksource)} />
                </div>
                <Field label="KPI Definition" value={k.cpg_kpidefinition} block />
                <Field label="Expected COE Impact" value={k.cpg_expectedcoeimpact} block />
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

function Field({ label, value, block }: { label: string; value?: string | number | null; block?: boolean }) {
  return (
    <div className="form-field" style={block ? { gridColumn: '1 / -1' } : undefined}>
      <label className="field-lbl">{label}</label>
      <div style={{ fontSize: 12, color: 'var(--text-body)' }}>{value === undefined || value === null || value === '' ? '—' : value}</div>
    </div>
  );
}
