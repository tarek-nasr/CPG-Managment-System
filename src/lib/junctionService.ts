/**
 * Wrapper around the 7 many-to-many junction tables (Stage 0 of the build plan), now that
 * they exist in Dataverse and have been added as code-app data sources. Each relation exposes
 * `getForParent` (read the currently linked related-record ids for a parent) and `sync`
 * (diff against the desired id list and create/delete junction rows accordingly) so the
 * MultiSelectPicker-based UI never needs to know the junction table's own shape.
 */
import {
  Cpg_cpg_specialtiesesService,
  Cpg_cpg_icd10diagnosisesService,
  Cpg_cpg_ceosService,
  Cpg_cpgrequest_egyservicesService,
  Cpg_cpgrequest_ksaservicesesService,
  Cpg_cpgrequest_icd10diagnosisesService,
  Cpg_coe_cpgrequestsService,
} from '../generated';

export interface JunctionRelation {
  isConfigured: boolean;
  getForParent(parentId: string): Promise<string[]>;
  sync(parentId: string, relatedIds: string[]): Promise<void>;
}

interface JunctionRow {
  id: string;
  relatedId?: string;
}

function makeRelation(config: {
  getRows: (parentId: string) => Promise<JunctionRow[]>;
  create: (parentId: string, relatedId: string) => Promise<void>;
  remove: (rowId: string) => Promise<void>;
}): JunctionRelation {
  return {
    isConfigured: true,
    async getForParent(parentId) {
      const rows = await config.getRows(parentId);
      return rows.map(r => r.relatedId).filter((v): v is string => !!v);
    },
    async sync(parentId, relatedIds) {
      const rows = await config.getRows(parentId);
      const existingRelatedIds = new Set(rows.map(r => r.relatedId));
      const toAdd = relatedIds.filter(id => !existingRelatedIds.has(id));
      const toRemove = rows.filter(r => r.relatedId && !relatedIds.includes(r.relatedId));
      await Promise.all([
        ...toAdd.map(id => config.create(parentId, id)),
        ...toRemove.map(r => config.remove(r.id)),
      ]);
    },
  };
}

export const cpgComprehensiveCare = makeRelation({
  async getRows(parentId) {
    const res = await Cpg_cpg_specialtiesesService.getAll({ filter: `_cpg_cpg_value eq ${parentId}` });
    return (res.data ?? []).map(r => ({ id: r.cpg_cpg_specialtiesid, relatedId: r._cpg_crd04_specialties_value }));
  },
  create: (parentId, relatedId) => Cpg_cpg_specialtiesesService.create({
    cpg_name: 'Comprehensive Care Link',
    'cpg_CPG@odata.bind': `/cpg_cpgs(${parentId})`,
    'cpg_crd04_Specialties@odata.bind': `/crd04_specialtieses(${relatedId})`,
  } as never).then(() => undefined),
  remove: (rowId) => Cpg_cpg_specialtiesesService.delete(rowId),
});

export const cpgIcd10Links = makeRelation({
  async getRows(parentId) {
    const res = await Cpg_cpg_icd10diagnosisesService.getAll({ filter: `_cpg_cpg_value eq ${parentId}` });
    return (res.data ?? []).map(r => ({ id: r.cpg_cpg_icd10diagnosisid, relatedId: r._cpg_icd10diagnosis_value }));
  },
  create: (parentId, relatedId) => Cpg_cpg_icd10diagnosisesService.create({
    cpg_name: 'CPG ICD-10 Link',
    'cpg_CPG@odata.bind': `/cpg_cpgs(${parentId})`,
    'cpg_ICD10Diagnosis@odata.bind': `/cpg_icd10diagnosises(${relatedId})`,
  } as never).then(() => undefined),
  remove: (rowId) => Cpg_cpg_icd10diagnosisesService.delete(rowId),
});

export const cpgCoeLinks = makeRelation({
  async getRows(parentId) {
    const res = await Cpg_cpg_ceosService.getAll({ filter: `_cpg_cpg_value eq ${parentId}` });
    return (res.data ?? []).map(r => ({ id: r.cpg_cpg_ceoid, relatedId: r._cpg_coe_value }));
  },
  create: (parentId, relatedId) => Cpg_cpg_ceosService.create({
    cpg_name: 'CPG COE Link',
    'cpg_CPG@odata.bind': `/cpg_cpgs(${parentId})`,
    'cpg_COE@odata.bind': `/cpg_coes(${relatedId})`,
  } as never).then(() => undefined),
  remove: (rowId) => Cpg_cpg_ceosService.delete(rowId),
});

export const cpgRequestEgyServices = makeRelation({
  async getRows(parentId) {
    const res = await Cpg_cpgrequest_egyservicesService.getAll({ filter: `_cpg_cpgrequest_value eq ${parentId}` });
    return (res.data ?? []).map(r => ({ id: r.cpg_cpgrequest_egyserviceid, relatedId: r._cpg_opd_service_value }));
  },
  create: (parentId, relatedId) => Cpg_cpgrequest_egyservicesService.create({
    cpg_name: 'CPG Request EGY Service Link',
    'cpg_CPGRequest@odata.bind': `/cpg_cpgrequests(${parentId})`,
    'cpg_opd_Service@odata.bind': `/opd_services(${relatedId})`,
  } as never).then(() => undefined),
  remove: (rowId) => Cpg_cpgrequest_egyservicesService.delete(rowId),
});

export const cpgRequestKsaServices = makeRelation({
  async getRows(parentId) {
    const res = await Cpg_cpgrequest_ksaservicesesService.getAll({ filter: `_cpg_cpgrequest_value eq ${parentId}` });
    return (res.data ?? []).map(r => ({ id: r.cpg_cpgrequest_ksaservicesid, relatedId: r._cpg_opd_ksaservices_value }));
  },
  create: (parentId, relatedId) => Cpg_cpgrequest_ksaservicesesService.create({
    cpg_name: 'CPG Request KSA Service Link',
    'cpg_CPGRequest@odata.bind': `/cpg_cpgrequests(${parentId})`,
    'cpg_opd_KSAServices@odata.bind': `/opd_ksaserviceses(${relatedId})`,
  } as never).then(() => undefined),
  remove: (rowId) => Cpg_cpgrequest_ksaservicesesService.delete(rowId),
});

export const cpgRequestIcd10Links = makeRelation({
  async getRows(parentId) {
    const res = await Cpg_cpgrequest_icd10diagnosisesService.getAll({ filter: `_cpg_cpgrequest_value eq ${parentId}` });
    return (res.data ?? []).map(r => ({ id: r.cpg_cpgrequest_icd10diagnosisid, relatedId: r._cpg_icd10diagnosis_value }));
  },
  create: (parentId, relatedId) => Cpg_cpgrequest_icd10diagnosisesService.create({
    cpg_name: 'CPG Request ICD-10 Link',
    'cpg_CPGRequest@odata.bind': `/cpg_cpgrequests(${parentId})`,
    'cpg_ICD10Diagnosis@odata.bind': `/cpg_icd10diagnosises(${relatedId})`,
  } as never).then(() => undefined),
  remove: (rowId) => Cpg_cpgrequest_icd10diagnosisesService.delete(rowId),
});

export const cpgRequestCoeLinks = makeRelation({
  async getRows(parentId) {
    const res = await Cpg_coe_cpgrequestsService.getAll({ filter: `_cpg_cpgrequest_value eq ${parentId}` });
    return (res.data ?? []).map(r => ({ id: r.cpg_coe_cpgrequestid, relatedId: r._cpg_coe_value }));
  },
  create: (parentId, relatedId) => Cpg_coe_cpgrequestsService.create({
    cpg_name: 'COE CPG Request Link',
    'cpg_CPGRequest@odata.bind': `/cpg_cpgrequests(${parentId})`,
    'cpg_COE@odata.bind': `/cpg_coes(${relatedId})`,
  } as never).then(() => undefined),
  remove: (rowId) => Cpg_coe_cpgrequestsService.delete(rowId),
});
