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
import { Component, OnInit } from '@angular/core';
import { PageEvent } from '@angular/material/paginator';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { ConsentPurpose, ConsentPurposeService } from '../services/consent-purpose.service';
import {
  ConsentRightsService,
  LEGAL_REASON_MAX,
  RIGHTS_NOTE_MAX,
  RightsChannel,
  RightsDecision,
  RightsRequestDetail,
  RightsRequestSummary,
  RightsRequestType,
  RightsStatus,
} from '../services/consent-rights.service';

export const STATUS_LABELS: Record<RightsStatus, string> = {
  OPEN: 'Open',
  ACTION_PENDING: 'Action pending',
  CLOSED: 'Closed',
};

export const TYPE_LABELS: Record<RightsRequestType, string> = {
  WITHDRAWAL_REVIEW: 'Withdrawal review',
  ERASURE: 'Data erasure',
};

export const CHANNEL_LABELS: Record<RightsChannel, string> = {
  SYSTEM: 'Consent withdrawn',
  STAFF: 'Staff, at the desk',
  PORTAL: 'Patient, on the consent portal',
};

export const DECISION_LABELS: Record<RightsDecision, string> = {
  KEEP: 'Keep the data',
  ANONYMISE: 'Anonymise the data',
  DELETE: 'Delete the data',
};

export interface DecisionOption {
  value: RightsDecision;
  label: string;
  hint: string;
}

export const DECISION_OPTIONS: DecisionOption[] = [
  {
    value: 'KEEP',
    label: DECISION_LABELS.KEEP,
    hint: 'A law or a legal claim requires the data to be kept. Closes the request; give the legal reason.',
  },
  {
    value: 'ANONYMISE',
    label: DECISION_LABELS.ANONYMISE,
    hint: 'Remove what identifies the patient and keep the rest. Mark it done once it is anonymised.',
  },
  {
    value: 'DELETE',
    label: DECISION_LABELS.DELETE,
    hint: 'Delete the data. Mark it done once it is deleted.',
  },
];

/** Status filter: one status, or every request (null). */
export const STATUS_FILTERS: { value: RightsStatus | null; label: string }[] = [
  { value: 'OPEN', label: STATUS_LABELS.OPEN },
  { value: 'ACTION_PENDING', label: STATUS_LABELS.ACTION_PENDING },
  { value: 'CLOSED', label: STATUS_LABELS.CLOSED },
  { value: null, label: 'All' },
];

export const PAGE_SIZES = [20, 50, 100];

function errorOf(res: any, err: any, fallback: string): string {
  return res?.errorMessage || err?.error?.errorMessage || err?.errorMessage || fallback;
}

function ok(res: any): boolean {
  return !!res && res.statusCode === 200 && !!res.data;
}

/**
 * The consent review queue: withdrawal reviews (opened when a patient withdraws a consent, at the
 * desk or on the consent portal) and data erasure requests. The grievance officer or admin decides
 * each request before it is due: keep the data (with the legal reason), or anonymise or delete it
 * and then mark that done.
 */
@Component({
  selector: 'app-consent-requests',
  templateUrl: './consent-requests.component.html',
  styleUrls: ['./consent-requests.component.css'],
})
export class ConsentRequestsComponent implements OnInit {
  readonly statusFilters = STATUS_FILTERS;
  readonly pageSizes = PAGE_SIZES;
  readonly decisionOptions = DECISION_OPTIONS;
  readonly legalReasonMax = LEGAL_REASON_MAX;
  readonly noteMax = RIGHTS_NOTE_MAX;
  readonly columns = ['referenceNo', 'requestType', 'beneficiary', 'purposes', 'raisedAt', 'dueAt', 'status', 'action'];

  serviceProviderId!: number;

  // ---- list
  status: RightsStatus | null = 'OPEN';
  page = 0;
  size = PAGE_SIZES[0];
  total = 0;
  items: RightsRequestSummary[] = [];
  loading = false;
  loadFailed = false;

  // ---- one request
  selected: RightsRequestDetail | null = null;
  detailLoading = false;
  detailFailed = false;
  openReference: string | null = null;

  decision: RightsDecision | null = null;
  legalReason = '';
  decisionNote = '';
  completionNote = '';
  busy = false;

  private purposeNames = new Map<string, string>();

  constructor(
    private rightsService: ConsentRightsService,
    private purposeService: ConsentPurposeService,
    private confirmationService: ConfirmationDialogsService,
    readonly sessionstorage: SessionStorageService,
  ) {}

  ngOnInit() {
    this.serviceProviderId = Number(this.sessionstorage.getItem('service_providerID'));
    this.loadPurposeNames();
    this.load();
  }

  // ---------------------------------------------------------------- list

  load() {
    this.loading = true;
    this.loadFailed = false;
    this.rightsService
      .list(this.serviceProviderId, {
        status: this.status,
        page: this.page,
        size: this.size,
      })
      .subscribe(
        (res: any) => {
          this.loading = false;
          if (ok(res)) {
            this.items = res.data.items || [];
            this.total = res.data.total || 0;
          } else {
            this.items = [];
            this.total = 0;
            this.loadFailed = true;
          }
        },
        () => {
          this.loading = false;
          this.items = [];
          this.total = 0;
          this.loadFailed = true;
        },
      );
  }

  /** A filter changed: back to the first page. */
  applyFilters() {
    this.page = 0;
    this.load();
  }

  onPage(event: PageEvent) {
    this.page = event.pageIndex;
    this.size = event.pageSize;
    this.load();
  }

  get overdueCount(): number {
    return this.items.filter((i) => i.overdue).length;
  }

  /** Purpose names for the codes; a failure only leaves the codes shown. */
  private loadPurposeNames() {
    this.purposeService.getPurposes().subscribe(
      (res: any) => {
        if (res && res.statusCode === 200 && Array.isArray(res.data)) {
          (res.data as ConsentPurpose[]).forEach((p) => this.purposeNames.set(p.purposeCode, p.name));
        }
      },
      () => undefined,
    );
  }

  purposesOf(codes: string[] | null | undefined): string {
    if (!codes || codes.length === 0) {
      return 'All data';
    }
    return codes
      .map((c) => {
        const name = this.purposeNames.get(c);
        return name ? `${name} (${c})` : c;
      })
      .join(', ');
  }

  statusLabel(status: RightsStatus): string {
    return STATUS_LABELS[status] || status;
  }

  typeLabel(type: RightsRequestType): string {
    return TYPE_LABELS[type] || type;
  }

  channelLabel(channel: RightsChannel): string {
    return CHANNEL_LABELS[channel] || channel;
  }

  decisionLabel(decision: RightsDecision | null): string {
    return decision ? DECISION_LABELS[decision] || decision : '';
  }

  // ---------------------------------------------------------------- one request

  open(referenceNo: string) {
    this.openReference = referenceNo;
    this.resetForms();
    this.loadDetail();
  }

  loadDetail() {
    const ref = this.openReference;
    if (!ref) {
      return;
    }
    this.selected = null;
    this.detailLoading = true;
    this.detailFailed = false;
    this.rightsService.get(this.serviceProviderId, ref).subscribe(
      (res: any) => {
        if (ref !== this.openReference) {
          return;
        }
        this.detailLoading = false;
        if (ok(res)) {
          this.selected = res.data;
        } else {
          this.detailFailed = true;
        }
      },
      () => {
        if (ref === this.openReference) {
          this.detailLoading = false;
          this.detailFailed = true;
        }
      },
    );
  }

  /** Back to the queue, reloaded so it shows any decision just made. */
  backToList() {
    this.openReference = null;
    this.selected = null;
    this.resetForms();
    this.load();
  }

  private resetForms() {
    this.decision = null;
    this.legalReason = '';
    this.decisionNote = '';
    this.completionNote = '';
  }

  get canDecide(): boolean {
    return this.selected?.status === 'OPEN';
  }

  get canComplete(): boolean {
    return this.selected?.status === 'ACTION_PENDING';
  }

  get decisionHint(): string {
    return this.decisionOptions.find((o) => o.value === this.decision)?.hint || '';
  }

  get legalReasonError(): string | null {
    if (this.decision === 'KEEP' && !this.legalReason.trim()) {
      return 'Give the legal reason for keeping the data.';
    }
    if (this.legalReason.length > LEGAL_REASON_MAX) {
      return `At most ${LEGAL_REASON_MAX} characters.`;
    }
    return null;
  }

  get decisionNoteError(): string | null {
    return this.decisionNote.length > RIGHTS_NOTE_MAX ? `At most ${RIGHTS_NOTE_MAX} characters.` : null;
  }

  get completionNoteError(): string | null {
    if (!this.completionNote.trim()) {
      return 'Say what was done, for the record.';
    }
    return this.completionNote.length > RIGHTS_NOTE_MAX ? `At most ${RIGHTS_NOTE_MAX} characters.` : null;
  }

  get canSaveDecision(): boolean {
    return (
      this.canDecide && !this.busy && !!this.decision && !this.legalReasonError && !this.decisionNoteError
    );
  }

  get canSaveCompletion(): boolean {
    return this.canComplete && !this.busy && !this.completionNoteError;
  }

  saveDecision() {
    const request = this.selected;
    const decision = this.decision;
    if (!this.canSaveDecision || !request || !decision) {
      return;
    }
    const closes = decision === 'KEEP';
    const message = closes
      ? `Keep the data of ${request.referenceNo} and close the request?`
      : `${this.decisionLabel(decision)} for ${request.referenceNo}? The request waits until you mark it done.`;
    this.confirmationService.confirm('Confirm', message).subscribe((yes) => {
      if (!yes) {
        return;
      }
      this.busy = true;
      this.rightsService
        .decide(this.serviceProviderId, request.referenceNo, {
          decision,
          legalReason: closes ? this.legalReason : undefined,
          note: this.decisionNote,
        })
        .subscribe(
          (res: any) => this.afterSave(res, null, closes ? 'Decision saved; the request is closed' : 'Decision saved'),
          (err: any) => this.afterSave(null, err, ''),
        );
    });
  }

  saveCompletion() {
    const request = this.selected;
    if (!this.canSaveCompletion || !request) {
      return;
    }
    this.confirmationService
      .confirm('Confirm', `Mark ${request.referenceNo} as done and close it?`)
      .subscribe((yes) => {
        if (!yes) {
          return;
        }
        this.busy = true;
        this.rightsService.complete(this.serviceProviderId, request.referenceNo, this.completionNote).subscribe(
          (res: any) => this.afterSave(res, null, 'The request is closed'),
          (err: any) => this.afterSave(null, err, ''),
        );
      });
  }

  /**
   * A decision or completion came back. Success shows the request as returned. A refusal shows the
   * reason and reloads the request, since someone else may have acted on it meanwhile.
   */
  private afterSave(res: any, err: any, success: string) {
    this.busy = false;
    if (!err && ok(res)) {
      this.selected = { ...this.selected, ...res.data };
      this.resetForms();
      this.confirmationService.alert(success, 'success');
      return;
    }
    this.confirmationService.alert(errorOf(res, err, 'Could not save'), 'error');
    this.loadDetail();
  }
}
