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

/** A language the consent message can be shown and played in. */
export interface ConsentLanguage {
  /** ISO 639-1 code, or ISO 639-3 where there is none (Bodo, Dogri, Konkani, ...). */
  code: string;
  name: string;
  nativeName: string;
  /** Every project shows it; it cannot be turned off. */
  mandatory: boolean;
}

/** English: written in the purpose / message itself; other languages are entered separately. */
export const SOURCE_LANGUAGE_CODE = 'en';

/** English and Hindi are offered in every project. */
export const MANDATORY_LANGUAGES = ['en', 'hi'];

/** English and the 22 languages of the Eighth Schedule: the required two first, then by name. */
export const CONSENT_LANGUAGES: ConsentLanguage[] = [
  ['en', 'English', 'English'],
  ['hi', 'Hindi', 'हिन्दी'],
  ['as', 'Assamese', 'অসমীয়া'],
  ['bn', 'Bengali', 'বাংলা'],
  ['brx', 'Bodo', 'बड़ो'],
  ['doi', 'Dogri', 'डोगरी'],
  ['gu', 'Gujarati', 'ગુજરાતી'],
  ['kn', 'Kannada', 'ಕನ್ನಡ'],
  ['ks', 'Kashmiri', 'کٲشُر'],
  ['gom', 'Konkani', 'कोंकणी'],
  ['mai', 'Maithili', 'मैथिली'],
  ['ml', 'Malayalam', 'മലയാളം'],
  ['mni', 'Manipuri', 'মণিপুরী'],
  ['mr', 'Marathi', 'मराठी'],
  ['ne', 'Nepali', 'नेपाली'],
  ['or', 'Odia', 'ଓଡ଼ିଆ'],
  ['pa', 'Punjabi', 'ਪੰਜਾਬੀ'],
  ['sa', 'Sanskrit', 'संस्कृतम्'],
  ['sat', 'Santali', 'ᱥᱟᱱᱛᱟᱲᱤ'],
  ['sd', 'Sindhi', 'سنڌي'],
  ['ta', 'Tamil', 'தமிழ்'],
  ['te', 'Telugu', 'తెలుగు'],
  ['ur', 'Urdu', 'اردو'],
].map(([code, name, nativeName]) => ({
  code,
  name,
  nativeName,
  mandatory: MANDATORY_LANGUAGES.includes(code),
}));

/** Languages written right to left. */
export const RTL_LANGUAGES = ['ks', 'sd', 'ur'];

/** The English name of a language; the code itself for one not in the list. */
export function languageName(code: string): string {
  return CONSENT_LANGUAGES.find((l) => l.code === code)?.name || code;
}

/**
 * The project's languages as saved: the required ones always included, no repeats, in list order.
 * A code not in the list (an older configuration) is kept, after the known ones.
 */
export function withMandatoryLanguages(codes: string[] | null | undefined): string[] {
  const chosen = new Set([...MANDATORY_LANGUAGES, ...(codes || []).filter((c) => !!c)]);
  const known = CONSENT_LANGUAGES.map((l) => l.code).filter((c) => chosen.has(c));
  const unknown = [...chosen].filter((c) => !known.includes(c));
  return [...known, ...unknown];
}
