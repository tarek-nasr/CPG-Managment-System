export interface ServiceFormState {
  key: string;
  id?: string;
  serviceName: string;
  needs?: number;
  productId?: string;
  gender?: number;
  categoryPreview?: string;
  quantity?: number;
  frequencyUnit?: number;
  frequency?: number;
  durationUnit?: number;
  duration?: number;
}

export interface VisitFormState {
  key: string;
  id?: string;
  name: string;
  order: number;
  services: ServiceFormState[];
}

export interface KpiFormState {
  key: string;
  id?: string;
  name: string;
  kpiType?: number;
  definition?: string;
  expectedCoeImpact?: string;
  unitFormula?: number;
  benchmarkSource?: number;
}

export interface CpgFormState {
  cpgStatus?: number;
  region?: number;
  cpgName: string;
  visitClassification: number[];
  diagnosisType?: number;
  objectiveType?: number;
  subspecialtyId?: string;
  specialtyId?: string;
  specialtyName?: string;
  icd10Ids: string[];
  duration?: number;
  durationUnit?: number;
  comprehensiveCareIds: string[];

  visits: VisitFormState[];

  linkedToCoe: boolean;
  coeIds: string[];
  referralRules?: string;
  curationDurationMonths?: number;
  kpis: KpiFormState[];
}

// Global option-set codes confirmed from the Dataverse schema exports (.power/schemas/dataverse).
export const REGION_EGY = 769380000;
export const REGION_KSA = 769380001;
export const CPG_STATUS_DRAFT = 769380000;
export const CPG_STATUS_IN_APPROVAL = 769380001;
export const CPG_STATUS_APPROVED = 769380002;
export const CPG_STATUS_REJECTED = 769380003;
export const REQUEST_STATUS_PENDING = 769380000;

let counter = 0;
export function nextKey(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}`;
}

export function emptyCpgForm(): CpgFormState {
  return {
    cpgName: '',
    visitClassification: [],
    icd10Ids: [],
    comprehensiveCareIds: [],
    visits: [],
    linkedToCoe: false,
    coeIds: [],
    kpis: [],
  };
}
