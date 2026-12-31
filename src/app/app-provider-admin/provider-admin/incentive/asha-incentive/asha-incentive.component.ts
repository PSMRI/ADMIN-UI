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

import { Component, OnDestroy, OnInit } from '@angular/core';
import { PageEvent } from '@angular/material/paginator';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { finalize } from 'rxjs';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import {
  IncentiveAdminService,
  IncentiveApiResponse,
  IncentiveAshaRow,
  IncentiveDocRow,
  IncentiveFilterOptions,
  IncentiveMasterRow,
  IncentiveMasterUpdate,
  IncentiveRecordRow,
  IncentiveRecordTotals,
  SsdCandidate,
  SsdCompare,
  SsdCompareRow,
  SsdMatchStatus,
} from 'src/app/core/services/incentive/incentive-admin.service';

const DEFAULT_ERROR = 'Something went wrong. Please try again.';

/** Editable fields of an incentive master activity. */
interface EditMasterForm {
  activityName: string;
  description: string;
  rate: number;
  paymentParameter: string;
  groupName: string;
  groupCategoryName: string;
  fmrCode: string;
  fmrCodeOld: string;
  stateActivityCode: number | null;
  isDefaultActivity: boolean;
  isDeleted: boolean;
}

function emptyEditForm(): EditMasterForm {
  return {
    activityName: '',
    description: '',
    rate: 0,
    paymentParameter: '',
    groupName: '',
    groupCategoryName: '',
    fmrCode: '',
    fmrCodeOld: '',
    stateActivityCode: null,
    isDefaultActivity: false,
    isDeleted: false,
  };
}

/** How a document's content is shown. */
interface ViewDoc extends IncentiveDocRow {
  kind: 'image' | 'pdf' | 'text';
  src?: SafeResourceUrl;
  objectUrl?: string;
}

/**
 * FLW incentives of all ASHAs: ASHA-wise summary, the incentive records with their documents
 * (images / files kept from the form the incentive came from) and the incentive master, whose
 * activities can be edited.
 */
@Component({
  selector: 'app-asha-incentive',
  templateUrl: './asha-incentive.component.html',
  styleUrls: [
    '../../stock-movement/stock-register/stock-register.component.css',
    './asha-incentive.component.css',
  ],
})
export class AshaIncentiveComponent implements OnInit, OnDestroy {
  readonly pageSizes = [25, 50, 100, 200];

  options: IncentiveFilterOptions = {
    states: [],
    districts: [],
    groups: [],
    activities: [],
    approvalStatuses: [],
  };

  /** Filters shared by the ASHA summary and the records. */
  stateId: number | null = null;
  fromDate: string | null = null;
  toDate: string | null = null;
  approvalStatus: number | null = null;
  /** ASHA name. */
  search = '';
  /** ASHA picked from the summary (records of that ASHA only). */
  asha: { ashaId: number; ashaName: string } | null = null;

  tab = 0;

  ashaRows: IncentiveAshaRow[] = [];
  ashaTotal = 0;
  ashaPageNo = 1;
  ashaPageSize = 25;
  ashaLoading = false;

  recordRows: IncentiveRecordRow[] = [];
  totals: IncentiveRecordTotals | null = null;
  recordPageNo = 1;
  recordPageSize = 25;
  recordLoading = false;

  masterRows: IncentiveMasterRow[] = [];
  masterStateCode: number | null = null;
  masterGroup: string | null = null;
  masterSearch = '';
  masterIncludeDeleted = false;
  masterLoading = false;
  masterLoaded = false;

  /** Master vs SSD portal activity list. */
  ssdStateCode = 5;
  ssd: SsdCompare | null = null;
  ssdLoading = false;
  ssdFilter: SsdMatchStatus | 'NOT_IN_SSD' | 'ALL' = 'ALL';
  ssdSearch = '';
  ssdSaving = false;
  readonly ssdStatuses: SsdMatchStatus[] = [
    'MATCHED',
    'CODE_MATCH_DESC_DIFF',
    'DESC_MATCH',
    'NOT_IN_MASTER',
  ];
  readonly ssdStatusLabels: Record<SsdMatchStatus, string> = {
    MATCHED: 'Matched',
    CODE_MATCH_DESC_DIFF: 'Code matches, description differs',
    DESC_MATCH: 'Description matches - set SSD code',
    NOT_IN_MASTER: 'Not in master - add',
  };
  /** Add-to-master form. */
  addRow: SsdCompareRow | null = null;
  addForm = {
    activityName: '',
    description: '',
    groupName: '',
    rate: 0,
    paymentParameter: '',
  };

  /** Edit-master form. */
  editRow: IncentiveMasterRow | null = null;
  editForm: EditMasterForm = emptyEditForm();
  editSaving = false;

  /** Document viewer. */
  docRecord: IncentiveRecordRow | null = null;
  docs: ViewDoc[] = [];
  docLoading = false;
  docIndex = 0;

  readonly ashaColumns = [
    'asha',
    'location',
    'records',
    'amount',
    'eligible',
    'withDoc',
    'status',
    'last',
    'action',
  ];
  readonly recordColumns = [
    'date',
    'asha',
    'activity',
    'beneficiary',
    'amount',
    'status',
    'eligible',
    'claimed',
    'docs',
  ];
  readonly masterColumns = [
    'id',
    'activity',
    'group',
    'rate',
    'state',
    'codes',
    'flags',
    'usage',
    'action',
  ];

  constructor(
    private incentiveService: IncentiveAdminService,
    private alertService: ConfirmationDialogsService,
    private sanitizer: DomSanitizer,
  ) {}

  ngOnInit(): void {
    const now = new Date();
    this.fromDate = this.day(new Date(now.getFullYear(), now.getMonth(), 1));
    this.toDate = this.day(now);
    this.incentiveService.getFilters().subscribe({
      next: (res) => {
        if (this.ok(res)) {
          this.options = res.data;
        }
      },
      error: (err) => this.fail(err),
    });
    this.loadAshas();
  }

  ngOnDestroy(): void {
    this.revokeDocs();
  }

  /* ---------------- filters ---------------- */

  stateName(id: number | null): string {
    return this.options.states.find((s) => s.stateId === id)?.stateName || '';
  }

  apply(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.alertService.alert('From Date cannot be after To Date.', 'error');
      return;
    }
    this.ashaPageNo = 1;
    this.recordPageNo = 1;
    this.reloadTab();
  }

  clear(): void {
    this.stateId = null;
    this.approvalStatus = null;
    this.search = '';
    this.asha = null;
    const now = new Date();
    this.fromDate = this.day(new Date(now.getFullYear(), now.getMonth(), 1));
    this.toDate = this.day(now);
    this.apply();
  }

  private filters(): Record<string, unknown> {
    return {
      stateId: this.stateId,
      fromDate: this.fromDate,
      toDate: this.toDate,
      approvalStatus: this.approvalStatus,
      ashaName: this.search?.trim(),
    };
  }

  onTabChange(index: number): void {
    this.tab = index;
    this.reloadTab();
  }

  private reloadTab(): void {
    if (this.tab === 0) {
      this.loadAshas();
    } else if (this.tab === 1) {
      this.loadRecords();
    } else if (!this.masterLoaded) {
      this.loadMaster();
    }
  }

  /* ---------------- ASHA summary ---------------- */

  loadAshas(): void {
    this.ashaLoading = true;
    this.incentiveService
      .getAshaSummary({
        ...this.filters(),
        pageNo: this.ashaPageNo,
        pageSize: this.ashaPageSize,
      })
      .pipe(finalize(() => (this.ashaLoading = false)))
      .subscribe({
        next: (res) => {
          if (this.ok(res)) {
            this.ashaRows = res.data.rows || [];
            this.ashaTotal = res.data.total || 0;
          }
        },
        error: (err) => this.fail(err),
      });
  }

  onAshaPage(e: PageEvent): void {
    this.ashaPageNo = e.pageIndex + 1;
    this.ashaPageSize = e.pageSize;
    this.loadAshas();
  }

  openAsha(row: IncentiveAshaRow): void {
    this.asha = {
      ashaId: row.ashaId,
      ashaName: row.ashaName || row.ashaUserName,
    };
    this.recordPageNo = 1;
    // the tab group's selectedIndexChange loads the records
    this.tab = 1;
  }

  clearAsha(): void {
    this.asha = null;
    this.recordPageNo = 1;
    this.loadRecords();
  }

  /* ---------------- records ---------------- */

  loadRecords(): void {
    this.recordLoading = true;
    this.incentiveService
      .getRecords({
        ...this.filters(),
        ashaId: this.asha?.ashaId,
        pageNo: this.recordPageNo,
        pageSize: this.recordPageSize,
      })
      .pipe(finalize(() => (this.recordLoading = false)))
      .subscribe({
        next: (res) => {
          if (this.ok(res)) {
            this.recordRows = res.data.rows || [];
            this.totals = res.data.totals;
          }
        },
        error: (err) => this.fail(err),
      });
  }

  onRecordPage(e: PageEvent): void {
    this.recordPageNo = e.pageIndex + 1;
    this.recordPageSize = e.pageSize;
    this.loadRecords();
  }

  statusClass(code: number): string {
    switch (code) {
      case 105:
        return 'badge-approved';
      case 101:
        return 'badge-verified';
      case 103:
        return 'badge-rejected';
      case 104:
        return 'badge-overdue';
      default:
        return 'badge-pending';
    }
  }

  /* ---------------- documents ---------------- */

  openDocs(row: IncentiveRecordRow): void {
    this.revokeDocs();
    this.docRecord = row;
    this.docs = [];
    this.docIndex = 0;
    this.docLoading = true;
    this.incentiveService
      .getDocs(row.id)
      .pipe(finalize(() => (this.docLoading = false)))
      .subscribe({
        next: (res) => {
          if (this.ok(res)) {
            this.docRecord = {
              ...row,
              ...(res.data.record || {}),
            } as IncentiveRecordRow;
            this.docs = (res.data.docs || []).map((d) => this.toView(d));
          }
        },
        error: (err) => this.fail(err),
      });
  }

  closeDocs(): void {
    this.revokeDocs();
    this.docRecord = null;
    this.docs = [];
  }

  get currentDoc(): ViewDoc | null {
    return this.docs[this.docIndex] || null;
  }

  prevDoc(): void {
    if (this.docIndex > 0) {
      this.docIndex--;
    }
  }

  nextDoc(): void {
    if (this.docIndex < this.docs.length - 1) {
      this.docIndex++;
    }
  }

  download(doc: ViewDoc): void {
    if (doc.kind === 'text') {
      return;
    }
    const a = document.createElement('a');
    a.href = doc.objectUrl || '';
    a.download =
      'incentive-' +
      doc.incentiveRecordId +
      '-' +
      doc.id +
      (doc.kind === 'pdf' ? '.pdf' : '.jpg');
    a.click();
  }

  /** Base64 image / PDF (with or without a data: prefix) shown inline; anything else as text. */
  private toView(d: IncentiveDocRow): ViewDoc {
    const raw = (d.doc || '').trim();
    let mime = '';
    let b64 = raw;
    const m = /^data:([^;]+);base64,(.*)$/s.exec(raw);
    if (m) {
      mime = m[1];
      b64 = m[2];
    } else if (raw.startsWith('/9j/')) {
      mime = 'image/jpeg';
    } else if (raw.startsWith('iVBOR')) {
      mime = 'image/png';
    } else if (raw.startsWith('R0lGOD')) {
      mime = 'image/gif';
    } else if (raw.startsWith('UklGR')) {
      mime = 'image/webp';
    } else if (raw.startsWith('JVBER')) {
      mime = 'application/pdf';
    }
    if (!mime) {
      return { ...d, kind: 'text' };
    }
    try {
      const bin = atob(b64.replace(/\s/g, ''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      const objectUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
      return {
        ...d,
        kind: mime === 'application/pdf' ? 'pdf' : 'image',
        objectUrl,
        src: this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl),
      };
    } catch {
      return { ...d, kind: 'text' };
    }
  }

  private revokeDocs(): void {
    this.docs.forEach((d) => d.objectUrl && URL.revokeObjectURL(d.objectUrl));
  }

  /* ---------------- master ---------------- */

  loadMaster(): void {
    this.masterLoading = true;
    this.incentiveService
      .getMaster({
        stateCode: this.masterStateCode,
        group: this.masterGroup,
        search: this.masterSearch?.trim(),
        includeDeleted: this.masterIncludeDeleted,
      })
      .pipe(finalize(() => (this.masterLoading = false)))
      .subscribe({
        next: (res) => {
          if (this.ok(res)) {
            this.masterRows = res.data || [];
            this.masterLoaded = true;
          }
        },
        error: (err) => this.fail(err),
      });
  }

  clearMaster(): void {
    this.masterStateCode = null;
    this.masterGroup = null;
    this.masterSearch = '';
    this.masterIncludeDeleted = false;
    this.loadMaster();
  }

  /* ---------------- edit master ---------------- */

  openEdit(row: IncentiveMasterRow): void {
    this.editRow = row;
    this.editForm = {
      activityName: row.activityName || '',
      description: row.description || '',
      rate: row.rate ?? 0,
      paymentParameter: row.paymentParameter || '',
      groupName: row.groupName || '',
      groupCategoryName: row.groupCategoryName || '',
      fmrCode: row.fmrCode || '',
      fmrCodeOld: row.fmrCodeOld || '',
      stateActivityCode:
        row.stateActivityCode === null || row.stateActivityCode === undefined
          ? null
          : row.stateActivityCode,
      isDefaultActivity: !!row.isDefaultActivity,
      isDeleted: !!row.isDeleted,
    };
  }

  closeEdit(): void {
    this.editRow = null;
  }

  /** Groups for the edit form: the known groups plus the row's own group. */
  get editGroups(): string[] {
    const groups = [...(this.options.groups || [])];
    if (this.editForm.groupName && !groups.includes(this.editForm.groupName)) {
      groups.unshift(this.editForm.groupName);
    }
    return groups;
  }

  saveEdit(): void {
    const row = this.editRow;
    if (!row) return;
    const f = this.editForm;
    if (!f.activityName.trim() || !f.groupName || f.rate === null || f.rate < 0) {
      this.alertService.alert(
        'Activity name, group and rate are required; rate cannot be negative.',
        'error',
      );
      return;
    }
    const req: IncentiveMasterUpdate = { id: row.id };
    const text = (v: string) => (v || '').trim();
    const same = (a: unknown, b: unknown) =>
      (a === null || a === undefined || a === '' ? null : a) ===
      (b === null || b === undefined || b === '' ? null : b);
    if (!same(text(f.activityName), row.activityName)) req.activityName = text(f.activityName);
    if (!same(text(f.description), row.description)) req.description = text(f.description);
    if (Number(f.rate) !== Number(row.rate)) req.rate = Number(f.rate);
    if (!same(text(f.paymentParameter), row.paymentParameter))
      req.paymentParameter = text(f.paymentParameter);
    if (!same(f.groupName, row.groupName)) req.groupName = f.groupName;
    if (!same(text(f.groupCategoryName), row.groupCategoryName))
      req.groupCategoryName = text(f.groupCategoryName);
    if (!same(text(f.fmrCode), row.fmrCode)) req.fmrCode = text(f.fmrCode);
    if (!same(text(f.fmrCodeOld), row.fmrCodeOld)) req.fmrCodeOld = text(f.fmrCodeOld);
    const code =
      f.stateActivityCode === null || (f.stateActivityCode as unknown) === ''
        ? null
        : Number(f.stateActivityCode);
    if (!same(code, row.stateActivityCode)) req.stateActivityCode = code;
    if (f.isDefaultActivity !== !!row.isDefaultActivity) req.isDefaultActivity = f.isDefaultActivity;
    if (f.isDeleted !== !!row.isDeleted) req.isDeleted = f.isDeleted;

    if (Object.keys(req).length === 1) {
      this.alertService.alert('Nothing changed.', 'info');
      return;
    }
    const nameChanged = req.activityName !== undefined || req.groupName !== undefined;
    const msg =
      'Save changes to "' +
      row.activityName +
      '"?' +
      (nameChanged
        ? ' The FLW app finds activities by name and group, so a new name or group can stop incentives of this activity.'
        : '');
    this.alertService.confirm('Update incentive activity', msg).subscribe((ok: boolean) => {
      if (!ok) return;
      this.editSaving = true;
      this.incentiveService
        .updateMaster(req)
        .pipe(finalize(() => (this.editSaving = false)))
        .subscribe({
          next: (res) => {
            if (this.ok(res)) {
              this.alertService.alert('Incentive activity updated.', 'success');
              this.editRow = null;
              this.loadMaster();
            }
          },
          error: (err) => this.fail(err),
        });
    });
  }

  /* ---------------- SSD activity list ---------------- */

  compareSsd(): void {
    this.ssdLoading = true;
    this.incentiveService
      .compareSsd(this.ssdStateCode)
      .pipe(finalize(() => (this.ssdLoading = false)))
      .subscribe({
        next: (res) => {
          if (this.ok(res)) {
            this.ssd = res.data;
          }
        },
        error: (err) => this.fail(err),
      });
  }

  get ssdRows(): SsdCompareRow[] {
    if (!this.ssd || this.ssdFilter === 'NOT_IN_SSD') {
      return [];
    }
    const q = this.ssdSearch.trim().toLowerCase();
    return this.ssd.rows.filter(
      (r) =>
        (this.ssdFilter === 'ALL' || r.status === this.ssdFilter) &&
        (!q ||
          r.activityName.toLowerCase().includes(q) ||
          String(r.ssdActivityId) === q ||
          r.candidates.some(
            (c) =>
              (c.activityName || '').toLowerCase().includes(q) ||
              (c.description || '').toLowerCase().includes(q),
          )),
    );
  }

  ssdStatusClass(status: SsdMatchStatus): string {
    switch (status) {
      case 'MATCHED':
        return 'badge-approved';
      case 'CODE_MATCH_DESC_DIFF':
        return 'badge-overdue';
      case 'DESC_MATCH':
        return 'badge-verified';
      default:
        return 'badge-pending';
    }
  }

  setSsdCode(row: SsdCompareRow, c: SsdCandidate): void {
    const msg =
      'Set SSD code ' +
      row.ssdActivityId +
      ' on "' +
      c.activityName +
      '" (' +
      c.groupName +
      ')' +
      (c.stateActivityCode ? ', replacing code ' + c.stateActivityCode : '') +
      '?';
    this.alertService
      .confirm('Update SSD code', msg)
      .subscribe((ok: boolean) => {
        if (!ok) return;
        this.ssdSaving = true;
        this.incentiveService
          .updateSsdCode(c.id, row.ssdActivityId)
          .pipe(finalize(() => (this.ssdSaving = false)))
          .subscribe({
            next: (res) => {
              if (this.ok(res)) {
                this.alertService.alert('SSD code updated.', 'success');
                this.masterLoaded = false;
                this.compareSsd();
              }
            },
            error: (err) => this.fail(err),
          });
      });
  }

  openAdd(row: SsdCompareRow): void {
    this.addRow = row;
    this.addForm = {
      activityName: 'SSD_' + row.ssdActivityId,
      description: row.activityName,
      groupName: this.options.groups[0] || '',
      rate: Math.round(Number(row.amount) || 0),
      paymentParameter: '',
    };
  }

  closeAdd(): void {
    this.addRow = null;
  }

  saveAdd(): void {
    const row = this.addRow;
    if (!row) return;
    const f = this.addForm;
    if (
      !f.activityName.trim() ||
      !f.groupName ||
      f.rate === null ||
      f.rate < 0
    ) {
      this.alertService.alert(
        'Activity name, group and rate are required.',
        'error',
      );
      return;
    }
    this.ssdSaving = true;
    this.incentiveService
      .addSsdActivity({
        ssdActivityId: row.ssdActivityId,
        activityName: f.activityName.trim(),
        description: f.description.trim(),
        groupName: f.groupName,
        stateCode: this.ssdStateCode,
        rate: f.rate,
        paymentParameter: f.paymentParameter.trim(),
      })
      .pipe(finalize(() => (this.ssdSaving = false)))
      .subscribe({
        next: (res) => {
          if (this.ok(res)) {
            this.alertService.alert(
              'Activity added to the incentive master.',
              'success',
            );
            this.addRow = null;
            this.masterLoaded = false;
            this.compareSsd();
          }
        },
        error: (err) => this.fail(err),
      });
  }

  /* ---------------- helpers ---------------- */

  private ok<T>(res: IncentiveApiResponse<T>): boolean {
    if (res && res.statusCode === 200) {
      return true;
    }
    this.alertService.alert(res?.errorMessage || DEFAULT_ERROR, 'error');
    return false;
  }

  private fail(err: any): void {
    this.alertService.alert(
      err?.error?.errorMessage || err?.message || DEFAULT_ERROR,
      'error',
    );
  }

  private day(d: Date): string {
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }
}
