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
import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

// Admin-API consent purpose master (specs/012-admin-consent-purposes/contracts/source-api-doc.md).

export interface ServiceLine {
  serviceID: number;
  serviceName: string;
}

/** One purpose as getPurposes returns it; empty optional fields are left out by the server. */
export interface ConsentPurpose {
  purposeCode: string;
  version: number;
  name: string;
  description?: string;
  legalBasis?: string;
  isMandatory: boolean;
  isWithdrawable: boolean;
  validityDays?: number;
  isActive: boolean;
  serviceLines: ServiceLine[];
  createdBy?: string;
  createdDate?: string;
  modifiedBy?: string;
  lastModDate?: string;
}

/** The fields an admin enters for a purpose. */
export interface PurposeFields {
  purposeCode: string;
  name: string;
  description?: string;
  legalBasis?: string;
  isMandatory: boolean;
  isWithdrawable: boolean;
  validityDays?: number;
  serviceIDs: number[];
}

export interface SavePurposeRequest extends PurposeFields {
  createdBy: string;
}

export interface UpdatePurposeRequest extends PurposeFields {
  version: number;
  modifiedBy: string;
}

export interface ActivatePurposeRequest {
  purposeCode: string;
  active: boolean;
  modifiedBy: string;
}

/** A purpose's name and description in one language; English stays in the purpose itself. */
export interface PurposeTranslation {
  languageCode: string;
  name: string;
  description?: string;
}

export interface SavePurposeTranslationsRequest {
  purposeCode: string;
  createdBy: string;
  translations: PurposeTranslation[];
}

@Injectable({
  providedIn: 'root',
})
export class ConsentPurposeService {
  constructor(private http: HttpClient) {}

  /** Every purpose, or only those mapped to one ID (the open project's, sent as serviceID). */
  getPurposes(serviceID?: number | null): Observable<any> {
    const body = serviceID ? { serviceID } : {};
    return this.http.post(environment.getConsentPurposes, body);
  }

  /** Saves 1–100 new purposes; the server saves all of them or none. */
  savePurposes(rows: SavePurposeRequest[]): Observable<any> {
    return this.http.post(environment.saveConsentPurposes, rows);
  }

  updatePurpose(reqObj: UpdatePurposeRequest): Observable<any> {
    return this.http.post(environment.updateConsentPurpose, reqObj);
  }

  activatePurpose(reqObj: ActivatePurposeRequest): Observable<any> {
    return this.http.post(environment.activateConsentPurpose, reqObj);
  }

  /** The latest version's translations of a purpose, sorted by language. */
  getTranslations(purposeCode: string): Observable<any> {
    return this.http.post(environment.getConsentPurposeTranslations, { purposeCode });
  }

  /** Saves or replaces the listed languages; languages not sent are kept. */
  saveTranslations(reqObj: SavePurposeTranslationsRequest): Observable<any> {
    return this.http.post(environment.saveConsentPurposeTranslations, reqObj);
  }
}
