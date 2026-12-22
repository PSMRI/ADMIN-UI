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
import { Component, Input, OnChanges } from '@angular/core';
import { formatDate, formatNumber } from '@angular/common';
import {
  DateAdapter,
  MAT_DATE_LOCALE,
  NativeDateAdapter,
} from '@angular/material/core';
import { PageEvent } from '@angular/material/paginator';
import { from, Observable, of } from 'rxjs';
import { catchError, map, mergeMap, toArray } from 'rxjs/operators';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import {
  ApiLevel,
  ApiResponse,
  ConsumptionReport,
  ItemBatch,
  ItemClass,
  ReceiptDetail,
  StockItem,
  StoreContext,
  StoreStock,
  StoreStockFilter,
  StoreStockStatus,
  TransferReceipt,
  TransferStatus,
  TransferSummary,
  InactiveStatus,
  InactiveStock,
} from 'src/app/core/services/inventory-services/stock-movement.model';
import {
  RECEIVER_LEVELS,
  SelectOption,
  SENDER_LEVELS,
  StockLevel,
  StockRegisterScreen,
} from '../stock-movement.config';
import { printSection } from '../stock-print';
import { storeChoices } from '../stock-store';

const DEFAULT_ERROR = 'Something went wrong. Please try again.';
/** BRD 3.8: a transfer not received within 7 days alerts the sender and the receiver. */
const OVERDUE_DAYS = 7;
/** The register opens on the last 3 months; the user can widen it. */
const DEFAULT_PERIOD_DAYS = 90;
/** Batches (L6) are loaded a few items at a time. */
const BATCH_REQUESTS_AT_ONCE = 4;
/** Country is India, as on the Zone and Van Master screens. */
const COUNTRY_ID_INDIA = 1;

type StoreStockLevel = NonNullable<StoreStockFilter['level']>;
const STORE_STOCK_STATUS_LABEL: Record<StoreStockStatus, string> = {
  OutOfStock: 'Out of stock',
  BelowThreshold: 'Below threshold',
  OK: 'OK',
  NearExpiry: 'Near expiry',
};

type Direction = 'Sent' | 'Incoming';

/** One item of the user's store with its batches (L5 + L6). */
export interface ItemStockRow {
  itemID: number;
  label: string;
  batches: ItemBatch[];
  availableQty: number;
  nearExpiryQty: number;
  nearExpiryBatches: number;
  earliestExpiry: string | null;
  /** Σ quantity × unit cost; only for roles that can see prices. */
  value: number | null;
}

/**
 * Transfer Register, Stock Availability and the Consumption Report (BRD
 * section 4). Like the stock screens, each starts with Serviceline → State:
 * stock is kept per serviceline, so the store comes from that mapping.
 */
@Component({
  selector: 'app-stock-register',
  templateUrl: './stock-register.component.html',
  styleUrls: ['./stock-register.component.css'],
  // dd/mm/yyyy, as on the stock screens.
  providers: [
    { provide: MAT_DATE_LOCALE, useValue: 'en-GB' },
    {
      provide: DateAdapter,
      useClass: NativeDateAdapter,
      deps: [MAT_DATE_LOCALE],
    },
  ],
})
export class StockRegisterComponent implements OnChanges {
  @Input() screen!: StockRegisterScreen;

  readonly today = this.startOfDay(new Date());
  readonly overdueDays = OVERDUE_DAYS;
  readonly pageSizes = [10, 25, 50];
  readonly transferStatuses: TransferStatus[] = [
    'In Transit',
    'Partially Received',
    'Received',
    'Cancelled',
  ];
  readonly itemClasses: ItemClass[] = ['Consumables', 'Medicines'];

  context: StoreContext | null = null;
  level: StockLevel | null = null;

  // ---- Stock inactive (National Admin) ----
  readonly inactiveStatuses: InactiveStatus[] = ['Inactive', 'Active', 'All'];
  inactiveStatus: InactiveStatus = 'Inactive';
  inactiveStock: InactiveStock[] = [];
  inactiveLoading = false;
  inactiveLoadFailed = false;
  /** The batch whose "Mark inactive" form is open. */
  inactivateTarget: { itemID: number; batchNo: string; label: string } | null =
    null;
  inactivateReason = '';
  inactivating = false;
  activatingID: number | null = null;
  contextLoaded = false;
  contextLoading = false;
  /** Why the store could not be loaded (L1 errorMessage, e.g. 403 or 5000). */
  contextError = '';
  private loadVersion = 0;

  /** Serviceline → State, as on the stock screens. */
  serviceLines: any[] = [];
  states: any[] = [];
  serviceline: any = null;
  providerServiceMapID: number | null = null;
  /** Stores of the chosen serviceline when the user has more than one there. */
  storeOptions: SelectOption[] = [];
  usrMappingID: number | null = null;

  // ---- Transfer Register (TR3, TR4, TR5) ----
  direction: Direction = 'Sent';
  status: TransferStatus | '' = '';
  fromDate: Date | null = null;
  toDate: Date | null = null;
  transfers: TransferSummary[] = [];
  totalCount = 0;
  pageNo = 1;
  pageSize = 10;
  listLoading = false;
  selected: TransferSummary | null = null;
  receipt: TransferReceipt | null = null;
  /** RC6: receipts saved against the selected transfer, oldest first. */
  receipts: ReceiptDetail[] = [];
  receiptsLoading = false;
  cancelReason = '';
  cancelling = false;

  // ---- Stock Availability (L5 + L6, RC1, TR3) ----
  itemClass: ItemClass = 'Consumables';
  search = '';
  nearExpiryOnly = false;
  stockRows: ItemStockRow[] = [];
  stockLoading = false;
  stockLoadFailed = false;
  expandedItemID: number | null = null;
  incomingInTransit: number | null = null;
  sentInTransit: number | null = null;

  // ---- Stock of the stores below (ST1) ----
  storeStock: StoreStock[] = [];
  storeStockTotal = 0;
  storeStockPageNo = 1;
  storeStockPageSize = 50;
  readonly storeStockPageSizes = [25, 50, 100];
  storeStockLevel: StoreStockLevel | '' = '';
  storeStockStatus: StoreStockStatus | '' = '';
  storeStockLoading = false;
  readonly storeStockStatuses: StoreStockStatus[] = [
    'OutOfStock',
    'BelowThreshold',
    'OK',
    'NearExpiry',
  ];

  // ---- Consumption Report ----
  consumption: ConsumptionReport | null = null;
  consumptionLoading = false;
  consumptionFrom: Date | null = null;
  consumptionTo: Date | null = null;
  consumptionItemClass: ItemClass | '' = '';
  consumptionState: number | null = null;
  consumptionDistrict: number | null = null;
  consumptionBlock: number | null = null;
  consumptionCamp: number | null = null;
  stateOptions: SelectOption[] = [];
  districtOptions: SelectOption[] = [];
  blockOptions: SelectOption[] = [];
  campOptions: SelectOption[] = [];

  constructor(
    private alertService: ConfirmationDialogsService,
    private stockService: StockMovementService,
    private indentService: IndentService,
    public commonservice: CommonServices,
    public commonDataService: dataService,
  ) {}

  ngOnChanges(): void {
    this.loadVersion++;
    this.selected = null;
    this.receipt = null;
    this.receipts = [];
    if (this.contextLoaded && this.context) {
      this.startScreen();
    } else if (this.providerServiceMapID) {
      // The store was still loading when the user opened another register.
      this.loadContext(this.providerServiceMapID, this.usrMappingID);
    } else if (!this.serviceLines.length) {
      this.loadServiceLines();
    }
  }

  // ---- Serviceline and State (same APIs as the stock screens) ----

  private loadServiceLines(): void {
    this.commonservice
      .getServiceLines(this.commonDataService.uid)
      .subscribe((response: any) => {
        if (response && response.data) {
          this.serviceLines = response.data;
        }
      });
  }

  selectServiceline(serviceline: any): void {
    this.serviceline = serviceline;
    this.providerServiceMapID = null;
    this.states = [];
    this.clearContext();
    if (!serviceline) return;
    this.commonservice
      .getStatesOnServices(
        this.commonDataService.uid,
        serviceline.serviceID,
        false,
      )
      .subscribe((response: any) => {
        if (response && response.data) {
          this.states = response.data;
        }
      });
  }

  selectState(providerServiceMapID: number | null): void {
    this.providerServiceMapID = providerServiceMapID;
    this.clearContext();
    if (providerServiceMapID) this.loadContext(providerServiceMapID);
  }

  /** A user with more than one store in the serviceline picks one (L1 with usrMappingID). */
  selectStore(usrMappingID: number | null): void {
    const options = this.storeOptions;
    this.clearContext();
    this.storeOptions = options;
    this.usrMappingID = usrMappingID;
    if (usrMappingID) {
      this.loadContext(this.providerServiceMapID, usrMappingID);
    }
  }

  /** The State chosen with the Serviceline (has stateID and stateName). */
  get selectedState(): any {
    return this.states.find(
      (state) => state.providerServiceMapID === this.providerServiceMapID,
    );
  }

  // ---- User and store context (L1) ----

  private clearContext(): void {
    this.loadVersion++;
    this.context = null;
    this.level = null;
    this.contextLoaded = false;
    this.contextLoading = false;
    this.contextError = '';
    this.storeOptions = [];
    this.usrMappingID = null;
    this.selected = null;
    this.receipt = null;
    this.receipts = [];
    this.stockService.setUsrMappingID(null);
  }

  /**
   * L1 for the chosen Serviceline → State. 403: no store of this serviceline
   * is mapped to the user. 5000: more than one store there, so the user picks
   * one and L1 is called again with its usrMappingID.
   */
  private loadContext(
    providerServiceMapID: number | null,
    usrMappingID: number | null = null,
  ): void {
    const version = this.loadVersion;
    this.contextLoading = true;
    this.stockService
      .getUserStoreContext(providerServiceMapID, usrMappingID)
      .subscribe(
        (response) => {
          if (version !== this.loadVersion) return;
          this.contextLoading = false;
          this.contextLoaded = true;
          if (response?.statusCode === 200 && response.data) {
            this.context = response.data;
            this.level = this.toStockLevel(response.data.level);
            this.stockService.setUsrMappingID(
              response.data.usrMappingID ?? null,
            );
            this.startScreen();
            return;
          }
          this.contextError = response?.errorMessage || '';
          if (
            response?.statusCode === 5000 &&
            providerServiceMapID &&
            !usrMappingID
          ) {
            this.loadStoreOptions();
          }
        },
        () => {
          if (version !== this.loadVersion) return;
          this.contextLoading = false;
          this.contextLoaded = true;
        },
      );
  }

  /** Stores of the chosen serviceline and state that the user is mapped to. */
  private loadStoreOptions(): void {
    const version = this.loadVersion;
    const serviceID = this.serviceline?.serviceID;
    this.indentService
      .getAdminHierarchy(this.commonDataService.uid, serviceID)
      .subscribe(
        (response: any) => {
          if (version !== this.loadVersion) return;
          this.storeOptions =
            response?.statusCode === 200
              ? storeChoices(
                  response.data,
                  serviceID,
                  this.selectedState?.stateID,
                )
              : [];
        },
        () => undefined,
      );
  }

  get blockedMessage(): string {
    if (!this.contextLoaded) return '';
    if (!this.context) {
      if (this.storeOptions.length) {
        return 'You have more than one store in this serviceline. Select the store to work on.';
      }
      return (
        this.contextError ||
        'Your Inventory store could not be loaded. Please try again.'
      );
    }
    if (!this.context.storeID) {
      return 'Your user is not mapped to an Inventory store. Ask your admin to add a Work Location Mapping.';
    }
    return '';
  }

  get canViewPrice(): boolean {
    return !!this.context?.canViewPrice;
  }

  /** National, State and District send stock down. */
  get canSend(): boolean {
    return !!this.level && SENDER_LEVELS.includes(this.level);
  }

  /** State, District and Block / TU receive stock. */
  get canReceive(): boolean {
    return !!this.level && RECEIVER_LEVELS.includes(this.level);
  }

  /** Block / TU is the last level: no store sits under it. */
  get hasStoresBelow(): boolean {
    return this.canSend;
  }

  get storesBelowLabel(): string {
    switch (this.level) {
      case 'National':
        return 'State, District and Block / TU stores';
      case 'State':
        return 'District and Block / TU stores of your state';
      case 'District':
        return 'Block / TU stores of your district';
      default:
        return '';
    }
  }

  private startScreen(): void {
    if (this.blockedMessage) return;
    switch (this.screen.id) {
      case 'transfer-register':
        this.direction = this.canSend ? 'Sent' : 'Incoming';
        this.status = '';
        this.fromDate = this.addDays(this.today, -DEFAULT_PERIOD_DAYS);
        this.toDate = this.today;
        this.pageNo = 1;
        this.loadTransfers();
        break;
      case 'stock-availability':
        this.loadStock();
        this.loadInTransitCounts();
        this.inactivateTarget = null;
        this.inactiveStatus = 'Inactive';
        if (this.isNational) this.loadInactiveStock();
        this.storeStockLevel = '';
        this.storeStockStatus = '';
        this.storeStockPageNo = 1;
        this.storeStock = [];
        this.storeStockTotal = 0;
        if (this.hasStoresBelow) this.loadStoreStock();
        break;
      case 'consumption-report':
        this.startConsumption();
        break;
    }
  }

  // ---- Transfer Register ----

  setDirection(direction: Direction): void {
    this.direction = direction;
    this.selected = null;
    this.pageNo = 1;
    this.loadTransfers();
  }

  applyFilter(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.alertService.alert('From Date cannot be after To Date.', 'error');
      return;
    }
    this.selected = null;
    this.pageNo = 1;
    this.loadTransfers();
  }

  clearFilter(): void {
    this.status = '';
    this.fromDate = this.addDays(this.today, -DEFAULT_PERIOD_DAYS);
    this.toDate = this.today;
    this.applyFilter();
  }

  changePage(event: PageEvent): void {
    this.pageNo = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.loadTransfers();
  }

  private loadTransfers(): void {
    this.listLoading = true;
    this.call(
      this.stockService.getTransferList(this.direction, {
        status: this.status || undefined,
        fromDate: this.toApiDate(this.fromDate) ?? undefined,
        toDate: this.toApiDate(this.toDate) ?? undefined,
        pageNo: this.pageNo,
        pageSize: this.pageSize,
      }),
      (list) => {
        this.transfers = list?.items ?? [];
        this.totalCount = list?.totalCount ?? this.transfers.length;
      },
      () => (this.listLoading = false),
      () => {
        this.transfers = [];
        this.totalCount = 0;
      },
    );
  }

  /** The store on the other side of the transfer. */
  otherStore(transfer: TransferSummary): string {
    return this.direction === 'Sent'
      ? transfer.toStoreName
      : transfer.fromStoreName;
  }

  isOverdue(transfer: TransferSummary): boolean {
    return (transfer.ageingDays ?? 0) > OVERDUE_DAYS;
  }

  get overdueOnPage(): number {
    return this.transfers.filter((transfer) => this.isOverdue(transfer)).length;
  }

  openTransfer(transfer: TransferSummary): void {
    this.selected = transfer;
    this.receipt = null;
    this.receipts = [];
    this.cancelReason = '';
    this.call(
      this.stockService.getTransferReceipt(transfer.transferID),
      (receipt) => {
        if (this.selected?.transferID === transfer.transferID) {
          this.receipt = receipt;
        }
      },
    );
    if (
      transfer.status === 'Received' ||
      transfer.status === 'Partially Received'
    ) {
      this.receiptsLoading = true;
      this.call(
        this.stockService.getReceiptsByTransfer(transfer.transferID),
        (result) => {
          if (this.selected?.transferID === transfer.transferID) {
            this.receipts = result?.receipts ?? [];
          }
        },
        () => (this.receiptsLoading = false),
      );
    }
  }

  closeTransfer(): void {
    this.selected = null;
    this.receipt = null;
    this.receipts = [];
  }

  /** Reason and damage remarks of a receipt line. */
  receiptRemarks(item: ReceiptDetail['items'][number]): string {
    return [item.reason, item.damageRemarks]
      .filter((part) => !!part)
      .join(' · ');
  }

  /** Uploaded receipt document (State receipts entered by upload). */
  downloadReceiptDocument(receipt: ReceiptDetail): void {
    if (!receipt.documentID) return;
    this.stockService.downloadDocument(receipt.documentID).subscribe(
      (blob) => this.saveBlob(blob, `Receipt_${receipt.receiptNo}`),
      () => undefined,
    );
  }

  /** Saves a downloaded file, or shows the error when the API sent a JSON envelope. */
  private saveBlob(blob: Blob, fileName: string): void {
    if (blob.type.includes('json')) {
      blob.text().then((text) => {
        let message = DEFAULT_ERROR;
        try {
          message = JSON.parse(text).errorMessage || message;
        } catch {
          // Not a JSON envelope; keep the default message.
        }
        this.alertService.alert(message, 'error');
      });
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  /** TR5: only the sender, only while In Transit (nothing received yet). */
  get canCancel(): boolean {
    return (
      this.canSend &&
      this.direction === 'Sent' &&
      this.selected?.status === 'In Transit'
    );
  }

  /** Receipt quantities exist once the receiver has entered a receipt. */
  get hasReceipt(): boolean {
    return (
      this.selected?.status === 'Received' ||
      this.selected?.status === 'Partially Received'
    );
  }

  cancelTransfer(): void {
    const transfer = this.selected;
    const reason = this.cancelReason.trim();
    if (!transfer) return;
    if (!reason) {
      this.alertService.alert('Enter the reason for cancelling.', 'error');
      return;
    }
    this.alertService
      .confirm(
        'Confirm',
        `Cancel transfer ${transfer.transferNo}? The stock goes back to your store.`,
      )
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.cancelling = true;
        this.call(
          this.stockService.cancelTransfer(transfer.transferID, reason),
          (result) => {
            const indent = result?.indentStatus
              ? ` Indent is now ${result.indentStatus}.`
              : '';
            this.alertService.alert(
              `Transfer ${transfer.transferNo} cancelled. The stock is back in your store.${indent}`,
              'success',
            );
            this.closeTransfer();
            this.loadTransfers();
          },
          () => (this.cancelling = false),
        );
      });
  }

  printReceipt(): void {
    const receipt = window.document.querySelector('.register-receipt');
    if (!printSection(receipt, 'Transfer Receipt')) {
      this.alertService.alert(
        'Allow pop-ups to print the transfer receipt.',
        'error',
      );
    }
  }

  storeLocation(store: TransferReceipt['toStore']): string {
    return [store.blockName, store.districtName, store.stateName]
      .filter((part) => !!part)
      .join(', ');
  }

  // ---- Stock Availability ----

  setItemClass(itemClass: ItemClass): void {
    this.itemClass = itemClass;
    this.loadStock();
    if (this.hasStoresBelow) {
      this.storeStockPageNo = 1;
      this.loadStoreStock();
    }
  }

  /** L5 lists the items in stock; L6 gives each item's batches. */
  loadStock(): void {
    const version = this.loadVersion;
    this.stockLoading = true;
    this.stockLoadFailed = false;
    this.stockRows = [];
    this.expandedItemID = null;
    this.stockService
      .getItemsByClass(this.itemClass, true)
      .pipe(
        mergeMap((response) => {
          if (response?.statusCode !== 200) {
            this.showError(response);
            return of(null);
          }
          return this.loadBatches(response.data ?? []);
        }),
      )
      .subscribe(
        (rows) => {
          if (version !== this.loadVersion) return;
          this.stockLoading = false;
          if (rows === null) {
            this.stockLoadFailed = true;
            return;
          }
          this.stockRows = rows.sort((a, b) => a.label.localeCompare(b.label));
        },
        () => {
          if (version !== this.loadVersion) return;
          this.stockLoading = false;
          this.stockLoadFailed = true;
        },
      );
  }

  private loadBatches(items: StockItem[]): Observable<ItemStockRow[]> {
    if (!items.length) return of([]);
    return from(items).pipe(
      mergeMap(
        (item) =>
          this.stockService.getItemBatches(item.itemID).pipe(
            map((response) =>
              this.toStockRow(
                item,
                response?.statusCode === 200 ? response.data ?? [] : [],
              ),
            ),
            // One failed item should not hide the others.
            catchError(() => of(this.toStockRow(item, []))),
          ),
        BATCH_REQUESTS_AT_ONCE,
      ),
      toArray(),
    );
  }

  private toStockRow(item: StockItem, batches: ItemBatch[]): ItemStockRow {
    const nearExpiry = batches.filter((batch) => batch.nearExpiry);
    const expiries = batches
      .map((batch) => batch.expiryDate)
      .filter((date) => !!date)
      .sort();
    const priced =
      this.canViewPrice &&
      batches.every(
        (batch) => batch.unitCost !== undefined && batch.unitCost !== null,
      );
    return {
      itemID: item.itemID,
      label: [item.itemName, item.strength, item.uomName]
        .filter((part) => !!part)
        .join(' · '),
      batches,
      availableQty: this.sum(batches.map((batch) => batch.availableQty)),
      nearExpiryQty: this.sum(nearExpiry.map((batch) => batch.availableQty)),
      nearExpiryBatches: nearExpiry.length,
      earliestExpiry: expiries[0] ?? null,
      value: priced
        ? this.sum(
            batches.map(
              (batch) => batch.availableQty * Number(batch.unitCost ?? 0),
            ),
          )
        : null,
    };
  }

  get visibleStockRows(): ItemStockRow[] {
    const search = this.search.trim().toLowerCase();
    return this.stockRows.filter(
      (row) =>
        (!search || row.label.toLowerCase().includes(search)) &&
        (!this.nearExpiryOnly || row.nearExpiryBatches > 0),
    );
  }

  get totalQuantity(): number {
    return this.sum(this.stockRows.map((row) => row.availableQty));
  }

  get nearExpiryBatchCount(): number {
    return this.sum(this.stockRows.map((row) => row.nearExpiryBatches));
  }

  get stockValue(): number | null {
    if (
      !this.canViewPrice ||
      this.stockRows.some((row) => row.value === null)
    ) {
      return null;
    }
    return this.sum(this.stockRows.map((row) => row.value ?? 0));
  }

  toggleRow(row: ItemStockRow): void {
    this.expandedItemID =
      this.expandedItemID === row.itemID ? null : row.itemID;
  }

  /** RC1 for receivers; TR3 (Sent, In Transit) for senders. */
  private loadInTransitCounts(): void {
    this.incomingInTransit = null;
    this.sentInTransit = null;
    if (this.canReceive) {
      this.call(
        this.stockService.getPendingTransfers(),
        (transfers) => (this.incomingInTransit = (transfers ?? []).length),
      );
    }
    if (this.canSend) {
      this.call(
        this.stockService.getTransferList('Sent', {
          status: 'In Transit',
          pageNo: 1,
          pageSize: 1,
        }),
        (list) => (this.sentInTransit = list?.totalCount ?? 0),
      );
    }
  }

  // ---- Stock of the stores below (ST1) ----

  /** Levels below the user's store that the summary can be narrowed to. */
  get storeStockLevels(): StoreStockLevel[] {
    switch (this.level) {
      case 'National':
        return ['State', 'District', 'Block/TU'];
      case 'State':
        return ['District', 'Block/TU'];
      default:
        return [];
    }
  }

  applyStoreStockFilter(): void {
    this.storeStockPageNo = 1;
    this.loadStoreStock();
  }

  changeStoreStockPage(event: PageEvent): void {
    this.storeStockPageNo = event.pageIndex + 1;
    this.storeStockPageSize = event.pageSize;
    this.loadStoreStock();
  }

  loadStoreStock(): void {
    this.storeStockLoading = true;
    this.call(
      this.stockService.getStoreStockSummary({
        level: this.storeStockLevel || undefined,
        itemClass: this.itemClass,
        status: this.storeStockStatus || undefined,
        pageNo: this.storeStockPageNo,
        pageSize: this.storeStockPageSize,
      }),
      (page) => {
        this.storeStock = page?.rows ?? [];
        this.storeStockTotal = page?.totalRecords ?? this.storeStock.length;
      },
      () => (this.storeStockLoading = false),
      () => {
        this.storeStock = [];
        this.storeStockTotal = 0;
      },
    );
  }

  storeStockStatusLabel(status: StoreStockStatus | '' | null): string {
    return status ? STORE_STOCK_STATUS_LABEL[status] ?? status : '';
  }

  storeStockStatusClass(status: StoreStockStatus | null | undefined): string {
    switch (status) {
      case 'OutOfStock':
        return 'status-rejected';
      case 'BelowThreshold':
        return 'status-pending';
      case 'OK':
        return 'status-approved';
      default:
        return '';
    }
  }

  trackStoreStock(_index: number, row: StoreStock): string {
    return row.storeID + '-' + row.itemID;
  }

  // ---- Consumption Report (/inventoryReport/consumption) ----

  /**
   * Opens on the current month. Place filters stay inside the user's area:
   * National picks a state, State a district, District a block / TU, and a
   * Block / TU one of its camps.
   */
  private startConsumption(): void {
    this.consumptionFrom = new Date(
      this.today.getFullYear(),
      this.today.getMonth(),
      1,
    );
    this.consumptionTo = this.today;
    this.consumptionItemClass = '';
    this.consumptionState = null;
    this.consumptionDistrict = null;
    this.consumptionBlock = null;
    this.consumptionCamp = null;
    this.stateOptions = [];
    this.districtOptions = [];
    this.blockOptions = [];
    this.campOptions = [];
    this.consumption = null;
    switch (this.level) {
      case 'National':
        this.loadPlaces(
          this.stockService.getStatesByCountry(COUNTRY_ID_INDIA),
          'stateID',
          'stateName',
          (options) => (this.stateOptions = options),
        );
        break;
      case 'State':
        if (this.context?.stateID) this.loadDistricts(this.context.stateID);
        break;
      case 'District':
        if (this.context?.districtID) this.loadBlocks(this.context.districtID);
        break;
      case 'Block / TU':
        this.call(
          this.stockService.getCamps(),
          (camps) =>
            (this.campOptions = (camps ?? []).map((camp) => ({
              value: camp.campID,
              label: camp.campName,
            }))),
        );
        break;
    }
    this.loadConsumption();
  }

  selectConsumptionState(stateID: number | null): void {
    this.consumptionState = stateID;
    this.consumptionDistrict = null;
    this.consumptionBlock = null;
    this.districtOptions = [];
    this.blockOptions = [];
    if (stateID) this.loadDistricts(stateID);
  }

  selectConsumptionDistrict(districtID: number | null): void {
    this.consumptionDistrict = districtID;
    this.consumptionBlock = null;
    this.blockOptions = [];
    if (districtID) this.loadBlocks(districtID);
  }

  /** Each level can narrow one step further down than its own place. */
  get showStateFilter(): boolean {
    return this.level === 'National';
  }

  get showDistrictFilter(): boolean {
    return (
      this.level === 'State' ||
      (this.level === 'National' && !!this.consumptionState)
    );
  }

  get showBlockFilter(): boolean {
    return (
      this.level === 'District' ||
      ((this.level === 'National' || this.level === 'State') &&
        !!this.consumptionDistrict)
    );
  }

  private loadDistricts(stateID: number): void {
    this.loadPlaces(
      this.stockService.getDistricts(stateID),
      'districtID',
      'districtName',
      (options) => (this.districtOptions = options),
    );
  }

  private loadBlocks(districtID: number): void {
    this.loadPlaces(
      this.stockService.getBlocks(districtID),
      'blockID',
      'blockName',
      (options) => (this.blockOptions = options),
    );
  }

  /** Location master lists come as { data: [...] } or as the list itself. */
  private loadPlaces(
    request: Observable<any>,
    idField: string,
    nameField: string,
    apply: (options: SelectOption[]) => void,
  ): void {
    const version = this.loadVersion;
    request.subscribe(
      (response: any) => {
        if (version !== this.loadVersion) return;
        const list: any[] = Array.isArray(response)
          ? response
          : Array.isArray(response?.data)
            ? response.data
            : [];
        // Blocks may come as blockID / blockName or districtBlockID / districtBlockName.
        apply(
          list
            .map((item) => ({
              value: item[idField] ?? item['districtBlockID'],
              label: item[nameField] ?? item['districtBlockName'],
            }))
            .filter(
              (option) => option.value !== null && option.value !== undefined,
            ),
        );
      },
      () => undefined,
    );
  }

  applyConsumptionFilter(): void {
    if (
      this.consumptionFrom &&
      this.consumptionTo &&
      this.consumptionFrom > this.consumptionTo
    ) {
      this.alertService.alert('From Date cannot be after To Date.', 'error');
      return;
    }
    this.loadConsumption();
  }

  clearConsumptionFilter(): void {
    this.startConsumption();
  }

  private loadConsumption(): void {
    this.consumptionLoading = true;
    this.call(
      this.stockService.getConsumptionReport({
        providerServiceMapID: this.providerServiceMapID,
        fromDate: this.toApiDate(this.consumptionFrom) ?? undefined,
        toDate: this.toApiDate(this.consumptionTo) ?? undefined,
        itemClass: this.consumptionItemClass || undefined,
        stateID: this.consumptionState ?? undefined,
        districtID: this.consumptionDistrict ?? undefined,
        blockID: this.consumptionBlock ?? undefined,
        campID: this.consumptionCamp ?? undefined,
      }),
      (report) =>
        (this.consumption = {
          rows: report?.rows ?? [],
          totalIssuedQty: report?.totalIssuedQty ?? 0,
          totalReturnedQty: report?.totalReturnedQty ?? 0,
          totalConsumedQty: report?.totalConsumedQty ?? 0,
        }),
      () => (this.consumptionLoading = false),
      () => (this.consumption = null),
    );
  }

  /** Place of a row: Block / TU, District, State. */
  consumptionPlace(row: ConsumptionReport['rows'][number]): string {
    return [row.blockName, row.districtName, row.stateName]
      .filter((part) => !!part)
      .join(', ');
  }

  /** yyyy-MM → "Nov 2026". */
  formatMonth(month: string | null | undefined): string {
    const match = /^(\d{4})-(\d{2})/.exec(month ?? '');
    return match
      ? formatDate(
          new Date(Number(match[1]), Number(match[2]) - 1, 1),
          'MMM yyyy',
          'en-US',
        )
      : month ?? '';
  }

  printConsumption(): void {
    const report = window.document.querySelector('.consumption-print');
    if (!printSection(report, 'Consumption Report')) {
      this.alertService.alert(
        'Allow pop-ups to print the consumption report.',
        'error',
      );
    }
  }

  // ---- Display helpers ----

  statusClass(status: string | null | undefined): string {
    switch (status) {
      case 'In Transit':
      case 'Partially Received':
        return 'status-pending';
      case 'Received':
        return 'status-approved';
      case 'Cancelled':
        return 'status-rejected';
      default:
        return '';
    }
  }

  formatApiDate(value: string | null | undefined): string {
    const date = this.fromApiDate(value);
    return date ? formatDate(date, 'dd/MM/yyyy', 'en-US') : '';
  }

  formatAmount(amount: number | null | undefined): string {
    return amount === null || amount === undefined
      ? '–'
      : '₹ ' + formatNumber(amount, 'en-US', '1.2-2');
  }

  formatQuantity(quantity: number | null | undefined): string {
    return quantity === null || quantity === undefined
      ? '–'
      : formatNumber(quantity, 'en-US', '1.0-2');
  }

  preventTyping(event: KeyboardEvent): void {
    if (event.key !== 'Tab') event.preventDefault();
  }

  trackTransfer(_index: number, transfer: TransferSummary): number {
    return transfer.transferID;
  }

  trackRow(_index: number, row: ItemStockRow): number {
    return row.itemID;
  }

  // ---- Stock inactive (National Admin) ----

  get isNational(): boolean {
    return this.level === 'National';
  }

  openInactivate(row: ItemStockRow, batch: ItemBatch, event?: Event): void {
    event?.stopPropagation();
    this.inactivateTarget = {
      itemID: row.itemID,
      batchNo: batch.batchNo,
      label: row.label,
    };
    this.inactivateReason = '';
  }

  isInactivateOpen(row: ItemStockRow, batch: ItemBatch): boolean {
    return (
      this.inactivateTarget?.itemID === row.itemID &&
      this.inactivateTarget?.batchNo === batch.batchNo
    );
  }

  closeInactivate(): void {
    this.inactivateTarget = null;
    this.inactivateReason = '';
  }

  inactivateBatch(): void {
    const target = this.inactivateTarget;
    const reason = this.inactivateReason.trim();
    if (!target) return;
    if (!reason) {
      this.alertService.alert('Enter the reason for making the stock inactive.', 'error');
      return;
    }
    this.alertService
      .confirm(
        'Confirm',
        `Make batch ${target.batchNo} of ${target.label} inactive? It is taken out of usable stock until you make it active again.`,
      )
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.inactivating = true;
        this.call(
          this.stockService.inactivateStock(target.itemID, target.batchNo, reason),
          (result) => {
            this.alertService.alert(
              `Batch ${target.batchNo} is now inactive (${this.formatQuantity(result?.quantity ?? 0)} units).`,
              'success',
            );
            this.closeInactivate();
            this.loadStock();
            this.loadInactiveStock();
          },
          () => (this.inactivating = false),
        );
      });
  }

  setInactiveStatus(status: InactiveStatus): void {
    this.inactiveStatus = status;
    this.loadInactiveStock();
  }

  loadInactiveStock(): void {
    if (!this.isNational) return;
    this.inactiveLoading = true;
    this.inactiveLoadFailed = false;
    this.call(
      this.stockService.getInactiveStock(this.inactiveStatus),
      (rows) => (this.inactiveStock = rows ?? []),
      () => (this.inactiveLoading = false),
      () => {
        this.inactiveLoadFailed = true;
        this.inactiveStock = [];
      },
    );
  }

  activateBatch(row: InactiveStock): void {
    this.alertService
      .confirm(
        'Confirm',
        `Make batch ${row.batchNo || '-'} of ${row.itemName} active again? ${this.formatQuantity(row.quantity)} units go back into usable stock.`,
      )
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.activatingID = row.inactiveID;
        this.call(
          this.stockService.activateStock(row.inactiveID),
          () => {
            this.alertService.alert(
              `Batch ${row.batchNo || '-'} is active again.`,
              'success',
            );
            this.loadStock();
            this.loadInactiveStock();
          },
          () => (this.activatingID = null),
        );
      });
  }

  trackInactive(_index: number, row: InactiveStock): number {
    return row.inactiveID;
  }

  // ---- Helpers ----

  /**
   * Subscribes to an API call, as on the stock screens: statusCode 200 runs
   * onSuccess, any other statusCode shows errorMessage, and HTTP errors are
   * shown by the HTTP interceptor. Late answers for another screen are ignored.
   */
  private call<T>(
    request: Observable<ApiResponse<T>>,
    onSuccess: (data: T) => void,
    onDone?: () => void,
    onFailure?: () => void,
  ): void {
    const version = this.loadVersion;
    request.subscribe(
      (response) => {
        onDone?.();
        if (version !== this.loadVersion) return;
        if (response?.statusCode === 200) {
          onSuccess(response.data);
        } else {
          onFailure?.();
          this.showError(response);
        }
      },
      () => {
        onDone?.();
        onFailure?.();
      },
    );
  }

  private showError(response: ApiResponse<unknown> | null | undefined): void {
    this.alertService.alert(response?.errorMessage || DEFAULT_ERROR, 'error');
  }

  private sum(values: number[]): number {
    return values.reduce((total, value) => total + Number(value || 0), 0);
  }

  private toStockLevel(level: ApiLevel): StockLevel {
    return level === 'Block/TU' ? 'Block / TU' : level;
  }

  private toApiDate(value: Date | null): string | null {
    return value ? formatDate(value, 'yyyy-MM-dd', 'en-US') : null;
  }

  private fromApiDate(value: string | null | undefined): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
    return match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : null;
  }

  private startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  private addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }
}
