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
import { Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { formatDate, formatNumber } from '@angular/common';
import { NgForm } from '@angular/forms';
import {
  DateAdapter,
  MAT_DATE_LOCALE,
  NativeDateAdapter,
} from '@angular/material/core';
import { forkJoin, Observable, of, Subject, Subscription } from 'rxjs';
import { catchError, debounceTime, map, switchMap } from 'rxjs/operators';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import {
  ApiLevel,
  ApiResponse,
  CampIssueSummary,
  DestinationLevel,
  DiscrepancyReason,
  ItemBatch,
  ItemClass,
  LocalPurchaseDetail,
  LocalPurchaseSummary,
  ReceiptUpload,
  StockItem,
  StoreContext,
  TransferReceipt,
} from 'src/app/core/services/inventory-services/stock-movement.model';
import {
  NEW_LOCAL_SUPPLIER,
  quantity,
  SelectOption,
  StockField,
  stockFields,
  StockLevel,
  StockScreen,
} from './stock-movement.config';
import { printSection } from './stock-print';
import { storeChoices } from './stock-store';

type FieldValue = string | number | boolean | Date | null;
type FormValues = Record<string, FieldValue>;

const DEFAULT_ERROR = 'Something went wrong. Please try again.';
const RECEIPT_MANUAL = 'Enter manually';
const RECEIPT_UPLOAD = 'Upload document';

/**
 * Screens that start with Serviceline → State: stock is kept per serviceline
 * (MMU, StopTB…), so a user mapped to more than one works on the chosen store.
 */
const SERVICE_SELECTION_SCREENS: string[] = [
  'stock-entry',
  'transfer',
  'receipt',
  'local-purchase',
  'issue-to-camp',
];

/** Indents that the level above has approved and may still be transferred against. */
const OPEN_INDENT_STATUSES = 'Approved,Partially Approved';

/** An approved indent line that still has quantity to transfer. */
interface IndentLine {
  indentItemID: number;
  itemID: number;
  itemName: string;
  approvedQty: number;
  fulfilledQty: number;
  pendingQty: number;
}

/** L5 returns at most 500 items, so the Item box searches the API as the user types. */
const ITEM_SEARCH_MIN_LENGTH = 2;
const ITEM_SEARCH_DELAY_MS = 300;

type LocationKey = 'state' | 'district' | 'block';
const LOCATION_LEVEL: Record<LocationKey, string> = {
  state: 'State',
  district: 'District',
  block: 'Block / TU',
};
/** getTransferDestinations (L7) level of each destination dropdown. */
const DESTINATION_LEVEL: Record<LocationKey, DestinationLevel> = {
  state: 'State',
  district: 'District',
  block: 'Block',
};

@Component({
  selector: 'app-stock-movement',
  templateUrl: './stock-movement.component.html',
  styleUrls: ['./stock-movement.component.css'],
  // Show and pick dates as dd/mm/yyyy, the format used across AMRIT.
  // Scoped to this screen so other screens keep their current date format.
  providers: [
    { provide: MAT_DATE_LOCALE, useValue: 'en-GB' },
    {
      provide: DateAdapter,
      useClass: NativeDateAdapter,
      deps: [MAT_DATE_LOCALE],
    },
  ],
})
export class StockMovementComponent implements OnChanges, OnDestroy {
  @Input() screen!: StockScreen;

  readonly today = this.startOfDay(new Date());
  readonly discrepancyReasons: DiscrepancyReason[] = [
    'Short received',
    'Damaged in transit',
    'Expired',
    'Wrong item',
    'Other',
  ];
  readonly approvalActions = ['Approve', 'Reject'];

  context: StoreContext | null = null;
  contextLoaded = false;
  contextLoading = false;
  /** Which mapping the loaded context is for: 'default' or a providerServiceMapID. */
  private contextScope: number | 'default' | null = null;
  /** Why the store could not be loaded (L1 errorMessage, e.g. 403 or 5000). */
  contextError = '';
  /** Stores of the chosen serviceline when the user has more than one there. */
  storeOptions: SelectOption[] = [];
  usrMappingID: number | null = null;

  /** Serviceline → State selection (Stock Entry), as on the other inventory screens. */
  serviceLines: any[] = [];
  states: any[] = [];
  serviceline: any = null;
  providerServiceMapID: number | null = null;
  level: StockLevel | null = null;
  values: FormValues = {};
  lines: FormValues[] = [];
  saving = false;
  fileInputVersion = 0;

  /** Cached dropdown options, keyed by field key (or "batch-<itemID>"). */
  options: Record<string, SelectOption[]> = {};
  /** Items of the screen's class seen so far: the first L5 page plus every search. */
  private items: StockItem[] = [];
  /** First L5 page (no search text), shown when the Item box is empty. */
  private firstItemPage: SelectOption[] = [];
  /** Options under the Item box: the first page, or the last search. */
  itemResults: SelectOption[] = [];
  /** Indent items outside the first page are being looked up by name. */
  private checkingIndentItems = false;
  private readonly itemSearch$ = new Subject<string>();
  private readonly itemSearchSubscription: Subscription;
  private batches: Record<number, ItemBatch[]> = {};
  private files: Record<string, File | null> = {};
  private loadVersion = 0;

  /** Open lines of the indent chosen on Transfer (empty = push transfer). */
  indentLines: IndentLine[] = [];
  private approvedIndents: any[] = [];
  /** Destination dropdowns loaded from L7 (an empty list = no store there). */
  private destinationsLoaded: Partial<Record<LocationKey, boolean>> = {};

  /** Transfer receipt of the last saved transfer, for printing (TR4). */
  transferReceipt: TransferReceipt | null = null;
  myPurchases: LocalPurchaseSummary[] = [];
  /** Issue to Camp: recent issues (IC3) and a later return being recorded (IC2). */
  campIssues: CampIssueSummary[] = [];
  returnIssue: CampIssueSummary | null = null;
  returnTotals: Record<number, number | null> = {};
  savingReturn = false;
  pendingApprovals: LocalPurchaseSummary[] = [];
  approval: LocalPurchaseDetail | null = null;
  approvalForm: FormValues = {};

  constructor(
    private alertService: ConfirmationDialogsService,
    private stockService: StockMovementService,
    private indentService: IndentService,
    public commonservice: CommonServices,
    public commonDataService: dataService,
  ) {
    this.itemSearchSubscription = this.itemSearch$
      .pipe(
        debounceTime(ITEM_SEARCH_DELAY_MS),
        switchMap((text) => {
          const version = this.loadVersion;
          const search = text.trim();
          if (search.length < ITEM_SEARCH_MIN_LENGTH) {
            return of({ version, items: null, firstPage: true });
          }
          return this.fetchItems(search).pipe(
            map((items) => ({ version, items, firstPage: false })),
          );
        }),
      )
      .subscribe(({ version, items, firstPage }) => {
        if (version !== this.loadVersion) return;
        if (firstPage) {
          this.itemResults = this.firstItemPage;
        } else if (items) {
          this.rememberItems(items);
          this.itemResults = items.map((item) => this.toItemOption(item));
        }
      });
  }

  ngOnDestroy(): void {
    this.itemSearchSubscription.unsubscribe();
  }

  ngOnChanges(): void {
    this.loadVersion++;
    this.transferReceipt = null;
    this.approval = null;
    if (this.needsServiceSelection) {
      // Stock Entry starts from Serviceline → State, so the store comes from that mapping.
      this.clearContext();
      this.serviceline = null;
      this.providerServiceMapID = null;
      this.states = [];
      this.loadServiceLines();
    } else if (this.contextLoaded && this.contextScope === 'default') {
      this.startScreen();
    } else {
      this.clearContext();
      this.loadContext(null);
    }
  }

  /**
   * Screens where the user first chooses a Serviceline and a State. Stock is
   * kept per serviceline (e.g. MMU, StopTB), so the store and its stock come
   * from that mapping.
   */
  get needsServiceSelection(): boolean {
    return SERVICE_SELECTION_SCREENS.includes(this.screen.id);
  }

  // ---- Serviceline and State (same APIs as Manufacturer / Supplier Master) ----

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
    this.confirmSelectionChange(() => {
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
    });
  }

  selectState(providerServiceMapID: number | null): void {
    this.confirmSelectionChange(() => {
      this.providerServiceMapID = providerServiceMapID;
      this.clearContext();
      if (providerServiceMapID) this.loadContext(providerServiceMapID);
    });
  }

  /** A user with more than one store in the serviceline picks one (L1 with usrMappingID). */
  selectStore(usrMappingID: number | null): void {
    this.confirmSelectionChange(() => {
      const options = this.storeOptions;
      this.clearContext();
      this.storeOptions = options;
      this.usrMappingID = usrMappingID;
      if (usrMappingID) {
        this.loadContext(this.providerServiceMapID, usrMappingID);
      }
    });
  }

  /** The State chosen with the Serviceline (has stateID and stateName). */
  get selectedState(): any {
    return this.states.find(
      (state) => state.providerServiceMapID === this.providerServiceMapID,
    );
  }

  get stateName(): string {
    return this.selectedState?.stateName ?? '';
  }

  /** Changing Serviceline or State clears the form, so ask first if data was entered. */
  private confirmSelectionChange(change: () => void): void {
    const entered =
      !!this.context &&
      (['reference', 'invoice', 'invoiceCost'].some(
        (key) => !!this.values[key],
      ) ||
        this.lines.some((line) => !!line['item']));
    if (!entered) {
      change();
      return;
    }
    this.alertService
      .confirm(
        'Confirm',
        'Changing the serviceline or state clears the entered data. Do you want to continue?',
      )
      .subscribe((confirmed) => {
        if (confirmed) {
          change();
        } else {
          // Put the dropdowns back to the current selection.
          const serviceline = this.serviceline;
          const providerServiceMapID = this.providerServiceMapID;
          const usrMappingID = this.usrMappingID;
          this.serviceline = null;
          this.providerServiceMapID = null;
          this.usrMappingID = null;
          setTimeout(() => {
            this.serviceline = serviceline;
            this.providerServiceMapID = providerServiceMapID;
            this.usrMappingID = usrMappingID;
          });
        }
      });
  }

  // ---- User and store context (L1) ----

  private clearContext(): void {
    this.loadVersion++;
    this.context = null;
    this.level = null;
    this.contextLoaded = false;
    this.contextScope = null;
    this.contextError = '';
    this.storeOptions = [];
    this.usrMappingID = null;
    this.stockService.setUsrMappingID(null);
  }

  /**
   * L1. 403: no store of this serviceline is mapped to the user. 5000 with a
   * Serviceline → State chosen: more than one store there, so the user picks
   * one and L1 is called again with its usrMappingID. The message is shown
   * on the screen as the API wrote it.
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
            const context = response.data;
            this.context = context;
            this.level = this.toStockLevel(context.level);
            this.stockService.setUsrMappingID(context.usrMappingID ?? null);
            this.contextScope = providerServiceMapID ?? 'default';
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

  get canViewPrice(): boolean {
    return !!this.context?.canViewPrice;
  }

  /** The user's level may enter this screen's transaction. */
  get canEnter(): boolean {
    return (
      !!this.context?.storeID &&
      !!this.level &&
      (this.screen.levels as readonly StockLevel[]).includes(this.level)
    );
  }

  /** The user's level approves this screen's transactions (Local Purchase). */
  get canApprove(): boolean {
    return (
      !!this.context?.storeID &&
      !!this.level &&
      (this.screen.approverLevels as readonly StockLevel[]).includes(this.level)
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
    if (!this.canEnter && !this.canApprove) {
      const levels = this.screen.levels.join(', ');
      return `${this.screen.title} is done by ${levels} store users. Your store is at ${this.level} level.`;
    }
    return '';
  }

  private startScreen(): void {
    this.reset();
    if (this.blockedMessage) return;
    switch (this.screen.id) {
      case 'stock-entry':
        this.loadInvoiceLookups(false);
        this.loadItems();
        break;
      case 'transfer':
        this.loadTransferInfo();
        this.loadFirstDestinations();
        this.loadApprovedIndents();
        this.loadItems();
        break;
      case 'receipt':
        this.loadPendingTransfers();
        break;
      case 'local-purchase':
        if (this.canEnter) {
          this.loadInvoiceLookups(true);
          this.loadItems();
          this.loadMyPurchases();
        }
        if (this.canApprove) this.loadPendingApprovals();
        break;
      case 'issue-to-camp':
        this.loadCamps();
        this.loadItems();
        this.loadCampIssues();
        break;
    }
  }

  // ---- Form state ----

  confirmReset(form: NgForm): void {
    this.alertService
      .confirm(
        'Confirm',
        'Do you really want to reset? Any unsaved data would be lost',
      )
      .subscribe((response) => {
        if (response) {
          form.resetForm();
          // resetForm clears the model on the next tick; restore defaults after it.
          setTimeout(() => this.startScreen());
        }
      });
  }

  reset(): void {
    this.values = {
      date: this.today,
      store: this.context?.storeName ?? '',
      parent: this.context?.parentStoreName ?? '',
      itemClass: 'Consumables',
      method: RECEIPT_MANUAL,
      screened: 0,
      tested: 0,
    };
    this.lines = this.screen.id === 'receipt' ? [] : [{}];
    this.indentLines = [];
    this.checkingIndentItems = false;
    this.files = {};
    this.fileInputVersion++;
    for (const field of stockFields[this.screen.id]) {
      if (field.options?.length) {
        this.options[field.key] = this.toOptions(field.options);
      }
    }
  }

  get fields(): readonly StockField[] {
    return stockFields[this.screen.id]
      .filter((field) => {
        switch (field.key) {
          case 'method':
            return this.level === 'State';
          case 'upload':
            return (
              this.level === 'State' && this.values['method'] === RECEIPT_UPLOAD
            );
          case 'transferDate':
            return !!this.values['transfer'];
          case 'localSupplier':
            return this.values['supplier'] === NEW_LOCAL_SUPPLIER;
          case 'state':
            // With a Serviceline → State selection, that state is the destination state.
            return this.level === 'National' && !this.needsServiceSelection;
          case 'district':
            return this.level === 'State' || !!this.values['state'];
          case 'block':
            return (
              this.level === 'District' ||
              (this.level === 'National' && !!this.values['district'])
            );
          case 'destination':
            return !!this.values['destination'];
          case 'indentStore':
            return !!this.values['indentStore'];
          default:
            return !field.price || this.canViewPrice;
        }
      })
      .map((field) => ({
        ...field,
        required:
          field.required ||
          (field.key === 'district' && this.level === 'State') ||
          (field.key === 'block' && this.level === 'District'),
      }));
  }

  /** Read-only header values, shown in the info strip instead of inputs. */
  get infoFields(): readonly StockField[] {
    return this.fields.filter((field) => field.readOnly);
  }

  get inputFields(): readonly StockField[] {
    return this.fields.filter((field) => !field.readOnly);
  }

  get lineInfoFields(): StockField[] {
    return this.lineFields.filter((field) => field.readOnly);
  }

  get lineInputFields(): StockField[] {
    return this.lineFields.filter((field) => !field.readOnly);
  }

  trackField(_index: number, field: StockField): string {
    return field.key;
  }

  /** Item and batch get a wider column for their longer labels (name · code · strength · form). */
  lineColumn(field: StockField): string {
    if (field.type === 'search') return 'col-xs-12 col-sm-12 col-md-6 col-lg-4';
    return field.type === 'select'
      ? 'col-xs-12 col-sm-6 col-md-4 col-lg-3'
      : 'col-xs-12 col-sm-6 col-md-4 col-lg-2';
  }

  trackOption(_index: number, option: SelectOption): string | number {
    return option.value;
  }

  get lineFields(): StockField[] {
    const medicines = this.values['itemClass'] === 'Medicines';
    const item: StockField = {
      key: 'item',
      label: 'Item',
      type: 'search',
      required: true,
    };
    const batch: StockField = {
      key: 'batch',
      label: 'Batch No.',
      required: medicines,
    };
    const batchSelect: StockField = {
      ...batch,
      type: 'select',
      required: true,
    };
    const expiry: StockField = {
      key: 'expiry',
      label: 'Expiry Date',
      type: 'date',
      required: medicines,
    };
    const price = quantity('cost', 'Unit Cost', 0);
    const stock: StockField = {
      key: 'stock',
      label: 'Available Quantity',
      readOnly: true,
    };
    switch (this.screen.id) {
      case 'stock-entry':
        // BRD 3.2: Consumables take Per Item Cost "auto (line amount ÷
        // quantity) or entered"; Medicines take Unit Cost Price.
        return medicines
          ? [
              item,
              quantity('qty', 'Quantity'),
              { ...price, label: 'Unit Cost Price' },
              batch,
              expiry,
            ]
          : [
              item,
              quantity('qty', 'Quantity'),
              {
                ...quantity('amount', 'Line Amount (optional)', 0),
                required: false,
              },
              { ...price, label: 'Per Item Cost' },
              batch,
              expiry,
            ];
      case 'transfer':
        return [
          item,
          batchSelect,
          quantity('qty', 'Transfer Quantity'),
          stock,
          { ...expiry, readOnly: true, required: false },
          ...(this.canViewPrice
            ? [{ ...price, readOnly: true, required: false }]
            : []),
          ...(this.indentLines.length
            ? [
                {
                  key: 'indentPending',
                  label: 'Indent Pending',
                  readOnly: true,
                },
              ]
            : []),
        ];
      case 'local-purchase':
        return [
          item,
          quantity('qty', 'Quantity'),
          { key: 'perItemCost', label: 'Per Item Cost', readOnly: true },
          batch,
          expiry,
        ];
      case 'issue-to-camp':
        return [
          item,
          batchSelect,
          quantity('qty', 'Quantity Issued'),
          { ...quantity('returned', 'Returned Quantity', 0), required: false },
          stock,
        ];
      case 'receipt':
        return [];
    }
  }

  optionsFor(field: StockField, row: FormValues): SelectOption[] {
    if (field.key === 'batch') {
      return this.options['batch-' + row['item']] ?? [];
    }
    return this.options[field.key] ?? [];
  }

  /**
   * Options under a line's Item box. Against an indent only its open items
   * can be transferred, filtered by what the user typed; otherwise the last
   * L5 search (or the first page when the box is empty).
   */
  /**
   * Text under an empty Item list. On Transfer / Issue to Camp only items in stock are offered,
   * so an empty first page means the store holds no stock, not a wrong search.
   */
  noItemText(row: FormValues): string {
    const typed = String(row['itemSearch'] ?? '').trim();
    const storeOnly =
      this.screen.id === 'transfer' || this.screen.id === 'issue-to-camp';
    if (storeOnly && !typed && !this.indentLines.length && !this.firstItemPage.length) {
      const store = this.context?.storeName || 'this store';
      return `${store} has no stock. Receive stock first (Transfer Receipt or Stock Entry).`;
    }
    return 'No item found. Check the name or code.';
  }

  /** Hint under a dropdown that loaded with nothing to pick (the Camp list of Issue to Camp). */
  emptyOptionsHint(field: StockField, row: FormValues): string | null {
    if (field.key !== 'camp' || !this.options['camp'] || this.optionsFor(field, row).length) {
      return null;
    }
    const store = this.context?.storeName || 'this store';
    return `No camp is mapped under ${store}. Add a facility of type "Camp" with ${store} as its parent store.`;
  }

  itemOptionsFor(row: FormValues): SelectOption[] {
    if (!this.indentLines.length) return this.itemResults;
    const typed = row['item']
      ? ''
      : String(row['itemSearch'] ?? '')
          .trim()
          .toLowerCase();
    return this.indentLines
      .map((line) => this.items.find((item) => item.itemID === line.itemID))
      .filter((item): item is StockItem => !!item)
      .map((item) => this.toItemOption(item))
      .filter((option) => !typed || option.label.toLowerCase().includes(typed));
  }

  /** The user typed in an Item box: a changed text drops the chosen item. */
  searchItem(row: FormValues, text: string | number | null): void {
    // Choosing an option first writes its value (the item ID); optionSelected
    // then sets the item and its label (selectItem).
    if (typeof text !== 'string') return;
    if (row['item'] && text !== this.itemLabel(Number(row['item']))) {
      this.selectItem(row, null);
    }
    row['itemSearch'] = text;
    if (!this.indentLines.length) this.itemSearch$.next(text);
  }

  /** Opening an Item box shows the options for its own text. */
  focusItem(row: FormValues): void {
    if (this.indentLines.length) return;
    const text = row['item'] ? '' : String(row['itemSearch'] ?? '');
    if (text.trim().length < ITEM_SEARCH_MIN_LENGTH) {
      this.itemResults = this.firstItemPage;
    } else {
      this.itemSearch$.next(text);
    }
  }

  /** What the Item box shows for a chosen option. */
  readonly displayItem = (value: string | number | null): string =>
    typeof value === 'number' ? this.itemLabel(value) : value ?? '';

  itemLabel(itemID: number | null): string {
    const item = this.items.find((candidate) => candidate.itemID === itemID);
    return item ? this.toItemOption(item).label : '';
  }

  setValue(key: string, value: FieldValue): void {
    if (key === 'indent') {
      this.changeIndent(value === null ? null : Number(value));
      return;
    }
    this.values[key] = value;
    switch (key) {
      case 'itemClass':
        this.lines = [{}];
        this.loadItems();
        break;
      case 'state':
        this.values['district'] = null;
        this.values['block'] = null;
        this.options['district'] = [];
        this.options['block'] = [];
        if (value) this.loadDistricts(Number(value));
        break;
      case 'district':
        this.values['block'] = null;
        this.options['block'] = [];
        if (value && this.level === 'National') {
          this.loadBlocks(Number(value));
        }
        break;
      case 'supplier':
        if (value !== NEW_LOCAL_SUPPLIER) this.values['localSupplier'] = null;
        break;
      case 'transfer':
        this.loadTransferLines(value ? Number(value) : null);
        break;
      case 'method':
        this.clearFile('upload');
        break;
    }
    if (['state', 'district', 'block'].includes(key)) this.updateDestination();
  }

  changeSelection(
    row: FormValues,
    key: string,
    value: string | number | null,
  ): void {
    if (row === this.values) {
      this.setValue(key, value);
    } else if (key === 'item') {
      this.selectItem(row, value === null ? null : Number(value));
    } else if (key === 'batch') {
      this.selectBatch(row, value === null ? null : String(value));
    } else {
      row[key] = value;
    }
  }

  selectItem(line: FormValues, itemID: number | null): void {
    line['item'] = itemID;
    line['itemSearch'] = itemID ? this.itemLabel(itemID) : '';
    line['batch'] = null;
    line['expiry'] = null;
    line['stock'] = null;
    line['cost'] = null;
    line['nearExpiry'] = false;
    if (
      itemID &&
      (this.screen.id === 'transfer' || this.screen.id === 'issue-to-camp')
    ) {
      this.loadBatches(itemID);
    }
  }

  selectBatch(line: FormValues, batchNo: string | null): void {
    line['batch'] = batchNo;
    const batch = (this.batches[Number(line['item'])] ?? []).find(
      (candidate) => candidate.batchNo === batchNo,
    );
    line['expiry'] = batch ? this.fromApiDate(batch.expiryDate) : null;
    line['stock'] = batch ? batch.availableQty : null;
    line['cost'] = batch?.unitCost ?? null;
    line['nearExpiry'] = !!batch?.nearExpiry;
  }

  addLine(): void {
    this.lines.push({});
  }

  removeLine(index: number): void {
    this.lines.splice(index, 1);
  }

  // ---- Lookups (L2–L8, TR1, RC1, RC2) ----

  private loadInvoiceLookups(includeLocal: boolean): void {
    this.call(
      this.stockService.getManufacturers(this.selectedProviderServiceMapID),
      (manufacturers) =>
        (this.options['manufacturer'] = manufacturers.map((m) => ({
          value: m.manufacturerID,
          label: m.manufacturerName,
        }))),
    );
    this.call(
      this.stockService.getSuppliers(
        includeLocal,
        this.selectedProviderServiceMapID,
      ),
      (suppliers) => {
        const options: SelectOption[] = suppliers.map((s) => ({
          value: s.supplierID,
          label: s.isLocal ? `${s.supplierName} (local)` : s.supplierName,
        }));
        this.options['supplier'] = includeLocal
          ? [
              ...options,
              { value: NEW_LOCAL_SUPPLIER, label: 'Add local supplier' },
            ]
          : options;
      },
    );
  }

  /** The chosen Serviceline + State, else the one of the user's store. */
  private get selectedProviderServiceMapID(): number | null {
    return (
      this.providerServiceMapID ?? this.context?.providerServiceMapID ?? null
    );
  }

  /**
   * L5, first page (no search text). Issue to Camp has no item class, so it
   * lists both classes. L5 returns at most 500 items: the rest are found by
   * typing in the Item box (searchItem).
   */
  private loadItems(): void {
    this.items = [];
    this.firstItemPage = [];
    this.itemResults = [];
    const version = this.loadVersion;
    this.fetchItems().subscribe((items) => {
      if (version !== this.loadVersion || !items) return;
      this.rememberItems(items);
      this.firstItemPage = items.map((item) => this.toItemOption(item));
      this.itemResults = this.firstItemPage;
      // Item class changed while an indent is chosen: refill its lines.
      if (this.indentLines.length) this.loadIndentItems();
    });
  }

  /** L5 for the screen's item class(es); null when a call failed (the error is shown). */
  private fetchItems(searchText?: string): Observable<StockItem[] | null> {
    const onlyInStock =
      this.screen.id === 'transfer' || this.screen.id === 'issue-to-camp';
    const classes: ItemClass[] =
      this.screen.id === 'issue-to-camp'
        ? ['Consumables', 'Medicines']
        : [this.values['itemClass'] as ItemClass];
    return forkJoin(
      classes.map((itemClass) =>
        searchText === undefined
          ? this.stockService.getItemsByClass(itemClass, onlyInStock)
          : this.stockService.getItemsByClass(
              itemClass,
              onlyInStock,
              searchText,
            ),
      ),
    ).pipe(
      map((responses) => {
        const failed = responses.find((r) => r?.statusCode !== 200);
        if (failed) {
          this.alertService.alert(
            failed?.errorMessage || DEFAULT_ERROR,
            'error',
          );
          return null;
        }
        return responses.flatMap((r) => r.data ?? []);
      }),
      catchError(() => of(null)),
    );
  }

  private rememberItems(items: StockItem[]): void {
    for (const item of items) {
      if (!this.items.some((known) => known.itemID === item.itemID)) {
        this.items.push(item);
      }
    }
  }

  /** Name · code · strength UOM · form: the code tells same-named items apart. */
  private toItemOption(item: StockItem): SelectOption {
    const strength = [item.strength, item.uomName]
      .filter((part) => !!part)
      .join(' ');
    return {
      value: item.itemID,
      label: [item.itemName?.trim(), item.itemCode, strength, item.itemForm]
        .filter((part) => !!part)
        .join(' · '),
    };
  }

  private loadBatches(itemID: number): void {
    if (this.batches[itemID]) return;
    this.call(this.stockService.getItemBatches(itemID), (batches) => {
      this.batches[itemID] = batches;
      this.options['batch-' + itemID] = batches.map((batch) => ({
        value: batch.batchNo,
        label: `${batch.batchNo} · Exp ${this.formatApiDate(batch.expiryDate)} · Avl ${batch.availableQty}`,
      }));
    });
  }

  private loadTransferInfo(): void {
    this.call(this.stockService.getNewTransferInfo(), (info) => {
      this.values['number'] = info.transferNo;
      this.values['date'] = this.fromApiDate(info.transferDate);
      this.values['store'] = info.fromStoreName;
    });
  }

  // ---- Transfer against an approved indent (BRD 3.3, 3.4; Indent API) ----

  /**
   * Indents raised to this store that the store has approved (fully or in
   * part). Assets are not moved by Stock Transfer, so asset indents are left
   * out. The list is optional: a transfer can always be pushed without one.
   */
  private loadApprovedIndents(): void {
    this.approvedIndents = [];
    this.options['indent'] = [];
    const version = this.loadVersion;
    this.stockService
      .getApprovedIndents({
        status: OPEN_INDENT_STATUSES,
        pageNo: 1,
        pageSize: 100,
      })
      .subscribe(
        (response: any) => {
          if (version !== this.loadVersion) return;
          if (response?.statusCode !== 200) {
            this.alertService.alert(
              (response?.errorMessage ||
                'Approved indents could not be loaded.') +
                ' You can still make a transfer without an indent.',
              'error',
            );
            return;
          }
          // The list comes as an array, or as a page { rows }.
          const rows: any[] = Array.isArray(response.data)
            ? response.data
            : Array.isArray(response.data?.rows)
              ? response.data.rows
              : [];
          this.approvedIndents = rows.filter(
            (row) =>
              row?.indentType !== 'ASSETS' && this.isIndentFromDestination(row),
          );
          this.options['indent'] = this.approvedIndents.map((row) => ({
            value: Number(row.indentId),
            label: [row.indentNumber, row.fromStoreName, row.status]
              .filter((part) => !!part)
              .join(' · '),
          }));
        },
        () => undefined,
      );
  }

  /**
   * National's destination state is the State chosen at the top, so only
   * indents raised from that state can go on this transfer.
   */
  private isIndentFromDestination(row: any): boolean {
    const stateID = this.selectedState?.stateID;
    return (
      this.level !== 'National' ||
      !this.needsServiceSelection ||
      !stateID ||
      !this.hasValue(row?.fromStateID) ||
      Number(row.fromStateID) === Number(stateID)
    );
  }

  /** Choosing another indent replaces the item lines, so ask first if items were entered. */
  private changeIndent(indentID: number | null): void {
    const previous = (this.values['indent'] as number | null) ?? null;
    this.values['indent'] = indentID;
    if (!this.lines.some((line) => !!line['item'])) {
      this.selectIndent(indentID);
      return;
    }
    this.alertService
      .confirm(
        'Confirm',
        'Changing the indent replaces the item lines. Do you want to continue?',
      )
      .subscribe((confirmed) => {
        if (confirmed) {
          this.selectIndent(indentID);
        } else {
          // Put the dropdown back to the current indent.
          this.values['indent'] = null;
          setTimeout(() => (this.values['indent'] = previous));
        }
      });
  }

  private selectIndent(indentID: number | null): void {
    this.indentLines = [];
    this.checkingIndentItems = false;
    this.lines = [{}];
    const row = this.approvedIndents.find(
      (r) => Number(r.indentId) === indentID,
    );
    this.values['indentStore'] = row?.fromStoreName ?? null;
    if (!indentID) return;
    this.applyIndentDestination(row);
    this.call(this.indentService.getIndent(indentID), (indent: any) => {
      if (this.values['indent'] !== indentID) return;
      this.values['indentStore'] =
        indent?.fromStoreName ?? this.values['indentStore'];
      this.indentLines = (Array.isArray(indent?.items) ? indent.items : [])
        .filter((line: any) => line?.lineType !== 'ASSET')
        .map((line: any) => {
          const approvedQty = Number(line.approvedQty ?? 0);
          const fulfilledQty = Number(line.fulfilledQty ?? 0);
          return {
            indentItemID: Number(line.indentItemId),
            itemID: Number(line.itemId),
            itemName: line.itemName ?? '',
            approvedQty,
            fulfilledQty,
            pendingQty: Math.max(approvedQty - fulfilledQty, 0),
          };
        })
        .filter((line: IndentLine) => line.pendingQty > 0);
      if (!this.indentLines.length) {
        this.alertService.alert(
          `Indent ${row?.indentNumber ?? ''} has no approved quantity left to transfer.`,
          'info',
        );
        this.values['indent'] = null;
        this.values['indentStore'] = null;
        return;
      }
      this.loadIndentItems();
    });
  }

  /** Location of the store that raised the indent (fromStateID…); null when the API did not send it. */
  private indentLocation(row: any): Record<LocationKey, number | null> | null {
    if (!row || !this.hasValue(row.fromStateID)) return null;
    const id = (value: any) => (this.hasValue(value) ? Number(value) : null);
    return {
      state: id(row.fromStateID),
      district: id(row.fromDistrictID),
      block: id(row.fromBlockID),
    };
  }

  private get selectedIndentRow(): any {
    const indentID = this.values['indent'];
    return this.approvedIndents.find(
      (row) => Number(row.indentId) === Number(indentID),
    );
  }

  /**
   * The transfer goes to the store that raised the indent. An indent is
   * always raised to the store one level up, so National gets State indents,
   * State gets District indents and District gets Block / TU indents. Only
   * the location field of that level is used: a State store also has the
   * district it sits in, which must not turn it into a district destination.
   */
  private applyIndentDestination(row: any): void {
    const location = this.indentLocation(row);
    if (!location) return;
    switch (this.level) {
      case 'State':
        this.setValue('district', location.district);
        break;
      case 'District':
        this.setValue('block', location.block);
        break;
      case 'National':
        // The State chosen at the top is the destination: no district or block.
        this.values['district'] = null;
        this.values['block'] = null;
        this.options['block'] = [];
        this.destinationsLoaded['block'] = false;
        this.updateDestination();
        break;
    }
  }

  /** Against an indent the destination must be the store that raised it. */
  private indentDestinationError(): string {
    if (this.screen.id !== 'transfer' || !this.indentLines.length) return '';
    const row = this.selectedIndentRow;
    const location = this.indentLocation(row);
    if (!location) return '';
    const chosen = (key: LocationKey) =>
      this.hasValue(this.values[key]) ? Number(this.values[key]) : null;
    const matches =
      this.level === 'State'
        ? chosen('district') === location.district
        : this.level === 'District'
          ? chosen('block') === location.block
          : chosen('district') === null && chosen('block') === null;
    return matches
      ? ''
      : `Indent ${row?.indentNumber ?? ''} was raised by ${row?.fromStoreName ?? 'another store'}. Send the transfer to that store, or clear the indent.`;
  }

  /**
   * Indent items that are not in the first L5 page (500 items) are looked up
   * by name, so that every open item that is in stock gets its line.
   */
  private loadIndentItems(): void {
    const missing = [
      ...new Set(
        this.indentLines
          .filter(
            (line) => !this.items.some((item) => item.itemID === line.itemID),
          )
          .map((line) => line.itemName.trim())
          .filter((name) => !!name),
      ),
    ];
    if (!missing.length) {
      this.applyIndentLines();
      return;
    }
    const version = this.loadVersion;
    const indentID = this.values['indent'];
    this.checkingIndentItems = true;
    forkJoin(missing.map((name) => this.fetchItems(name))).subscribe(
      (results) => {
        if (
          version !== this.loadVersion ||
          this.values['indent'] !== indentID
        ) {
          return;
        }
        this.checkingIndentItems = false;
        results.forEach((items) => items && this.rememberItems(items));
        this.applyIndentLines();
      },
      () => (this.checkingIndentItems = false),
    );
  }

  /**
   * One line per open indent item that this store has in stock for the
   * chosen item class, pre-filled with the pending quantity. The user picks
   * the batch and can lower the quantity, or add a line for another batch.
   */
  private applyIndentLines(): void {
    const lines: FormValues[] = [];
    for (const indentLine of this.indentLines) {
      if (!this.items.some((item) => item.itemID === indentLine.itemID)) {
        continue;
      }
      const line: FormValues = {};
      this.selectItem(line, indentLine.itemID);
      line['qty'] = indentLine.pendingQty;
      lines.push(line);
    }
    this.lines = lines.length ? lines : [{}];
  }

  private indentLineForItem(itemID: number): IndentLine | undefined {
    return this.indentLines.find((line) => line.itemID === itemID);
  }

  /** Open indent items that cannot go on this transfer: not in stock, or of the other item class. */
  get unavailableIndentItems(): IndentLine[] {
    if (this.checkingIndentItems) return [];
    return this.indentLines.filter(
      (line) => !this.items.some((item) => item.itemID === line.itemID),
    );
  }

  get unavailableIndentItemsText(): string {
    return this.unavailableIndentItems
      .map((line) => `${line.itemName} (pending ${line.pendingQty})`)
      .join(', ');
  }

  /**
   * Destination dropdowns come from L7 getTransferDestinations: only places
   * with a store of the user's serviceline are listed. State → District (by
   * stateID) → Block / TU (by districtID). National may stop at any of the
   * three; State picks one of its districts; District one of its blocks.
   */
  private loadFirstDestinations(): void {
    this.destinationsLoaded = {};
    const stateID: number | null =
      this.selectedState?.stateID ?? this.context?.stateID ?? null;
    if (this.level === 'National' && this.needsServiceSelection) {
      // The State chosen at the top is the destination state; National may
      // stop there or pick one of its districts and blocks / TUs.
      if (stateID) {
        this.options['state'] = [{ value: stateID, label: this.stateName }];
        this.values['state'] = stateID;
        this.loadDistricts(stateID);
        this.updateDestination();
      }
    } else if (this.level === 'National') {
      this.loadDestinations('state', null);
    }
    if (this.level === 'State' && stateID) {
      this.loadDistricts(stateID);
    }
    if (this.level === 'District' && this.context?.districtID) {
      this.loadBlocks(this.context.districtID);
    }
  }

  private loadDistricts(stateID: number): void {
    this.loadDestinations('district', stateID);
  }

  private loadBlocks(districtID: number, onLoaded?: () => void): void {
    this.loadDestinations('block', districtID, onLoaded);
  }

  private loadDestinations(
    key: LocationKey,
    parentID: number | null,
    onLoaded?: () => void,
  ): void {
    this.destinationsLoaded[key] = false;
    this.call(
      this.stockService.getTransferDestinations(
        DESTINATION_LEVEL[key],
        parentID,
      ),
      (destinations) => {
        this.options[key] = (destinations ?? []).map((destination) => ({
          value: destination.id,
          label: destination.storeName
            ? `${destination.name} · ${destination.storeName}`
            : destination.name,
        }));
        this.destinationsLoaded[key] = true;
        onLoaded?.();
      },
    );
  }

  /**
   * L7 lists only places with a store of this serviceline. An empty list at
   * the level the user must send to means that store has not been created.
   */
  get destinationNote(): string {
    if (this.screen.id !== 'transfer') return '';
    const empty = (key: LocationKey) =>
      !!this.destinationsLoaded[key] && !(this.options[key] ?? []).length;
    const serviceline = this.serviceline?.serviceName ?? 'this serviceline';
    if (this.level === 'State' && empty('district')) {
      return `No district of your state has a ${serviceline} store yet. A store must be created before stock can be sent.`;
    }
    if (this.level === 'District' && empty('block')) {
      return `No Block / TU of your district has a ${serviceline} store yet. A store must be created before stock can be sent.`;
    }
    if (this.level === 'National' && empty('district')) {
      return `No district of ${this.stateName || 'this state'} has a ${serviceline} store yet. You can still send to the State store.`;
    }
    if (
      this.level === 'National' &&
      this.values['district'] &&
      empty('block')
    ) {
      return `No Block / TU of this district has a ${serviceline} store yet. You can still send to the District store.`;
    }
    return '';
  }

  /** The deepest location chosen is where the stock goes. */
  private updateDestination(): void {
    const key = (['block', 'district', 'state'] as LocationKey[]).find(
      (k) => !!this.values[k],
    );
    const option = key
      ? (this.options[key] ?? []).find(
          (candidate) => candidate.value === this.values[key],
        )
      : undefined;
    this.values['destination'] =
      key && option ? `${option.label} (${LOCATION_LEVEL[key]})` : null;
  }

  private loadCamps(): void {
    this.call(
      this.stockService.getCamps(),
      (camps) =>
        (this.options['camp'] = camps.map((camp) => ({
          value: camp.campID,
          label: camp.campName,
        }))),
    );
  }

  private loadPendingTransfers(): void {
    this.call(
      this.stockService.getPendingTransfers(),
      (transfers) =>
        (this.options['transfer'] = transfers.map((t) => ({
          value: t.transferID,
          label: `${t.transferNo} · from ${t.fromStoreName}`,
        }))),
    );
  }

  private loadTransferLines(transferID: number | null): void {
    this.lines = [];
    this.values['transferDate'] = null;
    this.values['receiver'] = null;
    this.clearFile('upload');
    if (!transferID) return;
    this.call(this.stockService.getTransferLines(transferID), (transfer) => {
      this.values['transferDate'] = this.fromApiDate(transfer.transferDate);
      this.values['store'] = transfer.receivingStoreName;
      this.values['receiver'] = transfer.receivedBy;
      // A line already received has pendingQty 0 and cannot be sent again.
      this.lines = transfer.items
        .filter((line) => line.pendingQty > 0)
        .map((line) => ({
          transferItemID: line.transferItemID,
          item: line.itemName,
          batch: line.batchNo,
          expiry: this.fromApiDate(line.expiryDate),
          qty: line.transferredQty,
          actual: line.transferredQty,
          damaged: 0,
          reason: null,
          damageRemarks: null,
        }));
      if (!this.lines.length) {
        this.alertService.alert(
          'All items of this transfer are already received.',
          'info',
        );
      }
    });
  }

  // ---- Files (LP1, RC4, RC5, document download) ----

  selectFile(input: HTMLInputElement, field: StockField): void {
    const file = input.files?.[0] ?? null;
    const receipt = field.key === 'upload';
    const limit = receipt ? 10 : 5;
    const validType =
      !!file &&
      (receipt
        ? /\.(xlsx|pdf)$/i.test(file.name)
        : /\.(pdf|jpe?g|png)$/i.test(file.name));
    this.clearFile(field.key);
    if (!file) return;
    if (!validType || file.size > limit * 1024 * 1024) {
      input.value = '';
      this.alertService.alert(
        receipt
          ? 'Choose an .xlsx or PDF file of up to 10 MB.'
          : 'Choose a PDF, JPG or PNG file of up to 5 MB.',
        'error',
      );
      return;
    }
    if (receipt && !this.values['transfer']) {
      input.value = '';
      this.alertService.alert('Select a transfer reference first.', 'error');
      return;
    }
    this.files[field.key] = file;
    this.values[field.key] = file.name;
    if (receipt) {
      this.call(
        this.stockService.uploadReceiptDocument(
          Number(this.values['transfer']),
          file,
        ),
        (upload) => this.applyReceiptUpload(upload),
        undefined,
        () => this.clearFile(field.key),
      );
    } else {
      this.call(
        this.stockService.uploadLocalPurchaseInvoice(file),
        (document) => (this.values['invoiceDocumentID'] = document.documentID),
        undefined,
        () => this.clearFile(field.key),
      );
    }
  }

  private clearFile(key: string): void {
    this.files[key] = null;
    this.values[key] = null;
    if (key === 'upload') this.values['documentID'] = null;
    if (key === 'invoiceCopy') this.values['invoiceDocumentID'] = null;
  }

  /** RC5: .xlsx rows fill the lines for review; a PDF is kept as proof only. */
  private applyReceiptUpload(upload: ReceiptUpload): void {
    this.values['documentID'] = upload.documentID;
    for (const row of upload.lines ?? []) {
      const line = this.lines.find(
        (candidate) => candidate['transferItemID'] === row.transferItemID,
      );
      if (!line) continue;
      line['actual'] = row.actualQty ?? line['actual'];
      line['damaged'] = row.damagedQty ?? 0;
      line['reason'] = row.reason ?? null;
      line['damageRemarks'] = row.damageRemarks ?? null;
    }
    const errors = upload.errors ?? [];
    if (errors.length) {
      const shown = errors
        .slice(0, 5)
        .map((error) => `Row ${error.rowNo}: ${error.message}`)
        .join('\n');
      const more = errors.length > 5 ? `\n…and ${errors.length - 5} more.` : '';
      this.alertService.alert(
        `Some rows could not be read. Check the lines below.\n${shown}${more}`,
        'error',
      );
    }
  }

  downloadReceiptTemplate(): void {
    const transferID = Number(this.values['transfer']);
    this.stockService.downloadReceiptTemplate(transferID).subscribe(
      (blob) => this.saveBlob(blob, `Receipt_Template_${transferID}.xlsx`),
      () => undefined,
    );
  }

  downloadInvoice(purchase: LocalPurchaseDetail): void {
    const documentID =
      purchase.invoiceFile?.documentID ?? purchase.invoiceDocumentID;
    this.stockService.downloadDocument(documentID).subscribe(
      (blob) =>
        this.saveBlob(
          blob,
          purchase.invoiceFile?.fileName ||
            `Invoice_${purchase.localPurchaseNo}`,
        ),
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

  get missingRequiredFile(): boolean {
    return this.fields.some((field) => {
      if (field.type !== 'file' || !field.required) return false;
      const documentKey =
        field.key === 'upload' ? 'documentID' : 'invoiceDocumentID';
      return !this.values[documentKey];
    });
  }

  // ---- Save ----

  submit(form: NgForm): void {
    if (form.invalid || this.missingRequiredFile || !this.lines.length) {
      form.control.markAllAsTouched();
      this.alertService.alert('Please fill all mandatory fields.', 'error');
      return;
    }
    const error = this.lineError();
    if (error) {
      this.alertService.alert(error, 'error');
      return;
    }
    this.alertService
      .confirm('Confirm', `Do you want to ${this.screen.action.toLowerCase()}?`)
      .subscribe((confirmed) => {
        if (!confirmed) return;
        switch (this.screen.id) {
          case 'stock-entry':
            return this.saveStockEntry(form);
          case 'transfer':
            return this.saveTransfer(form);
          case 'receipt':
            return this.saveReceipt(form);
          case 'local-purchase':
            return this.saveLocalPurchase(form);
          case 'issue-to-camp':
            return this.saveCampIssue(form);
        }
      });
  }

  private saveStockEntry(form: NgForm): void {
    const v = this.values;
    this.save(
      this.stockService.saveStockEntry({
        providerServiceMapID: this.providerServiceMapID,
        itemClass: v['itemClass'] as ItemClass,
        referenceNo: this.text(v['reference']) as string,
        entryDate: this.toApiDate(v['date']) as string,
        manufacturerID: Number(v['manufacturer']),
        supplierID: Number(v['supplier']),
        invoiceNo: this.text(v['invoice']) as string,
        invoiceDate: this.toApiDate(v['invoiceDate']) as string,
        invoiceCost: Number(v['invoiceCost']),
        poNo: this.text(v['po']),
        items: this.lines.map((line) => ({
          itemID: Number(line['item']),
          quantity: Number(line['qty']),
          unitCost: Number(line['cost']),
          // A Consumables Line Amount goes as is; the API works out the unit cost.
          ...(this.hasValue(line['amount'])
            ? { lineAmount: Number(line['amount']) }
            : {}),
          batchNo: this.text(line['batch']),
          expiryDate: this.toApiDate(line['expiry']),
        })),
      }),
      form,
      (saved) =>
        `Stock entry ${saved.stockEntryNo} saved.` +
        (saved.invoiceCostMismatch
          ? ` Note: the invoice cost (${this.formatAmount(Number(v['invoiceCost']))}) differs from the item total` +
            (saved.totalLineAmount !== undefined &&
            saved.totalLineAmount !== null
              ? ` (${this.formatAmount(saved.totalLineAmount)}).`
              : '.')
          : ''),
    );
  }

  private saveTransfer(form: NgForm): void {
    const v = this.values;
    const id = (key: string) => (v[key] ? Number(v[key]) : null);
    this.save(
      this.stockService.saveTransfer({
        providerServiceMapID: this.providerServiceMapID,
        referenceNo: this.text(v['reference']) as string,
        itemClass: v['itemClass'] as ItemClass,
        // State sends only a district; District sends only a block / TU.
        toStateID: this.level === 'National' ? id('state') : null,
        toDistrictID: this.level === 'District' ? null : id('district'),
        toBlockID: id('block'),
        challanNo: this.text(v['challan']),
        indentID: this.indentLines.length ? this.number(v['indent']) : null,
        remarks: this.text(v['remarks']),
        items: this.lines.map((line) => ({
          itemID: Number(line['item']),
          batchNo: String(line['batch']),
          quantity: Number(line['qty']),
          indentItemID:
            this.indentLineForItem(Number(line['item']))?.indentItemID ?? null,
          remarks: null,
        })),
      }),
      form,
      (saved) => {
        this.loadTransferReceipt(saved.transferID);
        const indent = saved.indentStatus
          ? ` Indent is now ${saved.indentStatus}.`
          : '';
        return `Transfer ${saved.transferNo} saved and sent to ${saved.toStoreName}.${indent} Print the transfer receipt below.`;
      },
    );
  }

  private loadTransferReceipt(transferID: number): void {
    this.call(
      this.stockService.getTransferReceipt(transferID),
      (receipt) => (this.transferReceipt = receipt),
    );
  }

  private saveReceipt(form: NgForm): void {
    const v = this.values;
    const upload = this.level === 'State' && v['method'] === RECEIPT_UPLOAD;
    this.save(
      this.stockService.saveReceipt({
        transferID: Number(v['transfer']),
        receiptDate: this.toApiDate(v['date']) as string,
        entryMethod: upload ? 'Upload' : 'Manual',
        documentID: upload ? Number(v['documentID']) : null,
        items: this.lines.map((line) => ({
          transferItemID: Number(line['transferItemID']),
          actualQty: Number(line['actual'] ?? 0),
          damagedQty: Number(line['damaged'] ?? 0),
          reason: this.needsReason(line)
            ? (line['reason'] as DiscrepancyReason)
            : null,
          damageRemarks: this.hasDamage(line)
            ? this.text(line['damageRemarks'])
            : null,
        })),
      }),
      form,
      (saved) =>
        `Receipt ${saved.receiptNo} saved. Transfer is now ${saved.transferStatus}.` +
        (saved.discrepancyIDs?.length
          ? ` ${saved.discrepancyIDs.length} discrepancy record(s) sent to the sender.`
          : ''),
    );
  }

  private saveLocalPurchase(form: NgForm): void {
    if (this.values['supplier'] === NEW_LOCAL_SUPPLIER) {
      // L4 first; on success the new supplier is selected, so a failed
      // purchase save can be retried without adding the supplier twice.
      this.saving = true;
      this.call(
        this.stockService.saveLocalSupplier({
          supplierName: this.text(this.values['localSupplier']) as string,
        }),
        (supplier) => {
          const options = this.options['supplier'] ?? [];
          this.options['supplier'] = [
            ...options.slice(0, -1),
            {
              value: supplier.supplierID,
              label: `${supplier.supplierName} (local)`,
            },
            ...options.slice(-1),
          ];
          this.values['supplier'] = supplier.supplierID;
          this.values['localSupplier'] = null;
          this.saveLocalPurchase(form);
        },
        () => (this.saving = false),
      );
      return;
    }
    const v = this.values;
    this.save(
      this.stockService.saveLocalPurchase({
        itemClass: v['itemClass'] as ItemClass,
        manufacturerID: Number(v['manufacturer']),
        supplierID: Number(v['supplier']),
        invoiceNo: this.text(v['invoice']) as string,
        invoiceDate: this.toApiDate(v['invoiceDate']) as string,
        invoiceCost: Number(v['invoiceCost']),
        invoiceDocumentID: Number(v['invoiceDocumentID']),
        items: this.lines.map((line) => ({
          itemID: Number(line['item']),
          quantity: Number(line['qty']),
          batchNo: this.text(line['batch']),
          expiryDate: this.toApiDate(line['expiry']),
        })),
      }),
      form,
      (saved) => {
        this.loadMyPurchases();
        return `Local purchase ${saved.localPurchaseNo} sent to ${this.values['parent'] || 'the level above'} for approval. Per item cost ${this.formatAmount(saved.perItemCost)}.`;
      },
    );
  }

  private saveCampIssue(form: NgForm): void {
    const v = this.values;
    this.save(
      this.stockService.saveCampIssue({
        campID: Number(v['camp']),
        issueDate: this.toApiDate(v['date']) as string,
        personsScreened: this.number(v['screened']),
        testsDone: this.number(v['tested']),
        remarks: this.text(v['remarks']),
        items: this.lines.map((line) => ({
          itemID: Number(line['item']),
          batchNo: String(line['batch']),
          quantityIssued: Number(line['qty']),
          returnedQty: Number(line['returned'] ?? 0),
        })),
      }),
      form,
      (saved) => `Camp issue ${saved.campIssueNo} saved.`,
    );
  }

  /** Runs a save; on success shows the message, clears the form and reloads stock. */
  private save<T>(
    request: Observable<ApiResponse<T>>,
    form: NgForm,
    message: (saved: T) => string,
  ): void {
    this.saving = true;
    this.call(
      request,
      (saved) => {
        this.alertService.alert(message(saved), 'success');
        form.resetForm();
        // Stock changed, so cached batches are stale.
        this.batches = {};
        // resetForm clears the model on the next tick; reload the screen after it.
        // The transfer receipt (if any) stays on screen for printing.
        setTimeout(() => this.startScreen());
      },
      () => (this.saving = false),
    );
  }

  // ---- Camp issues and later returns (IC3, IC2) ----

  private loadCampIssues(): void {
    this.call(
      this.stockService.getCampIssueList({ pageNo: 1, pageSize: 10 }),
      (list) => (this.campIssues = list?.items ?? []),
    );
  }

  /** BRD 3.7: the camp brings back unused items later; returns add back to block stock. */
  openReturn(issue: CampIssueSummary): void {
    this.returnIssue = issue;
    this.returnTotals = {};
    for (const line of issue.items) {
      this.returnTotals[line.campIssueItemID] = line.returnedQty;
    }
  }

  closeReturn(): void {
    this.returnIssue = null;
    this.returnTotals = {};
  }

  canRecordReturn(issue: CampIssueSummary): boolean {
    return issue.items.some((line) => line.returnedQty < line.quantityIssued);
  }

  /** IC2 takes the new total returned per line; it can only go up, to the issued quantity. */
  saveReturn(): void {
    const issue = this.returnIssue;
    if (!issue) return;
    const changed: { campIssueItemID: number; returnedQty: number }[] = [];
    for (const line of issue.items) {
      const total = this.returnTotals[line.campIssueItemID];
      if (total === null || total === undefined || String(total) === '') {
        this.alertService.alert(
          `Enter the total returned for ${line.itemName}.`,
          'error',
        );
        return;
      }
      if (Number(total) < line.returnedQty) {
        this.alertService.alert(
          `Returned quantity for ${line.itemName} cannot go below ${line.returnedQty}, already returned.`,
          'error',
        );
        return;
      }
      if (Number(total) > line.quantityIssued) {
        this.alertService.alert(
          `Returned quantity for ${line.itemName} cannot exceed issued quantity (${line.quantityIssued}).`,
          'error',
        );
        return;
      }
      if (Number(total) > line.returnedQty) {
        changed.push({
          campIssueItemID: line.campIssueItemID,
          returnedQty: Number(total),
        });
      }
    }
    if (!changed.length) {
      this.alertService.alert(
        'Enter a returned quantity above what is already returned.',
        'error',
      );
      return;
    }
    const added = changed.reduce((sum, line) => {
      const before =
        issue.items.find(
          (item) => item.campIssueItemID === line.campIssueItemID,
        )?.returnedQty ?? 0;
      return sum + line.returnedQty - before;
    }, 0);
    this.alertService
      .confirm(
        'Confirm',
        `Record ${added} returned unit(s) for ${issue.campIssueNo}? They are added back to your stock.`,
      )
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.savingReturn = true;
        this.call(
          this.stockService.updateCampIssueReturn(issue.campIssueID, changed),
          () => {
            this.alertService.alert(
              `Return saved for ${issue.campIssueNo}. ${added} unit(s) are back in your stock.`,
              'success',
            );
            this.closeReturn();
            this.loadCampIssues();
            // Batch stock went up: reload batches of items already on the form.
            new Set(
              this.lines
                .map((line) => Number(line['item']))
                .filter((itemID) => itemID > 0),
            ).forEach((itemID) => this.loadBatches(itemID));
          },
          () => (this.savingReturn = false),
        );
      });
  }

  // ---- Local purchase lists and approval (LP3–LP5) ----

  private loadMyPurchases(): void {
    this.call(
      this.stockService.getLocalPurchaseList('Mine', {
        pageNo: 1,
        pageSize: 10,
      }),
      (list) => (this.myPurchases = list.items),
    );
  }

  private loadPendingApprovals(): void {
    this.call(
      this.stockService.getLocalPurchaseList('ForApproval', {
        status: 'Pending',
        pageNo: 1,
        pageSize: 50,
      }),
      (list) => (this.pendingApprovals = list.items),
    );
  }

  openApproval(purchase: LocalPurchaseSummary): void {
    this.approvalForm = {};
    this.call(
      this.stockService.getLocalPurchaseByID(purchase.localPurchaseID),
      (detail) => (this.approval = detail),
    );
  }

  closeApproval(): void {
    this.approval = null;
  }

  submitApproval(form: NgForm): void {
    const approval = this.approval;
    if (!approval || form.invalid) return;
    const action = this.approvalForm['action'] as 'Approve' | 'Reject';
    this.alertService
      .confirm(
        'Confirm',
        `Do you want to ${action.toLowerCase()} local purchase ${approval.localPurchaseNo}?`,
      )
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.saving = true;
        this.call(
          this.stockService.approveLocalPurchase(
            approval.localPurchaseID,
            action,
            action === 'Reject' ? this.text(this.approvalForm['reason']) : null,
          ),
          (result) => {
            this.alertService.alert(
              `Local purchase ${approval.localPurchaseNo} ${result.approvalStatus.toLowerCase()}.`,
              'success',
            );
            this.approval = null;
            this.loadPendingApprovals();
          },
          () => (this.saving = false),
        );
      });
  }

  // ---- Display helpers ----

  minDate(key: string): Date | null {
    if (key === 'expiry') return this.addDays(this.today, 1);
    if (this.screen.id === 'receipt' && key === 'date') {
      // BRD 3.5: receipt date is not before the transfer date.
      const transferDate = this.values['transferDate'];
      return transferDate instanceof Date ? transferDate : null;
    }
    return null;
  }

  maxDate(key: string): Date | null {
    return key === 'expiry' ? null : this.today;
  }

  preventTyping(event: KeyboardEvent): void {
    if (event.key !== 'Tab') event.preventDefault();
  }

  displayValue(row: FormValues, key: string): string {
    if (key === 'perItemCost') return this.perItemCost;
    if (key === 'indentPending') {
      const indentLine = this.indentLineForItem(Number(row['item']));
      return indentLine ? String(indentLine.pendingQty) : '';
    }
    const value = row[key];
    if (
      key === 'cost' &&
      value !== null &&
      value !== undefined &&
      value !== ''
    ) {
      return this.formatAmount(Number(value));
    }
    if (value instanceof Date) return formatDate(value, 'dd/MM/yyyy', 'en-US');
    return value === null || value === undefined ? '' : String(value);
  }

  /** Per Item Cost = Invoice Cost ÷ total quantity of all lines (as the API stores it). */
  get perItemCost(): string {
    const totalQuantity = this.lines.reduce(
      (total, line) => total + Number(line['qty'] ?? 0),
      0,
    );
    const invoiceCost = this.values['invoiceCost'];
    return totalQuantity > 0 &&
      invoiceCost !== null &&
      invoiceCost !== undefined &&
      invoiceCost !== ''
      ? this.formatAmount(Number(invoiceCost) / totalQuantity)
      : '';
  }

  formatAmount(amount: number | null | undefined): string {
    return amount === null || amount === undefined
      ? '–'
      : '₹ ' + formatNumber(amount, 'en-US', '1.2-2');
  }

  formatApiDate(value: string | null | undefined): string {
    const date = this.fromApiDate(value);
    return date ? formatDate(date, 'dd/MM/yyyy', 'en-US') : '';
  }

  storeLocation(store: TransferReceipt['toStore']): string {
    return [store.blockName, store.districtName, store.stateName]
      .filter((part) => !!part)
      .join(', ');
  }

  isNearExpiry(line: FormValues): boolean {
    return this.screen.id === 'transfer' && line['nearExpiry'] === true;
  }

  needsReason(line: FormValues): boolean {
    return Number(line['actual']) < Number(line['qty']);
  }

  hasDamage(line: FormValues): boolean {
    return Number(line['damaged']) > 0;
  }

  transferredQty(line: FormValues): number {
    return Number(line['qty'] ?? 0);
  }

  lineAmount(line: FormValues): number {
    if (this.hasValue(line['amount'])) return Number(line['amount']);
    return Number(line['qty'] ?? 0) * Number(line['cost'] ?? 0);
  }

  /**
   * Number inputs. On a Consumables stock entry line, a Line Amount works out
   * the Per Item Cost (amount ÷ quantity); typing a Per Item Cost instead
   * clears the Line Amount, so the two never disagree.
   */
  numberChanged(row: FormValues, key: string, value: FieldValue): void {
    row[key] = value;
    if (
      row === this.values ||
      this.screen.id !== 'stock-entry' ||
      this.values['itemClass'] !== 'Consumables'
    ) {
      return;
    }
    if (key === 'cost') {
      row['amount'] = null;
    } else if (
      (key === 'amount' || key === 'qty') &&
      this.hasValue(row['amount']) &&
      Number(row['qty']) > 0
    ) {
      row['cost'] =
        Math.round((Number(row['amount']) / Number(row['qty'])) * 10000) /
        10000;
    }
  }

  /** BRD 3.2: medicine details from Item Master, shown under a Medicines line. */
  medicineDetails(line: FormValues): { label: string; value: string }[] {
    if (
      this.screen.id !== 'stock-entry' ||
      this.values['itemClass'] !== 'Medicines' ||
      !line['item']
    ) {
      return [];
    }
    const item = this.items.find(
      (candidate) => candidate.itemID === Number(line['item']),
    );
    return [
      { label: 'Composition', value: item?.composition ?? '' },
      { label: 'Route of Admin', value: item?.routeOfAdmin ?? '' },
      { label: 'Drug Type', value: item?.drugType ?? '' },
    ];
  }

  private hasValue(value: FieldValue | undefined): boolean {
    return value !== null && value !== undefined && value !== '';
  }

  get lineTotal(): number {
    return this.lines.reduce((total, line) => total + this.lineAmount(line), 0);
  }

  get hasCompleteItemAmounts(): boolean {
    return (
      this.lines.length > 0 &&
      this.lines.every(
        (line) =>
          !!line['item'] &&
          Number(line['qty']) > 0 &&
          line['cost'] !== null &&
          line['cost'] !== undefined &&
          line['cost'] !== '' &&
          Number(line['cost']) >= 0,
      )
    );
  }

  get invoiceCostDiffers(): boolean {
    const invoiceCost = this.values['invoiceCost'];
    return (
      this.screen.id === 'stock-entry' &&
      this.hasCompleteItemAmounts &&
      invoiceCost !== null &&
      invoiceCost !== undefined &&
      invoiceCost !== '' &&
      Math.round(this.lineTotal * 100) !== Math.round(Number(invoiceCost) * 100)
    );
  }

  private lineError(): string {
    if (
      this.lineFields.some((field) => field.type === 'search') &&
      this.lines.some((line) => !line['item'])
    ) {
      return 'Select each item from the list. Type at least 2 letters of the name or code to search.';
    }
    const indentError = this.indentLineError() || this.indentDestinationError();
    if (indentError) return indentError;
    for (const line of this.lines) {
      const matchingQuantity = this.lines
        .filter(
          (other) =>
            other['item'] === line['item'] && other['batch'] === line['batch'],
        )
        .reduce((total, other) => total + Number(other['qty'] ?? 0), 0);
      if (
        line['stock'] !== null &&
        line['stock'] !== undefined &&
        ['transfer', 'issue-to-camp'].includes(this.screen.id) &&
        matchingQuantity > Number(line['stock'])
      ) {
        return `Total quantity for batch ${line['batch']} exceeds available stock (${line['stock']}).`;
      }
      if (Number(line['returned'] ?? 0) > Number(line['qty'])) {
        return 'Returned quantity cannot exceed issued quantity.';
      }
      if (
        Number(line['actual'] ?? 0) + Number(line['damaged'] ?? 0) >
        Number(line['qty'])
      ) {
        return 'Actual and damaged quantities combined cannot exceed transferred quantity.';
      }
    }
    return '';
  }

  /** Against an indent: only its items, and not more than its pending quantity per item. */
  private indentLineError(): string {
    if (this.screen.id !== 'transfer' || !this.indentLines.length) return '';
    for (const line of this.lines) {
      const indentLine = this.indentLineForItem(Number(line['item']));
      if (!indentLine) {
        return 'Every item must be an open item of the selected indent.';
      }
      const total = this.lines
        .filter((other) => Number(other['item']) === indentLine.itemID)
        .reduce((sum, other) => sum + Number(other['qty'] ?? 0), 0);
      if (total > indentLine.pendingQty) {
        return `Transfer quantity for ${indentLine.itemName} is more than the indent's pending quantity (${indentLine.pendingQty}).`;
      }
    }
    return '';
  }

  printReceipt(): void {
    const receipt = window.document.querySelector('.stock-receipt');
    if (!printSection(receipt, 'Transfer Receipt')) {
      this.alertService.alert(
        'Allow pop-ups to print the transfer receipt.',
        'error',
      );
    }
  }

  // ---- Helpers ----

  /**
   * Subscribes to an API call. statusCode 200 runs onSuccess; any other
   * statusCode (5000 validation, 403 not allowed) shows errorMessage. HTTP
   * errors are already shown by the HTTP interceptor. Responses that arrive
   * after the user moved to another stock screen are ignored.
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
          this.alertService.alert(
            response?.errorMessage || DEFAULT_ERROR,
            'error',
          );
        }
      },
      () => {
        onDone?.();
        onFailure?.();
      },
    );
  }

  private toOptions(options: readonly string[]): SelectOption[] {
    return options.map((option) => ({ value: option, label: option }));
  }

  private toStockLevel(level: ApiLevel): StockLevel {
    return level === 'Block/TU' ? 'Block / TU' : level;
  }

  private text(value: FieldValue | undefined): string | null {
    const text = value === null || value === undefined ? '' : String(value);
    return text.trim() ? text.trim() : null;
  }

  private number(value: FieldValue | undefined): number | null {
    return value === null || value === undefined || value === ''
      ? null
      : Number(value);
  }

  private toApiDate(value: FieldValue | undefined): string | null {
    return value instanceof Date
      ? formatDate(value, 'yyyy-MM-dd', 'en-US')
      : null;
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
