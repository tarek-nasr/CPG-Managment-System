export interface CpgRequestFormState {
  id?: string;
  name: string;
  physicianId?: string;
  specialtyId?: string;
  doctorLevel?: number;
  region?: number;
  reasonForRequest?: string;
  suggestedServiceIds: string[];
  icd10Ids: string[];
  linkedToCoe: boolean;
  coeIds: string[];
}

export function emptyCpgRequestForm(): CpgRequestFormState {
  return {
    name: '',
    suggestedServiceIds: [],
    icd10Ids: [],
    linkedToCoe: false,
    coeIds: [],
  };
}
