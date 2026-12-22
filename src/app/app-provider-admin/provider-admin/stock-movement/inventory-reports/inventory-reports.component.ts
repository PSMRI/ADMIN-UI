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

import { Component, Input, OnInit } from '@angular/core';
import { PageEvent } from '@angular/material/paginator';
import { Observable } from 'rxjs';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import { InventoryReportPage } from 'src/app/core/services/inventory-services/stock-movement.model';
import { SelectOption } from '../stock-movement.config';
import { DEFAULT_ERROR, InventoryContextBase } from '../inventory-context-base';

type FilterKey =
  | 'month'
  | 'dates'
  | 'itemClass'
  | 'level'
  | 'place'
  | 'state'
  | 'monthsAhead'
  | 'days'
  | 'expiryStatus'
  | 'transferStatus'
  | 'reason'
  | 'closure'
  | 'approval'
  | 'assetType'
  | 'warrantyDays'
  | 'role'
  | 'userStatus'
  | 'userName'
  | 'movementType';

/** STOP-697: stock ledger movement types, as the API writes them, with their names. */
export const LEDGER_MOVEMENTS: { value: string; label: string }[] = [
  { value: 'STOCK_ENTRY', label: 'Stock Entry' },
  { value: 'PHYSICAL_STOCK_ENTRY', label: 'Physical Stock Entry' },
  { value: 'OPENING_BALANCE', label: 'Opening Balance' },
  { value: 'OPENING_ADJUST', label: 'Opening Balance Correction' },
  { value: 'TRANSFER_OUT', label: 'Transfer Out' },
  { value: 'TRANSFER_CANCEL', label: 'Transfer Cancelled' },
  { value: 'RECEIPT_IN', label: 'Receipt' },
  { value: 'LOCAL_PURCHASE', label: 'Local Purchase' },
  { value: 'CAMP_ISSUE', label: 'Issue to Camp' },
  { value: 'CAMP_RETURN', label: 'Camp Return' },
  { value: 'PATIENT_ISSUE', label: 'Patient Issue' },
  { value: 'ADJUSTMENT', label: 'Adjustment (Damage / Expiry / Loss)' },
  { value: 'ADJUSTMENT_REVERSAL', label: 'Adjustment Reversal' },
  { value: 'STOCK_INACTIVE', label: 'Made Inactive' },
  { value: 'STOCK_ACTIVE', label: 'Made Active Again' },
];
const MOVEMENT_LABEL: Record<string, string> = Object.fromEntries(LEDGER_MOVEMENTS.map((m) => [m.value, m.label]));

interface ReportDef {
  id: string;
  title: string;
  group: string;
  hint: string;
  filters: FilterKey[];
}

/** E10 (STOP-698 .. STOP-706): one screen for the inventory reports. */
export const INVENTORY_REPORTS: ReportDef[] = [
  { id: 'openingClosing', title: 'Monthly Opening & Closing Balance', group: 'Stock', hint: 'Opening is the closing of the month before.', filters: ['month', 'level', 'place', 'itemClass'] },
  { id: 'dailyOpeningClosing', title: 'Daily Opening & Closing Balance', group: 'Stock', hint: 'Per day: opening (closing of the day before), opening balance entered, stock in, stock out and closing. Up to 31 days.', filters: ['dates', 'level', 'place', 'itemClass'] },
  { id: 'consumption', title: 'Consumption Report', group: 'Stock', hint: 'Items issued to camps, net of returns, with usage per person screened.', filters: ['dates', 'place', 'itemClass'] },
  { id: 'forecast', title: 'Forecasting Report', group: 'Stock', hint: 'Suggested qty = average monthly consumption x months ahead + Min - current stock - in transit.', filters: ['level', 'place', 'itemClass', 'monthsAhead'] },
  { id: 'threshold', title: 'Threshold Report', group: 'Stock', hint: 'Items at or below their Min level (Item to Store Mapping), or out of stock.', filters: ['level', 'place', 'itemClass'] },
  { id: 'nearExpiry', title: 'Near-Expiry / Expired Stock', group: 'Stock', hint: 'Without Days to Expiry, each item category uses its own alert days.', filters: ['level', 'place', 'itemClass', 'days', 'expiryStatus'] },
  { id: 'stockLedger', title: 'Stock Ledger', group: 'Stock', hint: 'Every stock movement per store and item, with the running balance.', filters: ['place', 'itemClass', 'movementType', 'dates'] },
  { id: 'transferRegister', title: 'Transfer Register', group: 'Registers', hint: 'Transfers and receipts with status and ageing. Reprint a receipt from Stock > Transfer Register.', filters: ['place', 'transferStatus', 'dates'] },
  { id: 'pendingReceipts', title: 'Pending Receipts', group: 'Registers', hint: 'Transfers still In Transit after the given days (default 7).', filters: ['place', 'days'] },
  { id: 'discrepancy', title: 'Discrepancy / Damage', group: 'Registers', hint: 'Short and damaged quantity found at receipt.', filters: ['place', 'reason', 'closure', 'dates'] },
  { id: 'localPurchase', title: 'Local Purchase', group: 'Registers', hint: 'Local purchases by store, supplier, item and approval status.', filters: ['level', 'place', 'approval', 'dates'] },
  { id: 'assetRegister', title: 'Asset Register', group: 'Assets', hint: 'Assets from Asset Entry with serial number, warranty and status.', filters: ['place', 'assetType'] },
  { id: 'warrantyExpiry', title: 'Warranty Expiry', group: 'Assets', hint: 'Assets whose warranty ends within the chosen days.', filters: ['place', 'assetType', 'warrantyDays'] },
  { id: 'userList', title: 'Inventory User List', group: 'Users', hint: 'Work Location Mappings of the Inventory serviceline.', filters: ['state', 'level', 'role', 'userStatus'] },
  { id: 'bulkUploadLog', title: 'Bulk Upload Log', group: 'Users', hint: 'Uploads with rows added and rejected, and the uploader.', filters: ['dates', 'userName'] },
];

const COUNTRY_ID_INDIA = 1;

/** Reports the Super Admin login sees (STOP-706): it has no store, so only the user-level reports. */
export const SUPER_ADMIN_REPORTS = ['userList', 'bulkUploadLog'];

@Component({
  selector: 'app-inventory-reports',
  templateUrl: './inventory-reports.component.html',
  styleUrls: [
    '../stock-register/stock-register.component.css',
    './inventory-reports.component.css',
  ],
})
export class InventoryReportsComponent extends InventoryContextBase implements OnInit {
  /** Super Admin login: no Serviceline / State step, only SUPER_ADMIN_REPORTS. */
  @Input() superAdmin = false;
  reports: ReportDef[] = INVENTORY_REPORTS;
  groups: string[] = ['Stock', 'Registers', 'Assets', 'Users'];
  readonly itemClasses = ['Consumables', 'Medicines'];
  readonly levels = ['State', 'District', 'Block/TU'];
  readonly pageSizes = [25, 50, 100, 500];

  reportId = 'openingClosing';
  /** Filter values by key; dates as yyyy-MM-dd, month as yyyy-MM. */
  f: Record<string, any> = {};
  stateOptions: SelectOption[] = [];
  districtOptions: SelectOption[] = [];
  blockOptions: SelectOption[] = [];

  page: InventoryReportPage | null = null;
  pageNo = 1;
  pageSize = 50;
  loading = false;
  exporting = false;
  readonly ledgerMovements = LEDGER_MOVEMENTS;

  constructor(
    alertService: ConfirmationDialogsService,
    stockService: StockMovementService,
    indentService: IndentService,
    commonservice: CommonServices,
    commonDataService: dataService,
  ) {
    super(alertService, stockService, indentService, commonservice, commonDataService);
  }

  ngOnInit(): void {
    if (this.superAdmin) {
      this.reports = INVENTORY_REPORTS.filter((r) => SUPER_ADMIN_REPORTS.includes(r.id));
      this.groups = ['Users'];
      this.reportId = 'userList';
      this.resetFilters();
      // the Super Admin has no store mapping: the API gives it an all-stores context
      this.loadContext(null);
      return;
    }
    this.loadServiceLines();
    this.resetFilters();
  }

  get report(): ReportDef {
    return this.reports.find((r) => r.id === this.reportId) ?? this.reports[0];
  }

  reportsOf(group: string): ReportDef[] {
    return this.reports.filter((r) => r.group === group);
  }

  has(key: FilterKey): boolean {
    return this.report.filters.includes(key);
  }

  protected onContextReady(): void {
    this.loadPlaceOptions();
    this.run();
  }

  selectReport(id: string): void {
    this.reportId = id;
    this.resetFilters();
    this.page = null;
    if (this.ready) {
      this.loadPlaceOptions();
      this.run();
    }
  }

  resetFilters(): void {
    const now = new Date();
    const p = (n: number) => (n < 10 ? '0' + n : '' + n);
    this.f = {
      month: now.getFullYear() + '-' + p(now.getMonth() + 1),
      fromDate: this.day(new Date(now.getFullYear(), now.getMonth() - 2, 1)),
      toDate: this.day(now),
      monthsAhead: 3,
      days: this.reportId === 'warrantyExpiry' ? 30 : null,
    };
    if (this.reportId === 'stockLedger' || this.reportId === 'dailyOpeningClosing') {
      this.f['fromDate'] = this.day(new Date(now.getFullYear(), now.getMonth(), 1));
    }
  }

  // ---- place filters: each level narrows one step below its own place ----

  get showState(): boolean {
    return (this.has('place') || this.has('state')) && this.national;
  }

  get showDistrict(): boolean {
    return this.has('place') && (this.level === 'State' || (this.national && !!this.f['stateID']));
  }

  get showBlock(): boolean {
    return (
      this.has('place') &&
      (this.level === 'District' ||
        ((this.level === 'State' || this.national) && !!this.f['districtID']))
    );
  }

  private get national(): boolean {
    return this.level === 'National' || !this.context?.storeID;
  }

  private loadPlaceOptions(): void {
    this.stateOptions = [];
    this.districtOptions = [];
    this.blockOptions = [];
    if (this.national) {
      this.loadPlaces(this.stockService.getStatesByCountry(COUNTRY_ID_INDIA), 'stateID', 'stateName', (o) => (this.stateOptions = o));
    } else if (this.level === 'State' && this.context?.stateID) {
      this.loadDistricts(this.context.stateID);
    } else if (this.level === 'District' && this.context?.districtID) {
      this.loadBlocks(this.context.districtID);
    }
  }

  selectStateFilter(stateID: number | null): void {
    this.f['stateID'] = stateID;
    this.f['districtID'] = null;
    this.f['blockID'] = null;
    this.districtOptions = [];
    this.blockOptions = [];
    if (stateID && this.has('place')) this.loadDistricts(stateID);
  }

  selectDistrictFilter(districtID: number | null): void {
    this.f['districtID'] = districtID;
    this.f['blockID'] = null;
    this.blockOptions = [];
    if (districtID) this.loadBlocks(districtID);
  }

  private loadDistricts(stateID: number): void {
    this.loadPlaces(this.stockService.getDistricts(stateID), 'districtID', 'districtName', (o) => (this.districtOptions = o));
  }

  private loadBlocks(districtID: number): void {
    this.loadPlaces(this.stockService.getBlocks(districtID), 'blockID', 'blockName', (o) => (this.blockOptions = o));
  }

  private loadPlaces(
    request: Observable<any>,
    idField: string,
    nameField: string,
    apply: (options: SelectOption[]) => void,
  ): void {
    request.subscribe(
      (response: any) => {
        const list: any[] = Array.isArray(response) ? response : Array.isArray(response?.data) ? response.data : [];
        apply(
          list
            .map((item) => ({
              value: item[idField] ?? item['districtBlockID'],
              label: item[nameField] ?? item['districtBlockName'],
            }))
            .filter((o) => o.value !== null && o.value !== undefined),
        );
      },
      () => undefined,
    );
  }

  // ---- run, page, export ----

  /** Filters the chosen report uses, as API query parameters. */
  private query(): Record<string, unknown> {
    const q: Record<string, unknown> = {};
    const f = this.f;
    if (this.has('month')) q['month'] = f['month'];
    if (this.has('dates')) {
      q['fromDate'] = f['fromDate'];
      q['toDate'] = f['toDate'];
    }
    if (this.has('itemClass')) q['itemClass'] = f['itemClass'];
    if (this.has('level')) q['level'] = f['level'];
    if (this.has('place') || this.has('state')) q['stateID'] = f['stateID'];
    if (this.has('place')) {
      q['districtID'] = f['districtID'];
      q['blockID'] = f['blockID'];
    }
    if (this.has('monthsAhead')) q['monthsAhead'] = f['monthsAhead'];
    if (this.has('days') || this.has('warrantyDays')) q['days'] = f['days'];
    if (this.has('expiryStatus') || this.has('transferStatus') || this.has('closure') || this.has('approval') || this.has('userStatus')) {
      q['status'] = f['status'];
    }
    if (this.has('reason')) q['reason'] = f['reason'];
    if (this.has('assetType')) q['assetType'] = f['assetType'];
    if (this.has('role')) q['role'] = f['role'];
    if (this.has('userName')) q['userName'] = f['userName'];
    if (this.has('movementType')) q['movementType'] = f['movementType'];
    return q;
  }

  private valid(): boolean {
    if (this.has('dates') && this.f['fromDate'] && this.f['toDate'] && this.f['fromDate'] > this.f['toDate']) {
      this.alertService.alert('From Date cannot be after To Date.', 'error');
      return false;
    }
    if (this.reportId === 'dailyOpeningClosing' && this.f['fromDate'] && this.f['toDate']) {
      const days = (new Date(this.f['toDate']).getTime() - new Date(this.f['fromDate']).getTime()) / 86400000;
      if (days >= 31) {
        this.alertService.alert('The daily report covers at most 31 days.', 'error');
        return false;
      }
    }
    return true;
  }

  run(): void {
    this.pageNo = 1;
    this.load();
  }

  load(): void {
    if (!this.ready || !this.valid()) return;
    const version = this.loadVersion;
    const report = this.reportId;
    this.loading = true;
    this.stockService
      .getInventoryReport(report, { ...this.query(), pageNo: this.pageNo, pageSize: this.pageSize })
      .subscribe(
        (response) => {
          if (version !== this.loadVersion || report !== this.reportId) return;
          this.loading = false;
          if (response?.statusCode === 200 && response.data) {
            this.page = response.data;
          } else {
            this.page = null;
            this.fail(response);
          }
        },
        () => {
          this.loading = false;
          this.alertService.alert(DEFAULT_ERROR, 'error');
        },
      );
  }

  onPage(event: PageEvent): void {
    this.pageNo = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.load();
  }

  export(format: 'xlsx' | 'pdf'): void {
    if (!this.ready || !this.valid()) return;
    this.exporting = true;
    this.stockService.exportInventoryReport(this.reportId, this.query(), format).subscribe(
      (response) => {
        this.exporting = false;
        const name = /filename="?([^"]+)"?/.exec(response.headers.get('Content-Disposition') || '');
        this.saveBlob(response.body, name ? name[1] : this.report.title + '.' + format);
      },
      () => {
        this.exporting = false;
        this.alertService.alert(DEFAULT_ERROR, 'error');
      },
    );
  }

  cell(row: Record<string, unknown>, key: string): string {
    const v = row[key];
    if (v === null || v === undefined) return '';
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    if (key === 'movementType') return MOVEMENT_LABEL[String(v)] ?? String(v);
    return String(v);
  }

  summaryText(): string {
    const s = this.page?.summary;
    if (!s) return '';
    return Object.entries(s)
      .map(([k, v]) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()) + ': ' + v)
      .join(' · ');
  }
}
