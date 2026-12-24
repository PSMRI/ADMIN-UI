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
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { newIdempotencyKey } from './consent-configuration.service';

/**
 * The consent review queue (Common-API customization/consent/rights/*, forwarded to Consent-API).
 * A withdrawal opens a WITHDRAWAL_REVIEW; a patient (consent portal) or staff (desk) raises an
 * ERASURE. Flow: OPEN → decide KEEP → CLOSED, or OPEN → decide ANONYMISE / DELETE →
 * ACTION_PENDING → complete → CLOSED.
 */
export type RightsRequestType = 'WITHDRAWAL_REVIEW' | 'ERASURE';
export type RightsStatus = 'OPEN' | 'ACTION_PENDING' | 'CLOSED';
export type RightsDecision = 'KEEP' | 'ANONYMISE' | 'DELETE';
export type RightsChannel = 'SYSTEM' | 'STAFF' | 'PORTAL';

export const RIGHTS_PAGE_SIZE_MAX = 100;
export const LEGAL_REASON_MAX = 500;
export const RIGHTS_NOTE_MAX = 1000;

/** One row of the queue. An empty purposeCodes means all of the patient's data. */
export interface RightsRequestSummary {
  referenceNo: string;
  requestType: RightsRequestType;
  channel: RightsChannel;
  beneficiaryRegId: number;
  consentId: string | null;
  purposeCodes: string[];
  serviceLine: string | null;
  status: RightsStatus;
  decision: RightsDecision | null;
  raisedAt: string;
  dueAt: string;
  overdue: boolean;
}

/** One request in full. The *By fields are user IDs. */
export interface RightsRequestDetail extends RightsRequestSummary {
  beneficiaryName: string | null;
  providerServiceMapId?: number | null;
  facilityId?: number | null;
  requestedBy: number | null;
  remarks: string | null;
  legalReason: string | null;
  decisionNote: string | null;
  decidedBy: number | null;
  decidedAt: string | null;
  completionNote: string | null;
  completedBy: number | null;
  completedAt: string | null;
}

export interface RightsRequestPage {
  items: RightsRequestSummary[];
  page: number;
  size: number;
  total: number;
}

export interface RightsListFilter {
  status?: RightsStatus | null;
  type?: RightsRequestType | null;
  /** From 0. */
  page?: number;
  /** 1–100; the server uses 20 when left out. */
  size?: number;
}

export interface RightsDecisionInput {
  decision: RightsDecision;
  /** Required for KEEP. */
  legalReason?: string;
  note?: string;
}

/** The body without empty optional fields. */
function compact<T extends object>(body: T): Partial<T> {
  const out: Partial<T> = {};
  (Object.keys(body) as (keyof T)[]).forEach((k) => {
    const v: unknown = body[k];
    const value = typeof v === 'string' ? v.trim() : v;
    if (value !== null && value !== undefined && value !== '') {
      out[k] = value as T[keyof T];
    }
  });
  return out;
}

@Injectable({
  providedIn: 'root',
})
export class ConsentRightsService {
  constructor(private http: HttpClient) {}

  list(serviceProviderId: number, filter: RightsListFilter = {}): Observable<any> {
    return this.http.post(
      environment.listConsentRightsRequests,
      compact({ serviceProviderId, ...filter }),
    );
  }

  get(serviceProviderId: number, referenceNo: string): Observable<any> {
    return this.http.post(environment.getConsentRightsRequest, {
      serviceProviderId,
      referenceNo,
    });
  }

  /** Each call (one click) sends a new Idempotency-Key. */
  decide(
    serviceProviderId: number,
    referenceNo: string,
    input: RightsDecisionInput,
    idempotencyKey: string = newIdempotencyKey(),
  ): Observable<any> {
    const body = compact({
      serviceProviderId,
      referenceNo,
      decision: input.decision,
      legalReason: input.legalReason,
      note: input.note,
    });
    return this.http.post(environment.decideConsentRightsRequest, body, {
      headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey }),
    });
  }

  /** The anonymisation or deletion was done; the note says what. */
  complete(
    serviceProviderId: number,
    referenceNo: string,
    note: string,
    idempotencyKey: string = newIdempotencyKey(),
  ): Observable<any> {
    return this.http.post(
      environment.completeConsentRightsRequest,
      { serviceProviderId, referenceNo, note: note.trim() },
      { headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey }) },
    );
  }
}
