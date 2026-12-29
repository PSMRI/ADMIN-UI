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
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { Observable, finalize, shareReplay } from 'rxjs';
import { environment } from 'src/environments/environment';

/**
 * Consent audit tools (Common-API customization/consent/dpo/*, forwarded to Consent-API): the audit-log check for
 * the Data Protection Officer and provider admins, and the export of a patient's records for the Data Protection
 * Officer only. Common-API refuses anyone without the role; the menu only hides the screens from them.
 */

/** Who may check the audit log, in lower case. Keep the same as consent.dpo.role-names on Common-API. */
export const AUDIT_ROLE_NAMES = ['dpo', 'provideradmin'];

/** Who may export records, in lower case. Keep the same as consent.dpo.export-role-names on Common-API. */
export const EXPORT_ROLE_NAMES = ['dpo'];

export type AuditProblemType = 'CONTENT_CHANGED' | 'PREDECESSOR_MISSING';

export interface AuditProblem {
  entryId: number;
  /** CENTRAL, VAN:<vanId> or LOCAL. */
  chain: string;
  problem: AuditProblemType;
}

export interface AuditIntegrity {
  intact: boolean;
  entriesChecked: number;
  chainsChecked: number;
  /** UTC. */
  checkedAt?: string | null;
  /** Oldest first, at most 100. */
  problems: AuditProblem[];
  problemsTruncated: boolean;
}

/** Why records are exported. Codes of ExportReason on Consent-API; a fixed list keeps personal data out of the log. */
export const EXPORT_REASONS = [
  { code: 'PATIENT_REQUEST', label: 'Patient asked for their records' },
  { code: 'COMPLAINT', label: 'Complaint or dispute' },
  { code: 'AUDIT', label: 'Audit' },
  { code: 'REGULATOR_REQUEST', label: 'Regulator, court or authority request' },
  { code: 'DATA_BREACH', label: 'Data breach investigation' },
];

export interface ExportCurrentConsent {
  purposeCode: string;
  name: string | null;
  isMandatory: boolean;
  isWithdrawable: boolean;
  status: string;
  validUntil: string | null;
  versionNo: number | null;
}

export interface ExportConsentEvent {
  consentId: string;
  eventType: string;
  consentingParty: string | null;
  noticeVersionId: number | null;
  languageCode: string | null;
  mode: string | null;
  capturedBy: number | null;
  capturedAt: string;
  facilityId: number | null;
  serviceLine: string | null;
  deviceId: string | null;
  syncStatus: string | null;
  purposes: {
    purposeCode: string;
    status: string;
    versionNo: number | null;
    current: boolean;
  }[];
  withdrawalReason: string | null;
  withdrawalRemarks: string | null;
}

export interface ExportProof {
  evidenceId: string;
  consentId: string;
  type: string;
  sha256: string | null;
  contentType: string | null;
  sizeBytes: number | null;
  durationSec?: number | null;
  otpStatus?: string | null;
  maskedPhone?: string | null;
  witnessRelationship?: string | null;
  audioType?: string | null;
  playbackStartedAt?: string | null;
  playbackEndedAt?: string | null;
  playedToEnd?: boolean | null;
  createdAt: string;
}

export interface ExportAuditEntry {
  id: number;
  action: string;
  consentId: string | null;
  purpose: string | null;
  status: string | null;
  initiator: number | null;
  sourceIp: string | null;
  createdAt: string;
  vanId: number | null;
  prevHash: string;
  entryHash: string;
}

export interface ConsentExport {
  beneficiaryRegId: number;
  generatedAt: string;
  /** User ID. */
  generatedBy: number;
  consents: { current: ExportCurrentConsent[]; history: ExportConsentEvent[] };
  proofs: ExportProof[];
  auditEntries: ExportAuditEntry[];
  integrity: AuditIntegrity;
}

@Injectable({
  providedIn: 'root',
})
export class ConsentAuditService {
  private runningCheck: Observable<any> | null = null;

  constructor(
    private http: HttpClient,
    private sessionstorage: SessionStorageService,
  ) {}

  /** True when the logged-in user may check the audit log. */
  canCheckAuditLog(): boolean {
    return this.hasRole(AUDIT_ROLE_NAMES);
  }

  /** True when the logged-in user may export a patient's consent records. */
  canExportRecords(): boolean {
    return this.hasRole(EXPORT_ROLE_NAMES);
  }

  /** Whether the user holds one of the roles in any of their service lines. */
  private hasRole(names: string[]): boolean {
    try {
      const services = JSON.parse(
        this.sessionstorage.getItem('userPriveliges') || '[]',
      );
      return services.some((service: any) =>
        (service?.roles || []).some((role: any) =>
          names.includes(
            String(role?.RoleName ?? '')
              .trim()
              .toLowerCase(),
          ),
        ),
      );
    } catch {
      return false;
    }
  }

  /** A check is still running, perhaps started before the user left the screen. */
  get checking(): boolean {
    return this.runningCheck !== null;
  }

  /**
   * Checks the whole audit log, which can take long. While one check runs, every caller gets that
   * same check, and leaving the screen does not cancel it.
   */
  checkIntegrity(serviceProviderId: number): Observable<any> {
    if (!this.runningCheck) {
      this.runningCheck = this.http
        .post(environment.checkConsentAuditIntegrity, { serviceProviderId })
        .pipe(
          finalize(() => (this.runningCheck = null)),
          shareReplay(1),
        );
    }
    return this.runningCheck;
  }

  /** Every call is itself recorded in the audit log with its reason, so call it only when the user asks. */
  exportPatient(
    serviceProviderId: number,
    beneficiaryRegId: number,
    reason: string,
  ): Observable<any> {
    return this.http.post(environment.exportConsentRecords, {
      serviceProviderId,
      beneficiaryRegId,
      reason,
    });
  }
}
