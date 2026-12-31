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

import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ConfigService } from '../config/config.service';

export interface IncentiveApiResponse<T> {
  data: T;
  statusCode: number;
  errorMessage: string;
  status: string;
}

export interface IncentiveFilterOptions {
  states: { stateId: number; stateName: string }[];
  districts: { districtId: number; districtName: string; stateId: number }[];
  groups: string[];
  activities: {
    id: number;
    activityName: string;
    groupName: string;
    stateCode: number;
  }[];
  approvalStatuses: { code: number; label: string }[];
}

export interface IncentiveMasterRow {
  id: number;
  activityName: string;
  description: string;
  groupName: string;
  groupCategoryName: string;
  paymentParameter: string;
  rate: number;
  stateCode: number;
  districtCode: number;
  fmrCode: string;
  fmrCodeOld: string;
  stateActivityCode: number;
  isDefaultActivity: boolean;
  isDeleted: boolean;
  createdDate: string;
  createdBy: string;
  updatedDate: string;
  updatedBy: string;
  recordCount: number;
  totalAmount: number;
}

export interface IncentiveRecordRow {
  id: number;
  activityId: number;
  activityName: string;
  activityDescription: string;
  groupName: string;
  stateActivityCode: number;
  fmrCode: string;
  ashaId: number;
  ashaName: string;
  ashaUserName: string;
  ashaEmployeeId: string;
  stateName: string;
  districtName: string;
  benId: number;
  benName: string;
  amount: number;
  startDate: string;
  endDate: string;
  createdDate: string;
  createdBy: string;
  approvalStatus: number;
  approvalStatusLabel: string;
  isEligible: boolean;
  isClaimed: boolean;
  claimedDate: string;
  approvalDate: string;
  verifiedByUserName: string;
  reason: string;
  otherReason: string;
  isDefaultActivity: boolean;
  docCount: number;
}

export interface IncentiveRecordTotals {
  totalRecords: number;
  totalAmount: number;
  eligibleRecords: number;
  recordsWithDoc: number;
  ashaCount: number;
  approved: number;
  verified: number;
  pending: number;
  rejected: number;
}

export interface IncentiveRecordPage {
  rows: IncentiveRecordRow[];
  totals: IncentiveRecordTotals;
  pageNo: number;
  pageSize: number;
}

export interface IncentiveAshaRow {
  ashaId: number;
  ashaName: string;
  ashaUserName: string;
  ashaEmployeeId: string;
  stateName: string;
  districtName: string;
  records: number;
  amount: number;
  eligibleRecords: number;
  recordsWithDoc: number;
  approved: number;
  verified: number;
  pending: number;
  rejected: number;
  claimed: number;
  lastRecordDate: string;
}

export interface IncentiveAshaPage {
  rows: IncentiveAshaRow[];
  total: number;
  pageNo: number;
  pageSize: number;
}

export interface IncentiveDocRow {
  id: number;
  incentiveRecordId: number;
  benId: number;
  benName: string;
  sourceTable: string;
  doc: string;
  createdDate: string;
}

export interface IncentiveDocs {
  record: IncentiveRecordRow;
  docs: IncentiveDocRow[];
}

export interface SsdCandidate {
  id: number;
  activityName: string;
  description: string;
  groupName: string;
  rate: number;
  stateActivityCode: number | null;
  score: number;
  rateDiffers: boolean;
}

export type SsdMatchStatus =
  | 'MATCHED'
  | 'CODE_MATCH_DESC_DIFF'
  | 'DESC_MATCH'
  | 'NOT_IN_MASTER';

export interface SsdCompareRow {
  ssdActivityId: number;
  activityName: string;
  purpose: string;
  componentId: number;
  amount: number;
  ssdStatus: string;
  active: boolean;
  status: SsdMatchStatus;
  candidates: SsdCandidate[];
}

export interface SsdCompare {
  stateCode: number;
  ssdCount: number;
  masterCount: number;
  summary: Record<SsdMatchStatus, number>;
  notInSsdCount: number;
  rows: SsdCompareRow[];
  notInSsd: SsdCandidate[];
}

export interface SsdAddRequest {
  ssdActivityId: number;
  activityName: string;
  description: string;
  groupName: string;
  stateCode: number;
  rate: number;
  paymentParameter?: string;
}

/** Fields of an incentive master activity that can be edited; only the fields sent change. */
export interface IncentiveMasterUpdate {
  id: number;
  activityName?: string;
  description?: string | null;
  rate?: number;
  paymentParameter?: string | null;
  groupName?: string;
  groupCategoryName?: string | null;
  fmrCode?: string | null;
  fmrCodeOld?: string | null;
  stateActivityCode?: number | null;
  isDefaultActivity?: boolean;
  isDeleted?: boolean;
}

/** Admin API /incentive: FLW incentives of all ASHAs, and editing of the incentive master. */
@Injectable({ providedIn: 'root' })
export class IncentiveAdminService {
  constructor(
    private http: HttpClient,
    private basepaths: ConfigService,
  ) {}

  private url(path: string): string {
    return this.basepaths.getAdminBaseUrl() + 'incentive/' + path;
  }

  private params(filters: Record<string, unknown>): HttpParams {
    let p = new HttpParams();
    Object.keys(filters || {}).forEach((k) => {
      const v = filters[k];
      if (v !== null && v !== undefined && v !== '') {
        p = p.set(k, String(v));
      }
    });
    return p;
  }

  getFilters(): Observable<IncentiveApiResponse<IncentiveFilterOptions>> {
    return this.http.get<IncentiveApiResponse<IncentiveFilterOptions>>(
      this.url('filters'),
    );
  }

  getMaster(
    filters: Record<string, unknown>,
  ): Observable<IncentiveApiResponse<IncentiveMasterRow[]>> {
    return this.http.get<IncentiveApiResponse<IncentiveMasterRow[]>>(
      this.url('master'),
      { params: this.params(filters) },
    );
  }

  getRecords(
    filters: Record<string, unknown>,
  ): Observable<IncentiveApiResponse<IncentiveRecordPage>> {
    return this.http.get<IncentiveApiResponse<IncentiveRecordPage>>(
      this.url('records'),
      { params: this.params(filters) },
    );
  }

  getAshaSummary(
    filters: Record<string, unknown>,
  ): Observable<IncentiveApiResponse<IncentiveAshaPage>> {
    return this.http.get<IncentiveApiResponse<IncentiveAshaPage>>(
      this.url('ashaSummary'),
      { params: this.params(filters) },
    );
  }

  compareSsd(
    stateCode: number | null,
  ): Observable<IncentiveApiResponse<SsdCompare>> {
    return this.http.get<IncentiveApiResponse<SsdCompare>>(
      this.url('ssd/compare'),
      {
        params: this.params({ stateCode }),
      },
    );
  }

  updateSsdCode(
    activityId: number,
    ssdActivityId: number,
  ): Observable<IncentiveApiResponse<unknown>> {
    return this.http.post<IncentiveApiResponse<unknown>>(
      this.url('ssd/updateCode'),
      {
        activityId,
        ssdActivityId,
      },
    );
  }

  updateMaster(
    req: IncentiveMasterUpdate,
  ): Observable<IncentiveApiResponse<unknown>> {
    return this.http.post<IncentiveApiResponse<unknown>>(
      this.url('master/update'),
      req,
    );
  }

  addSsdActivity(
    req: SsdAddRequest,
  ): Observable<IncentiveApiResponse<unknown>> {
    return this.http.post<IncentiveApiResponse<unknown>>(
      this.url('ssd/add'),
      req,
    );
  }

  getDocs(recordId: number): Observable<IncentiveApiResponse<IncentiveDocs>> {
    return this.http.get<IncentiveApiResponse<IncentiveDocs>>(
      this.url('records/' + recordId + '/docs'),
    );
  }
}
