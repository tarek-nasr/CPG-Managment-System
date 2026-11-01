export interface CpgRequestFormState {
  id?: string;
  name: string;
  physicianId?: string;
  specialtyId?: string;
  doctorLevel?: number;
  region?: number;
  reasonForRequest?: string;
  icd10Ids: string[];
  linkedToCoe: boolean;
  coeIds: string[];
}

export function emptyCpgRequestForm(): CpgRequestFormState {
  return {
    name: '',
    icd10Ids: [],
    linkedToCoe: false,
    coeIds: [],
  };
}
