import type { PatientProfile } from "../types.js";
import { DEFAULT_PATIENT_ID } from "./constants.js";

// Demo patient directory, ported verbatim from the original prototype.
export const PATIENT_PROFILES: Record<string, PatientProfile> = {
  pat_cardiac_demo: {
    name: "Jordan Lee",
    age: 58,
    specialty: "Cardiology",
    condition: "Post-surgical cardiac recovery",
  },
};

export function getProfile(patientId: string | null): PatientProfile {
  return PATIENT_PROFILES[patientId ?? ""] ?? PATIENT_PROFILES[DEFAULT_PATIENT_ID];
}
