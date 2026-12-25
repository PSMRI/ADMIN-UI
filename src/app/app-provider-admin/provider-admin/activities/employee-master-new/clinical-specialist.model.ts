/*
 * AMRIT – Accessible Medical Records via Integrated Technology
 * Integrated EHR (Electronic Health Records) Solution
 *
 * Copyright (C) "Piramal Swasthya Management and Research Institute"
 *
 * This file is part of AMRIT.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see https://www.gnu.org/licenses/.
 */

/**
 * MCI/NMC numbers have no national format; each State Medical Council
 * issues its own. Allowed: letters and digits, separated by single / or -
 * (no spaces). A trailing separator is tolerated and dropped on save.
 */
export const MCI_NMC_PATTERN = /^[A-Za-z0-9]+([/-][A-Za-z0-9]+)*[/-]?$/;

/** Specialisations for the dropdown; the label is what gets saved. */
export const SPECIALIST_TYPES: { code: string; label: string }[] = [
  {
    code: 'PULMONOLOGY_PULMONARY_OR_RESPIRATORY_MEDICINE',
    label: 'Pulmonology/ Pulmonary or Respiratory Medicine',
  },
  { code: 'TB_CHEST_DISEASES', label: 'TB & Chest Diseases' },
  { code: 'RADIOLOGY_RADIO_DIAGNOSIS', label: 'Radiology/ Radio-Diagnosis' },
  { code: 'INTERVENTIONAL_PULMONOLOGY', label: 'Interventional Pulmonology' },
  { code: 'GENERAL_MEDICINE', label: 'General Medicine' },
  { code: 'PAEDIATRICS', label: 'Paediatrics' },
  { code: 'ANAESTHESIOLOGY', label: 'Anaesthesiology' },
  { code: 'EMERGENCY_MEDICINE', label: 'Emergency Medicine' },
  { code: 'FAMILY_MEDICINE', label: 'Family Medicine' },
  { code: 'TRANSFUSION_MEDICINE', label: 'Transfusion Medicine' },
  { code: 'CRITICAL_CARE_ICU_MEDICINE', label: 'Critical Care / ICU Medicine' },
  { code: 'GENERAL_SURGERY', label: 'General Surgery' },
  { code: 'ENT', label: 'ENT' },
  { code: 'OBSTETRICS_GYNAECOLOGY', label: 'Obstetrics & Gynaecology' },
  {
    code: 'COMMUNITY_MEDICINE_SOCIAL_PREVENTIVE_MEDICINE',
    label: 'Community Medicine/ Social & Preventive Medicine',
  },
  { code: 'HOSPITAL_ADMINISTRATION', label: 'Hospital Administration' },
  { code: 'PALLIATIVE_MEDICINE', label: 'Palliative Medicine' },
  { code: 'PATHOLOGY', label: 'Pathology' },
  { code: 'MICROBIOLOGY', label: 'Microbiology' },
  { code: 'PHARMACOLOGY', label: 'Pharmacology' },
  {
    code: 'FORENSIC_MEDICINE_TOXICOLOGY',
    label: 'Forensic Medicine & Toxicology',
  },
  { code: 'ANATOMY', label: 'Anatomy' },
  { code: 'PHYSIOLOGY', label: 'Physiology' },
  { code: 'BIOCHEMISTRY', label: 'Biochemistry' },
  { code: 'ORTHOPAEDICS', label: 'Orthopaedics' },
  { code: 'OPHTHALMOLOGY', label: 'Ophthalmology' },
  { code: 'DERMATOLOGY_DVL', label: 'Dermatology (DVL)' },
  { code: 'NUCLEAR_MEDICINE', label: 'Nuclear Medicine' },
  {
    code: 'PHYSICAL_MEDICINE_REHABILITATION_PMR',
    label: 'Physical Medicine & Rehabilitation (PMR)',
  },
  { code: 'OTHER_SPECIALIZATION', label: 'Other Specialization' },
];

/** A camp: an MMU van from stoptb/team/vans, or one saved on a mapping. */
export interface Camp {
  vanID: number;
  vanName: string;
  vehicalNo?: string | null;
}

export function campLabel(camp: Camp): string {
  return camp.vehicalNo ? `${camp.vanName} (${camp.vehicalNo})` : camp.vanName;
}

/** The data of a { statusCode, data } reply, when it is a list. */
export function replyList<T>(res: any): T[] {
  const body = res?.data;
  return Array.isArray(body) ? body : [];
}

/** '' and whitespace become null; anything else is trimmed. */
export function trimOrNull(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

/** Drops the trailing / or - the MCI/NMC pattern tolerates while typing. */
export function normaliseMciNmc(value: unknown): string | null {
  return trimOrNull(
    String(value ?? '')
      .trim()
      .replace(/[/-]$/, ''),
  );
}
