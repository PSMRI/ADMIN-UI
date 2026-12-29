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
import { Component, OnDestroy } from '@angular/core';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { Subscription } from 'rxjs';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import * as XLSX from 'xlsx';
import {
  ConsentAuditService,
  ConsentExport,
  EXPORT_REASONS,
} from '../services/consent-audit.service';
import { exportFileName, exportWorkbook } from './consent-export-file';

export const DOWNLOAD_WARNING =
  'This file contains personal data. Share it only with authorised persons, and delete it when it is no longer needed.';

/**
 * DPO screen: one patient's consent records, to download for an audit or a regulator request.
 * Each export is recorded in the audit log, so it runs only on a click; both downloads come from
 * the export already received.
 */
@Component({
  selector: 'app-consent-export',
  templateUrl: './consent-export.component.html',
  styleUrls: ['../consent-audit-check/consent-audit.css'],
})
export class ConsentExportComponent implements OnDestroy {
  readonly reasons = EXPORT_REASONS;

  patientId = '';
  /** Code of the reason; it must be chosen before each patient's export. */
  reason = '';
  running = false;
  error: string | null = null;
  result: ConsentExport | null = null;

  private subscription: Subscription | null = null;

  constructor(
    private auditService: ConsentAuditService,
    private confirmationService: ConfirmationDialogsService,
    readonly sessionstorage: SessionStorageService,
  ) {}

  ngOnDestroy() {
    this.subscription?.unsubscribe();
  }

  /** The ID typed, or null when it is not a positive whole number. */
  get beneficiaryRegId(): number | null {
    const text = this.patientId.trim();
    const id = Number(text);
    return /^\d+$/.test(text) && id > 0 && Number.isSafeInteger(id) ? id : null;
  }

  get idError(): string | null {
    return this.patientId.trim() && this.beneficiaryRegId === null
      ? 'Enter the beneficiary registration ID as a number.'
      : null;
  }

  /** Nothing at all on record: a valid export, but often a mistyped ID. */
  get empty(): boolean {
    const r = this.result;
    return (
      !!r &&
      !r.consents.current.length &&
      !r.consents.history.length &&
      !r.auditEntries.length
    );
  }

  /** Another ID was typed: the export on screen is no longer that patient's, and the reason may differ. */
  onIdChange() {
    this.reason = '';
    this.onReasonChange();
  }

  /** The export on screen was recorded with the earlier reason. */
  onReasonChange() {
    this.result = null;
    this.error = null;
  }

  run() {
    const id = this.beneficiaryRegId;
    if (this.running || id === null || !this.reason) {
      return;
    }
    this.running = true;
    this.error = null;
    this.result = null;
    this.subscription = this.auditService
      .exportPatient(
        Number(this.sessionstorage.getItem('service_providerID')),
        id,
        this.reason,
      )
      .subscribe({
        next: (res: any) => {
          this.running = false;
          if (res?.statusCode === 200 && res.data) {
            this.result = res.data;
          } else {
            this.fail(res);
          }
        },
        error: (err: any) => this.fail(err),
      });
  }

  private fail(res: any) {
    this.running = false;
    this.error = res?.errorMessage || 'The records could not be exported';
  }

  /** The export exactly as the server sent it. */
  downloadJson() {
    this.afterWarning((data) =>
      this.save(
        JSON.stringify(data, null, 2),
        'application/json',
        exportFileName(data, 'json'),
      ),
    );
  }

  downloadExcel() {
    this.afterWarning((data) =>
      this.save(
        XLSX.write(exportWorkbook(data), { type: 'array', bookType: 'xlsx' }),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        exportFileName(data, 'xlsx'),
      ),
    );
  }

  /** The file holds personal data and leaves the system, so the user is warned before every download. */
  private afterWarning(download: (data: ConsentExport) => void) {
    const data = this.result;
    if (!data) {
      return;
    }
    this.confirmationService
      .confirm('Warning', DOWNLOAD_WARNING, 'Download')
      .subscribe((yes) => {
        if (yes) {
          download(data);
        }
      });
  }

  save(content: BlobPart, type: string, fileName: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }
}
