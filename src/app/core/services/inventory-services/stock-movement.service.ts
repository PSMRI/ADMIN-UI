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
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ConfigService } from '../config/config.service';
import {
  ApiResponse,
  Camp,
  CampIssueRequest,
  CampIssueSaved,
  CampIssueSummary,
  CampReturnSaved,
  ConsumptionFilter,
  ConsumptionReport,
  DestinationLevel,
  ItemBatch,
  ItemClass,
  LocalPurchaseDetail,
  LocalPurchaseRequest,
  LocalPurchaseSaved,
  LocalPurchaseSummary,
  LocalSupplierRequest,
  Manufacturer,
  NewTransferInfo,
  PagedList,
  PendingTransfer,
  ReceiptRequest,
  ReceiptSaved,
  ReceiptUpload,
  StockEntryRequest,
  StockEntrySaved,
  StockItem,
  StoreContext,
  StoreStockFilter,
  StoreStockPage,
  Supplier,
  TransferCancelled,
  TransferDestination,
  TransferLines,
  TransferReceipt,
  TransferReceipts,
  TransferRequest,
  TransferSaved,
  TransferSummary,
  UploadedDocument,
  InventoryReportPage,
  AuditLogPage,
  StockAdjustmentRequest,
  StockAdjustmentSaved,
  StockAdjustment,
  AssetCategory,
  AssetEntry,
  AssetEntryRequest,
  DiscrepancyRow,
  OpeningBalanceLine,
  OpeningBalanceRow,
  OpeningBalanceAssetLine,
  OpeningBalanceAssetRow,
  InventoryAlert,
  InactiveStatus,
  InactiveStock,
  StockInactiveResult,
} from './stock-movement.model';

export interface ListFilter {
  fromDate?: string;
  toDate?: string;
  status?: string;
  pageNo?: number;
  pageSize?: number;
}

/**
 * Stock Movement APIs (BRD section 3), served by Admin-API under /inventory/*.
 * The user's store comes from the token. When the user has a store mapping,
 * its usrMappingID is sent with every call so all calls use the same store.
 */
@Injectable()
export class StockMovementService {
  admin_Base_Url: any;
  common_Base_Url: any;
  report_Base_Url: any;
  indent_Base_Url: any;
  private usrMappingID: number | null = null;

  constructor(
    private http: HttpClient,
    public basepaths: ConfigService,
  ) {
    this.admin_Base_Url = this.basepaths.getAdminBaseUrl() + 'inventory/';
    this.common_Base_Url = this.basepaths.getCommonBaseURL();
    this.report_Base_Url =
      this.basepaths.getAdminBaseUrl() + 'inventoryReport/';
    this.indent_Base_Url = this.basepaths.getAdminBaseUrl() + 'indent/';
  }

  setUsrMappingID(usrMappingID: number | null) {
    this.usrMappingID = usrMappingID;
  }

  // Lookups (L1–L8)
  /**
   * L1. With a providerServiceMapID (the Serviceline + State chosen on the
   * screen), the API returns the user's store for that mapping. A user with
   * more than one store there gets 5000 and picks one: usrMappingID loads it.
   */
  getUserStoreContext(
    providerServiceMapID?: number | null,
    usrMappingID?: number | null,
  ): Observable<ApiResponse<StoreContext>> {
    const body: { providerServiceMapID?: number; usrMappingID?: number } = {};
    if (providerServiceMapID) body.providerServiceMapID = providerServiceMapID;
    if (usrMappingID) body.usrMappingID = usrMappingID;
    return this.post('getUserStoreContext', body, false);
  }

  getManufacturers(
    providerServiceMapID?: number | null,
  ): Observable<ApiResponse<Manufacturer[]>> {
    return this.post('getManufacturers', { providerServiceMapID });
  }

  getSuppliers(
    includeLocal: boolean,
    providerServiceMapID?: number | null,
  ): Observable<ApiResponse<Supplier[]>> {
    return this.post('getSuppliers', { providerServiceMapID, includeLocal });
  }

  saveLocalSupplier(
    supplier: LocalSupplierRequest,
  ): Observable<ApiResponse<Supplier>> {
    return this.post('saveLocalSupplier', supplier);
  }

  getItemsByClass(
    itemClass: ItemClass,
    onlyInStock: boolean,
    searchText?: string,
  ): Observable<ApiResponse<StockItem[]>> {
    return this.post('getItemsByClass', { itemClass, onlyInStock, searchText });
  }

  getItemBatches(itemID: number): Observable<ApiResponse<ItemBatch[]>> {
    return this.post('getItemBatches', { itemID });
  }

  /**
   * L7. Places at a level that have a store of the user's serviceline;
   * parentID is the stateID for District and the districtID for Block.
   */
  getTransferDestinations(
    level: DestinationLevel,
    parentID?: number | null,
  ): Observable<ApiResponse<TransferDestination[]>> {
    return this.post('getTransferDestinations', { level, parentID });
  }

  // Location master (Common-API), the same lists the Zone and Van Master screens use.
  getStatesByCountry(countryID: number): Observable<any> {
    return this.http.get(this.common_Base_Url + 'location/states/' + countryID);
  }

  getDistricts(stateID: number): Observable<any> {
    return this.http.get(
      this.common_Base_Url + 'location/districts/' + stateID,
    );
  }

  /** Blocks / TUs of a district (m_districtblock). */
  getBlocks(districtID: number): Observable<any> {
    return this.http.get(
      this.common_Base_Url + 'location/taluks/' + districtID,
    );
  }

  getCamps(): Observable<ApiResponse<Camp[]>> {
    return this.post('getCamps', {});
  }

  // Stock Entry against Invoice (SE1–SE3)
  saveStockEntry(
    stockEntry: StockEntryRequest,
  ): Observable<ApiResponse<StockEntrySaved>> {
    return this.post('stockEntry/save', stockEntry);
  }

  getStockEntryList(
    filter: ListFilter,
  ): Observable<ApiResponse<PagedList<any>>> {
    return this.post('stockEntry/list', filter);
  }

  getStockEntryByID(stockEntryID: number): Observable<ApiResponse<any>> {
    return this.post('stockEntry/getByID', { stockEntryID });
  }

  // Stock Transfer (TR1–TR5)
  getNewTransferInfo(): Observable<ApiResponse<NewTransferInfo>> {
    return this.post('transfer/getNewTransferInfo', {});
  }

  saveTransfer(
    transfer: TransferRequest,
  ): Observable<ApiResponse<TransferSaved>> {
    return this.post('transfer/save', transfer);
  }

  getTransferList(
    direction: 'Sent' | 'Incoming',
    filter: ListFilter,
  ): Observable<ApiResponse<PagedList<TransferSummary>>> {
    return this.post('transfer/list', { direction, ...filter });
  }

  getTransferReceipt(
    transferID: number,
  ): Observable<ApiResponse<TransferReceipt>> {
    return this.post('transfer/getReceipt', { transferID });
  }

  cancelTransfer(
    transferID: number,
    reason: string,
  ): Observable<ApiResponse<TransferCancelled>> {
    return this.post('transfer/cancel', { transferID, reason });
  }

  /** National Admin: make a batch that was never transferred inactive (taken out of usable stock). */
  inactivateStock(
    itemID: number,
    batchNo: string,
    reason: string,
  ): Observable<ApiResponse<StockInactiveResult>> {
    return this.post('stockInactive/inactivate', { itemID, batchNo, reason });
  }

  /** National Admin: put an inactive batch back into usable stock. */
  activateStock(
    inactiveID: number,
    reason?: string,
  ): Observable<ApiResponse<StockInactiveResult>> {
    return this.post('stockInactive/activate', { inactiveID, reason });
  }

  getInactiveStock(
    status: InactiveStatus,
  ): Observable<ApiResponse<InactiveStock[]>> {
    return this.post('stockInactive/list', { status });
  }

  /**
   * Indents raised to the user's store and approved by it, for Stock Transfer.
   * Indent API 13 (GET, query parameters); usrMappingId limits it to the
   * store of the chosen serviceline. Rows carry the requesting store's
   * fromStateID, fromDistrictID and fromBlockID.
   */
  getApprovedIndents(filter: {
    status: string;
    pageNo: number;
    pageSize: number;
  }): Observable<ApiResponse<any>> {
    let params = new HttpParams()
      .set('status', filter.status)
      .set('pageNo', String(filter.pageNo))
      .set('pageSize', String(filter.pageSize));
    if (this.usrMappingID !== null) {
      params = params.set('usrMappingId', String(this.usrMappingID));
    }
    return this.http.get<ApiResponse<any>>(
      this.indent_Base_Url + 'forApproval',
      { params },
    );
  }

  // Physical Stock Entry against Receipt (RC1–RC5)
  getPendingTransfers(): Observable<ApiResponse<PendingTransfer[]>> {
    return this.post('receipt/getPendingTransfers', {});
  }

  getTransferLines(transferID: number): Observable<ApiResponse<TransferLines>> {
    return this.post('receipt/getTransferLines', { transferID });
  }

  saveReceipt(receipt: ReceiptRequest): Observable<ApiResponse<ReceiptSaved>> {
    return this.post('receipt/save', receipt);
  }

  /** Returns the .xlsx file, or a JSON envelope (as a Blob) when there is an error. */
  downloadReceiptTemplate(transferID: number): Observable<Blob> {
    return this.http.post(
      this.admin_Base_Url + 'receipt/downloadTemplate',
      this.withMapping({ transferID }),
      { responseType: 'blob' },
    );
  }

  /** RC6: receipts saved against a transfer, for the sender and the receiver. */
  getReceiptsByTransfer(
    transferID: number,
  ): Observable<ApiResponse<TransferReceipts>> {
    return this.post('receipt/getByTransfer', { transferID });
  }

  uploadReceiptDocument(
    transferID: number,
    file: File,
  ): Observable<ApiResponse<ReceiptUpload>> {
    const formData = this.formData(file);
    formData.append('transferID', String(transferID));
    return this.http.post<ApiResponse<ReceiptUpload>>(
      this.admin_Base_Url + 'receipt/uploadDocument',
      formData,
    );
  }

  // Local Purchase (LP1–LP5)
  uploadLocalPurchaseInvoice(
    file: File,
  ): Observable<ApiResponse<UploadedDocument>> {
    return this.http.post<ApiResponse<UploadedDocument>>(
      this.admin_Base_Url + 'localPurchase/uploadInvoice',
      this.formData(file),
    );
  }

  saveLocalPurchase(
    purchase: LocalPurchaseRequest,
  ): Observable<ApiResponse<LocalPurchaseSaved>> {
    return this.post('localPurchase/save', purchase);
  }

  getLocalPurchaseList(
    direction: 'Mine' | 'ForApproval',
    filter: ListFilter,
  ): Observable<ApiResponse<PagedList<LocalPurchaseSummary>>> {
    return this.post('localPurchase/list', { direction, ...filter });
  }

  getLocalPurchaseByID(
    localPurchaseID: number,
  ): Observable<ApiResponse<LocalPurchaseDetail>> {
    return this.post('localPurchase/getByID', { localPurchaseID });
  }

  approveLocalPurchase(
    localPurchaseID: number,
    action: 'Approve' | 'Reject',
    reason: string | null,
  ): Observable<
    ApiResponse<{ localPurchaseID: number; approvalStatus: string }>
  > {
    return this.post('localPurchase/approve', {
      localPurchaseID,
      action,
      reason,
    });
  }

  /** Invoice copy or receipt upload. Errors come back as a JSON envelope Blob. */
  downloadDocument(documentID: number): Observable<Blob> {
    return this.http.post(
      this.admin_Base_Url + 'document/download',
      this.withMapping({ documentID }),
      { responseType: 'blob' },
    );
  }

  // Issue to Camp (IC1–IC3)
  saveCampIssue(
    campIssue: CampIssueRequest,
  ): Observable<ApiResponse<CampIssueSaved>> {
    return this.post('campIssue/save', campIssue);
  }

  updateCampIssueReturn(
    campIssueID: number,
    items: { campIssueItemID: number; returnedQty: number }[],
  ): Observable<ApiResponse<CampReturnSaved>> {
    return this.post('campIssue/updateReturn', { campIssueID, items });
  }

  getCampIssueList(
    filter: ListFilter & { campID?: number },
  ): Observable<ApiResponse<PagedList<CampIssueSummary>>> {
    return this.post('campIssue/list', filter);
  }

  // Stock of the stores below (ST1) and the Consumption Report
  getStoreStockSummary(
    filter: StoreStockFilter,
  ): Observable<ApiResponse<StoreStockPage>> {
    return this.post('stock/summary', filter);
  }

  /** Camp consumption (issued − returned); base path /inventoryReport. */
  getConsumptionReport(
    filter: ConsumptionFilter & { providerServiceMapID?: number | null },
  ): Observable<ApiResponse<ConsumptionReport>> {
    return this.http.post<ApiResponse<ConsumptionReport>>(
      this.report_Base_Url + 'consumption',
      this.withMapping(filter),
    );
  }

  // ---- E10 reports (/inventoryReports) and E9 audit log, adjustment, reversal ----

  /** One report: columns, filters and a page of rows. */
  getInventoryReport(
    report: string,
    filters: Record<string, unknown>,
  ): Observable<ApiResponse<InventoryReportPage>> {
    return this.http.get<ApiResponse<InventoryReportPage>>(
      this.basepaths.getAdminBaseUrl() + 'inventoryReports/' + report,
      { params: this.params(filters) },
    );
  }

  /** The whole report as Excel or PDF (a JSON envelope when it fails). */
  exportInventoryReport(
    report: string,
    filters: Record<string, unknown>,
    format: 'xlsx' | 'pdf',
  ): Observable<HttpResponse<Blob>> {
    return this.http.get(
      this.basepaths.getAdminBaseUrl() + 'inventoryReports/' + report + '/export',
      {
        params: this.params({ ...filters, format }),
        responseType: 'blob',
        observe: 'response',
      },
    );
  }

  /** S9.3 audit log (Super Admin, Inventory Super Admin, State Admin). */
  getAuditLog(
    filters: Record<string, unknown>,
  ): Observable<ApiResponse<AuditLogPage>> {
    return this.http.get<ApiResponse<AuditLogPage>>(
      this.basepaths.getAdminBaseUrl() + 'inventoryAudit/list',
      { params: this.params(filters) },
    );
  }

  /** File kept with a bulk upload audit entry. */
  downloadAuditFile(auditID: number): Observable<Blob> {
    return this.http.get(
      this.basepaths.getAdminBaseUrl() + 'inventoryAudit/file/' + auditID,
      { params: this.params({}), responseType: 'blob' },
    );
  }

  /** S9.4 damage / expiry / loss taken out of the store. */
  // STOP-681 Opening balance
  saveOpeningBalance(body: {
    items: OpeningBalanceLine[];
    assets?: OpeningBalanceAssetLine[];
    remarks?: string | null;
  }): Observable<ApiResponse<{ openingNo: string; lines: { openingBalanceID: number }[]; assets?: { assetEntryID: number }[] }>> {
    return this.post('openingBalance/save', body);
  }

  updateOpeningBalance(body: {
    openingBalanceID: number;
    quantity: number;
    expiryDate?: string | null;
    unitCost?: number | null;
    reason: string;
  }): Observable<ApiResponse<{ openingBalanceID: number; stockChange: number }>> {
    return this.post('openingBalance/update', body);
  }

  listOpeningBalance(): Observable<
    ApiResponse<{ rows: OpeningBalanceRow[]; assets?: OpeningBalanceAssetRow[]; canViewPrice: boolean }>
  > {
    return this.post('openingBalance/list', {});
  }

  updateOpeningBalanceAsset(body: {
    assetID: number;
    serialNumber?: string | null;
    warrantyUpTo?: string | null;
    remove?: boolean;
    reason: string;
  }): Observable<ApiResponse<{ assetID: number; removed: boolean }>> {
    return this.post('openingBalance/updateAsset', body);
  }

  saveAdjustment(
    body: StockAdjustmentRequest,
  ): Observable<ApiResponse<StockAdjustmentSaved>> {
    return this.post('adjustment/save', body);
  }

  listAdjustments(filter: {
    fromDate?: string;
    toDate?: string;
  }): Observable<ApiResponse<{ rows: StockAdjustment[] }>> {
    return this.post('adjustment/list', filter);
  }

  /** A correction is a reversal entry, never an edit. */
  reverseLedger(
    ledgerID: number,
    reason: string,
  ): Observable<ApiResponse<{ ledgerID: number; reversedLedgerID: number }>> {
    return this.post('ledger/reverse', { ledgerID, reason });
  }

  /** Query parameters without empty values, with the store mapping (usrMappingId). */
  private params(filters: Record<string, unknown>): HttpParams {
    let params = new HttpParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        params = params.set(key, String(value));
      }
    });
    if (this.usrMappingID !== null) {
      params = params.set('usrMappingId', String(this.usrMappingID));
    }
    return params;
  }

  // STOP-678 Asset Entry (assetManagement/*)
  private get assetBaseUrl(): string {
    return this.basepaths.getAdminBaseUrl() + 'assetManagement/';
  }

  getAssetCategories(): Observable<ApiResponse<AssetCategory[] | string>> {
    return this.http.get<ApiResponse<AssetCategory[] | string>>(this.assetBaseUrl + 'getAll');
  }

  saveAssetEntry(request: AssetEntryRequest): Observable<ApiResponse<AssetEntry | string>> {
    return this.http.post<ApiResponse<AssetEntry | string>>(this.assetBaseUrl + 'entry/save', {
      ...request,
      usrMappingId: this.usrMappingID,
    });
  }

  listAssetEntries(): Observable<ApiResponse<AssetEntry[] | string>> {
    let params = new HttpParams();
    if (this.usrMappingID !== null) {
      params = params.set('usrMappingId', String(this.usrMappingID));
    }
    return this.http.get<ApiResponse<AssetEntry[] | string>>(this.assetBaseUrl + 'entry/getAll', { params });
  }

  getAssetUnits(assetEntryId: number): Observable<ApiResponse<AssetEntry | string>> {
    let params = new HttpParams();
    if (this.usrMappingID !== null) {
      params = params.set('usrMappingId', String(this.usrMappingID));
    }
    return this.http.get<ApiResponse<AssetEntry | string>>(
      this.assetBaseUrl + 'entry/' + assetEntryId + '/units',
      { params },
    );
  }

  // STOP-689 Discrepancy closure
  listDiscrepancies(body: {
    direction?: 'Sent' | 'Incoming' | null;
    status?: string | null;
    transferID?: number | null;
  }): Observable<ApiResponse<{ storeID: number; rows: DiscrepancyRow[] }>> {
    return this.post('discrepancy/list', body);
  }

  closeDiscrepancy(body: {
    discrepancyID: number;
    closureType: 'WRITE_OFF' | 'REDISPATCH' | 'RETURN';
    quantity: number;
    reason: string;
    remarks?: string | null;
    closureDate: string;
  }): Observable<
    ApiResponse<{ discrepancyID: number; status: string; openQty: number; transferID: number | null; transferNo: string | null }>
  > {
    return this.post('discrepancy/close', body);
  }

  // STOP-690 Alerts
  listAlerts(unreadOnly = false): Observable<ApiResponse<{ storeID: number; unread: number; rows: InventoryAlert[] }>> {
    return this.post('alert/list', { unreadOnly });
  }

  countAlerts(): Observable<ApiResponse<{ unread: number }>> {
    return this.post('alert/count', {});
  }

  markAlertsRead(body: { alertIDs?: number[]; all?: boolean }): Observable<ApiResponse<{ marked: number; unread: number }>> {
    return this.post('alert/read', body);
  }

  private post<T>(
    path: string,
    body: object,
    sendMapping = true,
  ): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(
      this.admin_Base_Url + path,
      sendMapping ? this.withMapping(body) : body,
    );
  }

  private withMapping(body: object): object {
    return this.usrMappingID === null
      ? body
      : { ...body, usrMappingID: this.usrMappingID };
  }

  private formData(file: File): FormData {
    const formData = new FormData();
    formData.append('file', file, file.name);
    if (this.usrMappingID !== null) {
      formData.append('usrMappingID', String(this.usrMappingID));
    }
    return formData;
  }
}
