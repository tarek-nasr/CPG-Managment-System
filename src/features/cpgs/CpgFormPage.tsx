import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Cpg_cpgsService, Cpg_cpgvisitsService, Cpg_servicesesService, Cpg_cpgsuccesscriteriakpisService, Cpg_cpgsModel,
} from '../../generated';
import { useToast } from '../../lib/toast';
import { pickLabel } from '../../lib/optionLabels';
import { Spinner, ButtonContent } from '../../components/Spinner';
import { cpgIcd10Links, cpgComprehensiveCare, cpgCoeLinks } from '../../lib/junctionService';
import { BasicInfoSection } from './sections/BasicInfoSection';
import { VisitsServicesSection } from './sections/VisitsServicesSection';
import { SuccessCriteriaSection } from './sections/SuccessCriteriaSection';
import { SelectApproverModal } from './SelectApproverModal';
import { emptyCpgForm, nextKey, REGION_EGY, REGION_KSA, CPG_STATUS_DRAFT, CPG_STATUS_IN_APPROVAL, CPG_STATUS_APPROVED, type CpgFormState } from './cpgFormTypes';

export function CpgFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  const prefill = location.state as { region?: number; specialtyId?: string; specialtyName?: string } | null;

  const [form, setForm] = useState<CpgFormState>(() => ({
    ...emptyCpgForm(),
    ...(prefill && !isEdit ? { region: prefill.region, specialtyId: prefill.specialtyId, specialtyName: prefill.specialtyName } : {}),
  }));
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [showApproverModal, setShowApproverModal] = useState(false);

  const originalVisitIds = useRef<Set<string>>(new Set());
  const originalServiceIdsByVisit = useRef<Record<string, Set<string>>>({});
  const originalKpiIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function load() {
      const [cpgRes, visitsRes, kpisRes, icd10Ids, comprehensiveCareIds, coeIds] = await Promise.all([
        Cpg_cpgsService.get(id!, {
          select: [
            'cpg_cpgid', 'cpg_cpgname', 'cpg_region', 'cpg_visitclassification', 'cpg_diagnosistype', 'cpg_objectivetype',
            '_cpg_subspecialty_value', '_cpg_specialty_value', 'cpg_duration', 'cpg_durationunit',
            'cpg_linkedtocoe', 'cpg_referralrules', 'cpg_curationdurationmonths', 'cpg_cpgstatus',
          ],
        }),
        Cpg_cpgvisitsService.getAll({
          select: ['cpg_cpgvisitid', 'cpg_name', 'cpg_visitorder'],
          filter: `_cpg_cpg_value eq ${id}`, orderBy: ['cpg_visitorder asc'],
        }),
        Cpg_cpgsuccesscriteriakpisService.getAll({
          select: ['cpg_cpgsuccesscriteriakpiid', 'cpg_name', 'cpg_kpitype', 'cpg_kpidefinition', 'cpg_expectedcoeimpact', 'cpg_unitformula', 'cpg_benchmarksource'],
          filter: `_cpg_cpg_value eq ${id}`,
        }),
        cpgIcd10Links.getForParent(id!),
        cpgComprehensiveCare.getForParent(id!),
        cpgCoeLinks.getForParent(id!),
      ]);
      if (cancelled || !cpgRes.data) return;
      const cpg = cpgRes.data;
      const visitList = visitsRes.data ?? [];
      originalVisitIds.current = new Set(visitList.map(v => v.cpg_cpgvisitid));

      const visitsWithServices = await Promise.all(visitList.map(async v => {
        const svcRes = await Cpg_servicesesService.getAll({
          select: [
            'cpg_servicesid', 'cpg_servicename', 'cpg_needs', '_cpg_product_value', '_cpg_ksaproduct_value', 'cpg_gender', 'cpg_category',
            'cpg_servicequantity', 'cpg_frequencyunit', 'cpg_frequency', 'cpg_durationunit', 'cpg_duration',
          ],
          filter: `_cpg_visit_value eq ${v.cpg_cpgvisitid}`,
        });
        const services = svcRes.data ?? [];
        originalServiceIdsByVisit.current[v.cpg_cpgvisitid] = new Set(services.map(s => s.cpg_servicesid));
        return {
          key: nextKey('visit'),
          id: v.cpg_cpgvisitid,
          name: v.cpg_name,
          order: v.cpg_visitorder ?? 1,
          services: services.map(s => ({
            key: nextKey('service'),
            id: s.cpg_servicesid,
            serviceName: s.cpg_servicename,
            needs: s.cpg_needs,
            productId: s._cpg_product_value ?? s._cpg_ksaproduct_value,
            gender: s.cpg_gender,
            categoryPreview: s.cpg_category,
            quantity: s.cpg_servicequantity,
            frequencyUnit: s.cpg_frequencyunit,
            frequency: s.cpg_frequency,
            durationUnit: s.cpg_durationunit,
            duration: s.cpg_duration,
          })),
        };
      }));

      const kpiList = kpisRes.data ?? [];
      originalKpiIds.current = new Set(kpiList.map(k => k.cpg_cpgsuccesscriteriakpiid));

      if (cancelled) return;
      setForm({
        cpgStatus: cpg.cpg_cpgstatus,
        region: cpg.cpg_region,
        cpgName: cpg.cpg_cpgname,
        visitClassification: cpg.cpg_visitclassification ?? [],
        diagnosisType: cpg.cpg_diagnosistype,
        objectiveType: cpg.cpg_objectivetype,
        subspecialtyId: cpg._cpg_subspecialty_value,
        specialtyId: cpg._cpg_specialty_value,
        icd10Ids,
        duration: cpg.cpg_duration,
        durationUnit: cpg.cpg_durationunit,
        comprehensiveCareIds,
        visits: visitsWithServices,
        linkedToCoe: !!cpg.cpg_linkedtocoe,
        coeIds,
        referralRules: cpg.cpg_referralrules,
        curationDurationMonths: cpg.cpg_curationdurationmonths,
        kpis: kpiList.map(k => ({
          key: nextKey('kpi'),
          id: k.cpg_cpgsuccesscriteriakpiid,
          name: k.cpg_name,
          kpiType: k.cpg_kpitype,
          definition: k.cpg_kpidefinition,
          expectedCoeImpact: k.cpg_expectedcoeimpact,
          unitFormula: k.cpg_unitformula,
          benchmarkSource: k.cpg_benchmarksource,
        })),
      });
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [id]);

  function patch(p: Partial<CpgFormState>) {
    setForm(prev => ({ ...prev, ...p }));
  }

  async function save(targetStatus: number, approverId?: string) {
    if (!form.cpgName.trim()) {
      toast('CPG Name is required', undefined, 'alert');
      return;
    }
    setSaving(true);
    try {
      const cpgPayload = {
        cpg_cpgname: form.cpgName,
        cpg_region: form.region,
        cpg_visitclassification: form.visitClassification,
        cpg_diagnosistype: form.diagnosisType,
        cpg_objectivetype: form.objectiveType,
        cpg_duration: form.duration,
        cpg_durationunit: form.durationUnit,
        cpg_linkedtocoe: form.linkedToCoe,
        cpg_referralrules: form.referralRules,
        cpg_curationdurationmonths: form.curationDurationMonths,
        cpg_cpgstatus: targetStatus,
        ...(form.subspecialtyId ? { 'cpg_SubSpecialty@odata.bind': `/cpg_subspecialtieses(${form.subspecialtyId})` } : {}),
        ...(form.specialtyId ? { 'cpg_Specialty@odata.bind': `/crd04_specialtieses(${form.specialtyId})` } : {}),
        ...(approverId ? { 'cpg_CPGApprover@odata.bind': `/cpg_cpgapprovers(${approverId})` } : {}),
      };

      let cpgId = id;
      if (isEdit && cpgId) {
        const res = await Cpg_cpgsService.update(cpgId, cpgPayload as never);
        if (!res.success) throw new Error(res.error?.message ?? 'Failed to update CPG');
      } else {
        const res = await Cpg_cpgsService.create(cpgPayload as never);
        if (!res.success || !res.data) throw new Error(res.error?.message ?? 'Failed to create CPG');
        cpgId = res.data.cpg_cpgid;
      }

      // Visits & services
      const currentVisitIds = new Set<string>();
      for (const visit of form.visits) {
        const visitPayload = {
          cpg_name: visit.name,
          cpg_visitorder: visit.order,
          'cpg_CPG@odata.bind': `/cpg_cpgs(${cpgId})`,
        };
        let visitId = visit.id;
        if (visitId) {
          await Cpg_cpgvisitsService.update(visitId, visitPayload as never);
        } else {
          const res = await Cpg_cpgvisitsService.create(visitPayload as never);
          visitId = res.data?.cpg_cpgvisitid;
        }
        if (!visitId) continue;
        currentVisitIds.add(visitId);

        const currentServiceIds = new Set<string>();
        for (const service of visit.services) {
          const servicePayload = {
            cpg_servicename: service.serviceName,
            cpg_needs: service.needs,
            cpg_gender: service.gender,
            cpg_servicequantity: service.quantity,
            cpg_frequencyunit: service.frequencyUnit,
            cpg_frequency: service.frequency,
            cpg_durationunit: service.durationUnit,
            cpg_duration: service.duration,
            'cpg_Visit@odata.bind': `/cpg_cpgvisits(${visitId})`,
            ...(service.productId && form.region === REGION_EGY ? { 'cpg_Product@odata.bind': `/opd_services(${service.productId})` } : {}),
            ...(service.productId && form.region === REGION_KSA ? { 'cpg_KSAProduct@odata.bind': `/opd_ksaserviceses(${service.productId})` } : {}),
          };
          let serviceId = service.id;
          if (serviceId) {
            await Cpg_servicesesService.update(serviceId, servicePayload as never);
          } else {
            const res = await Cpg_servicesesService.create(servicePayload as never);
            serviceId = res.data?.cpg_servicesid;
          }
          if (serviceId) currentServiceIds.add(serviceId);
        }
        const originalServices = originalServiceIdsByVisit.current[visitId] ?? new Set<string>();
        for (const removedId of originalServices) {
          if (!currentServiceIds.has(removedId)) await Cpg_servicesesService.delete(removedId);
        }
      }
      for (const removedVisitId of originalVisitIds.current) {
        if (!currentVisitIds.has(removedVisitId)) {
          const orphanServices = originalServiceIdsByVisit.current[removedVisitId] ?? new Set<string>();
          for (const svcId of orphanServices) await Cpg_servicesesService.delete(svcId);
          await Cpg_cpgvisitsService.delete(removedVisitId);
        }
      }

      // KPIs
      const currentKpiIds = new Set<string>();
      for (const kpi of form.kpis) {
        const kpiPayload = {
          cpg_name: kpi.name,
          cpg_kpitype: kpi.kpiType,
          cpg_kpidefinition: kpi.definition,
          cpg_expectedcoeimpact: kpi.expectedCoeImpact,
          cpg_unitformula: kpi.unitFormula,
          cpg_benchmarksource: kpi.benchmarkSource,
          'cpg_CPG@odata.bind': `/cpg_cpgs(${cpgId})`,
        };
        let kpiId = kpi.id;
        if (kpiId) {
          await Cpg_cpgsuccesscriteriakpisService.update(kpiId, kpiPayload as never);
        } else {
          const res = await Cpg_cpgsuccesscriteriakpisService.create(kpiPayload as never);
          kpiId = res.data?.cpg_cpgsuccesscriteriakpiid;
        }
        if (kpiId) currentKpiIds.add(kpiId);
      }
      for (const removedId of originalKpiIds.current) {
        if (!currentKpiIds.has(removedId)) await Cpg_cpgsuccesscriteriakpisService.delete(removedId);
      }

      // Junction relations (no-op until Stage 0 tables exist)
      if (cpgId) {
        await Promise.all([
          cpgIcd10Links.sync(cpgId, form.icd10Ids),
          cpgComprehensiveCare.sync(cpgId, form.comprehensiveCareIds),
          cpgCoeLinks.sync(cpgId, form.coeIds),
        ]);
      }

      toast(targetStatus === CPG_STATUS_DRAFT ? 'Saved as Draft' : 'Submitted for Approval', form.cpgName, 'success');
      navigate('/');
    } catch (e) {
      toast('Failed to save CPG', e instanceof Error ? e.message : undefined, 'alert');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="loading-row"><Spinner inline /> Loading CPG…</div>;
  }

  const isLocked = isEdit && (form.cpgStatus === CPG_STATUS_IN_APPROVAL || form.cpgStatus === CPG_STATUS_APPROVED);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{isEdit ? 'Edit CPG' : 'Create CPG'}</h1>
          <div className="sub">{form.cpgName || 'Untitled CPG'}</div>
        </div>
      </div>
      <div className="page-body">
        {isLocked && (
          <div className="hint-box warn" style={{ marginBottom: 18 }}>
            This CPG is {pickLabel(Cpg_cpgsModel.Cpg_cpgscpg_cpgstatus, form.cpgStatus)} and can no longer be edited.
          </div>
        )}
        <fieldset disabled={isLocked} style={{ border: 0, margin: 0, padding: 0 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <BasicInfoSection value={form} onChange={patch} />
            <VisitsServicesSection value={form} onChange={patch} />
            <SuccessCriteriaSection value={form} onChange={patch} />
          </div>
        </fieldset>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 18 }}>
          <button className="btn btn-outline" disabled={saving} onClick={() => navigate('/')}>{isLocked ? 'Back' : 'Cancel'}</button>
          {!isLocked && (
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-outline" disabled={saving} onClick={() => save(CPG_STATUS_DRAFT)}><ButtonContent loading={saving}>Save as Draft</ButtonContent></button>
              <button className="btn btn-primary" disabled={saving} onClick={() => setShowApproverModal(true)}><ButtonContent loading={saving}>Submit for Approval</ButtonContent></button>
            </div>
          )}
        </div>
      </div>

      {showApproverModal && (
        <SelectApproverModal
          cpgRegion={form.region}
          cpgSpecialty={form.specialtyId}
          onClose={() => setShowApproverModal(false)}
          onConfirm={approverId => {
            setShowApproverModal(false);
            save(CPG_STATUS_IN_APPROVAL, approverId);
          }}
        />
      )}
    </>
  );
}
