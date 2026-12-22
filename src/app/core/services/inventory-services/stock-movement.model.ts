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

/** Request and response shapes of the Admin-API /inventory/* Stock Movement endpoints. */

export interface ApiResponse<T> {
  data: T;
  statusCode: number;
  errorMessage: string;
  status: string;
}

export interface PagedList<T> {
  items: T[];
  totalCount: number;
}

export type ApiLevel = 'National' | 'State' | 'District' | 'Block/TU';
export type ItemClass = 'Consumables' | 'Medicines';

/** L1 */
export interface StoreContext {
  userID: number;
  userName: string;
  userFullName?: string;
  usrMappingID: number | null;
  roleName: string;
  level: ApiLevel;
  storeID: number | null;
  storeName: string | null;
  parentStoreID: number | null;
  parentStoreName: string | null;
  stateID: number | null;
  districtID: number | null;
  blockID: number | null;
  providerServiceMapID: number | null;
  canViewPrice: boolean;
}

/** L2 */
/** STOP-678: Asset Category Master row (assetManagement/getAll). */
export interface AssetCategory {
  assetCategoryId: number;
  assetType: string;
  assetCode: string;
  assetName: string;
  status?: string;
  deleted?: boolean;
}

/** STOP-678: one unit row of an asset entry. */
export interface AssetUnitRow {
  assetId?: number;
  serialNumber: string;
  warrantyUpTo?: string | null;
  itemsInsideBox?: string | null;
  remarks?: string | null;
  status?: string;
}

/** STOP-678: asset invoice header, as saved or listed (price only for National roles). */
export interface AssetEntry {
  assetEntryId: number;
  assetCategoryId: number;
  manufacturerId: number;
  supplierId: number;
  invoiceNumber: string;
  invoiceDate: string;
  purchaseOrderNumber?: string | null;
  model: string;
  quantity: number;
  totalPrice?: number;
  perItemRate?: number;
  facilityId: number;
  storeName?: string;
  remarks?: string | null;
  createdBy?: string;
  createdDate?: string;
  units?: AssetUnitRow[];
}

export interface AssetEntryRequest {
  usrMappingId?: number | null;
  assetCategoryId: number;
  manufacturerId: number;
  supplierId: number;
  invoiceNumber: string;
  invoiceDate: string;
  purchaseOrderNumber?: string | null;
  model: string;
  quantity: number;
  totalPrice: number;
  remarks?: string | null;
  units: AssetUnitRow[];
}

/** STOP-681: one opening balance line to save. */
export interface OpeningBalanceLine {
  itemID: number;
  batchNo?: string | null;
  expiryDate?: string | null;
  quantity: number;
  unitCost?: number | null;
}

/** STOP-681: saved opening balance line, as listed (unitCost only for National roles). */
export interface OpeningBalanceRow {
  openingBalanceID: number;
  openingNo: string;
  date: string;
  itemID: number;
  itemName: string;
  itemClass: string;
  batchNo: string | null;
  expiryDate: string | null;
  quantity: number;
  unitCost?: number | null;
  remarks?: string | null;
  createdBy: string;
  modifiedBy?: string | null;
  modifiedDate?: string | null;
}

export interface Manufacturer {
  manufacturerID: number;
  manufacturerCode: string;
  manufacturerName: string;
}

/** L3, L4 */
export interface Supplier {
  supplierID: number;
  supplierCode?: string;
  supplierName: string;
  gstin?: string | null;
  isLocal?: boolean;
}

export interface LocalSupplierRequest {
  supplierName: string;
  contactPerson?: string;
  phoneNo?: string;
  address?: string;
  gstin?: string;
}

/** L5 */
export interface StockItem {
  itemID: number;
  itemCode: string;
  itemName: string;
  itemClass: ItemClass;
  uomName: string;
  strength?: string | null;
  itemForm?: string | null;
  /** Medicines only (BRD 3.2): from Item Master and the Route of Admin master. */
  composition?: string | null;
  routeOfAdmin?: string | null;
  /** "Scheduled Drug" or "Non-Scheduled Drug"; null when not set. */
  drugType?: string | null;
}

/** L6 */
export interface ItemBatch {
  batchNo: string;
  expiryDate: string;
  availableQty: number;
  unitCost?: number;
  nearExpiry: boolean;
  /** National only: true when the batch was never sent on a transfer, so it can be made inactive. */
  canInactivate?: boolean;
}

export type InactiveStatus = 'Inactive' | 'Active' | 'All';

export interface InactiveStock {
  inactiveID: number;
  itemID: number;
  itemName: string;
  itemClass: string | null;
  batchNo: string | null;
  expiryDate: string | null;
  quantity: number;
  reason: string;
  status: 'Inactive' | 'Active';
  inactiveBy: string | null;
  inactiveDate: string | null;
  activatedBy: string | null;
  activatedDate: string | null;
  activateReason: string | null;
}

export interface StockInactiveResult {
  inactiveID: number;
  quantity: number;
}

/** L7 */
export type DestinationLevel = 'State' | 'District' | 'Block';

export interface TransferDestination {
  id: number;
  name: string;
  storeID: number;
  storeName: string;
}

/** L8 */
export interface Camp {
  campID: number;
  campName: string;
}

/** SE1 */
export interface StockEntryRequest {
  /** Serviceline + State chosen on the screen. */
  providerServiceMapID: number | null;
  itemClass: ItemClass;
  referenceNo: string;
  entryDate: string;
  manufacturerID: number;
  supplierID: number;
  invoiceNo: string;
  invoiceDate: string;
  invoiceCost: number;
  poNo: string | null;
  items: {
    itemID: number;
    quantity: number;
    unitCost: number;
    /** Total of the line as on the invoice; when sent, unit cost = lineAmount ÷ quantity. */
    lineAmount?: number;
    batchNo: string | null;
    expiryDate: string | null;
  }[];
}

export interface StockEntrySaved {
  stockEntryID: number;
  stockEntryNo: string;
  totalLineAmount?: number;
  invoiceCostMismatch?: boolean;
}

/** TR1 */
export interface NewTransferInfo {
  transferNo: string;
  transferDate: string;
  fromStoreID: number;
  fromStoreName: string;
}

/** TR2 */
export interface TransferRequest {
  /** Serviceline + State chosen on the screen, checked against usrMappingID. */
  providerServiceMapID: number | null;
  referenceNo: string;
  itemClass: ItemClass;
  toStateID: number | null;
  toDistrictID: number | null;
  toBlockID: number | null;
  challanNo: string | null;
  indentID: number | null;
  remarks: string | null;
  items: {
    itemID: number;
    batchNo: string;
    quantity: number;
    indentItemID: number | null;
    remarks: string | null;
  }[];
}

export interface TransferSaved {
  transferID: number;
  transferNo: string;
  transferDate: string;
  toStoreID: number;
  toStoreName: string;
  status: string;
  indentID?: number;
  indentStatus?: string;
}

/** TR3 */
export type TransferStatus =
  | 'Draft'
  | 'In Transit'
  | 'Partially Received'
  | 'Received'
  | 'Cancelled';

export interface TransferSummary {
  transferID: number;
  transferNo: string;
  transferDate: string;
  referenceNo: string;
  fromStoreID: number;
  fromStoreName: string;
  toStoreID: number;
  toStoreName: string;
  status: TransferStatus;
  indentID: number | null;
  challanNo?: string | null;
  itemClass: ItemClass;
  itemCount: number;
  totalQuantity: number;
  /** Only while In Transit or Partially Received. */
  ageingDays?: number | null;
}

/** TR5 */
export interface TransferCancelled {
  transferID: number;
  status: 'Cancelled';
  indentStatus?: string | null;
}

/** TR4 */
export interface ReceiptStore {
  storeID: number;
  storeName: string;
  stateName?: string | null;
  districtName?: string | null;
  blockName?: string | null;
}

export interface TransferReceipt {
  transferNo: string;
  transferDate: string;
  referenceNo: string;
  status: string;
  challanNo?: string | null;
  itemClass: ItemClass;
  remarks?: string | null;
  fromStore: ReceiptStore;
  toStore: ReceiptStore;
  items: {
    transferItemID: number;
    itemID: number;
    itemName: string;
    batchNo: string;
    expiryDate: string;
    quantity: number;
    unitPrice?: number;
  }[];
}

/** RC1 */
export interface PendingTransfer {
  transferID: number;
  transferNo: string;
  transferDate: string;
  fromStoreID: number;
  fromStoreName: string;
  status: string;
}

/** RC2 */
export interface TransferLine {
  transferItemID: number;
  itemID: number;
  itemName: string;
  batchNo: string;
  expiryDate: string;
  transferredQty: number;
  pendingQty: number;
  unitPrice?: number;
}

export interface TransferLines {
  transferID: number;
  transferNo: string;
  transferDate: string;
  receivingStoreName: string;
  receivedBy: string;
  items: TransferLine[];
}

/** RC3 */
export type DiscrepancyReason =
  | 'Short received'
  | 'Damaged in transit'
  | 'Expired'
  | 'Wrong item'
  | 'Other';

export interface ReceiptLineRequest {
  transferItemID: number;
  actualQty: number;
  damagedQty: number;
  reason: DiscrepancyReason | null;
  damageRemarks: string | null;
}

export interface ReceiptRequest {
  transferID: number;
  receiptDate: string;
  entryMethod: 'Manual' | 'Upload';
  documentID: number | null;
  items: ReceiptLineRequest[];
}

export interface ReceiptSaved {
  receiptID: number;
  receiptNo: string;
  transferStatus: string;
  discrepancyIDs: number[];
}

/** RC5 */
export interface ReceiptUpload {
  documentID: number;
  lines?: Partial<ReceiptLineRequest>[];
  errors?: { rowNo: number; message: string }[];
}

/** LP1 */
export interface UploadedDocument {
  documentID: number;
}

/** LP2 */
export interface LocalPurchaseRequest {
  itemClass: ItemClass;
  manufacturerID: number;
  supplierID: number;
  invoiceNo: string;
  invoiceDate: string;
  invoiceCost: number;
  invoiceDocumentID: number;
  items: {
    itemID: number;
    quantity: number;
    /** On every line or on none; per item cost = lineAmount ÷ quantity. */
    lineAmount?: number;
    batchNo: string | null;
    expiryDate: string | null;
  }[];
}

export interface LocalPurchaseSaved {
  localPurchaseID: number;
  localPurchaseNo: string;
  approvalStatus: string;
  perItemCost: number;
  /** Only when line amounts were sent. */
  totalLineAmount?: number;
  invoiceCostMismatch?: boolean;
}

/** LP3 */
export interface LocalPurchaseSummary {
  localPurchaseID: number;
  localPurchaseNo: string;
  purchasingStoreID: number;
  purchasingStoreName: string;
  approverStoreID: number;
  itemClass: ItemClass;
  manufacturerName: string;
  supplierName: string;
  invoiceNo: string;
  invoiceDate: string;
  invoiceDocumentID: number;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  invoiceCost?: number;
  perItemCost?: number;
  reason?: string | null;
  createdBy: string;
  createdDate: string;
  lineCount: number;
  totalQuantity: number;
}

/** LP4 */
export interface LocalPurchaseDetail extends LocalPurchaseSummary {
  items: {
    localPurchaseLineID: number;
    itemID: number;
    itemCode: string;
    itemName: string;
    quantity: number;
    batchNo: string | null;
    expiryDate: string | null;
    perItemCost?: number;
  }[];
  invoiceFile?: { documentID: number; fileName: string; downloadUrl?: string };
  approvalHistory?: {
    action: string;
    fromStatus: string;
    toStatus: string;
    by: string;
    date: string;
  }[];
}

/** IC1 */
export interface CampIssueRequest {
  campID: number;
  issueDate: string;
  personsScreened: number | null;
  testsDone: number | null;
  remarks: string | null;
  items: {
    itemID: number;
    batchNo: string;
    quantityIssued: number;
    returnedQty: number;
  }[];
}

export interface CampIssueSaved {
  campIssueID: number;
  campIssueNo: string;
  items: { itemID: number; batchNo: string; consumedQty: number }[];
}

/** IC3 */
export interface CampIssueLine {
  campIssueItemID: number;
  itemID: number;
  itemName: string;
  batchNo: string;
  quantityIssued: number;
  returnedQty: number;
  consumedQty: number;
}

export interface CampIssueSummary {
  campIssueID: number;
  campIssueNo: string;
  campID: number;
  campName: string;
  issueDate: string;
  personsScreened: number | null;
  testsDone: number | null;
  remarks: string | null;
  issuedQty: number;
  returnedQty: number;
  consumedQty: number;
  items: CampIssueLine[];
}

/** IC2 */
export interface CampReturnSaved {
  campIssueID: number;
  items: {
    campIssueItemID: number;
    quantityIssued: number;
    returnedQty: number;
    consumedQty: number;
  }[];
}

/** RC6: one receipt saved against a transfer. */
export interface ReceiptDetailLine {
  transferItemID: number;
  itemName: string;
  batchNo: string;
  transferredQty: number;
  actualQty: number;
  damagedQty: number;
  /** transferred − actual − damaged, never below 0. */
  shortQty: number;
  reason: string | null;
  damageRemarks: string | null;
}

export interface ReceiptDetail {
  receiptID: number;
  receiptNo: string;
  receiptDate: string;
  receivedBy: string;
  entryMethod: string;
  documentID: number | null;
  items: ReceiptDetailLine[];
}

/** RC6: receipts oldest first; empty while the transfer is In Transit. */
export interface TransferReceipts {
  transferID: number;
  receipts: ReceiptDetail[];
}

/** ST1 */
export type StoreStockStatus =
  | 'OutOfStock'
  | 'BelowThreshold'
  | 'OK'
  | 'NearExpiry';

export interface StoreStockFilter {
  level?: 'State' | 'District' | 'Block/TU';
  stateID?: number;
  districtID?: number;
  blockID?: number;
  itemClass?: ItemClass;
  itemID?: number;
  status?: StoreStockStatus;
  pageNo?: number;
  pageSize?: number;
}

/** ST1: stock of one item at one store below the user's store. */
export interface StoreStock {
  storeID: number;
  storeName: string;
  level: string;
  itemID: number;
  itemName: string;
  itemClass: ItemClass;
  availableQty: number;
  inTransitQty: number;
  nearExpiryQty: number;
  thresholdQty: number | null;
  status: Exclude<StoreStockStatus, 'NearExpiry'>;
}

export interface StoreStockPage {
  pageNo: number;
  pageSize: number;
  totalRecords: number;
  rows: StoreStock[];
}

/** Consumption Report (/inventoryReport/consumption) */
export interface ConsumptionFilter {
  stateID?: number;
  districtID?: number;
  blockID?: number;
  campID?: number;
  itemID?: number;
  itemClass?: ItemClass;
  fromDate?: string;
  toDate?: string;
}

export interface ConsumptionRow {
  stateName: string | null;
  districtName: string | null;
  blockName: string | null;
  storeID: number;
  storeName: string;
  campID: number;
  campName: string;
  itemID: number;
  itemName: string;
  /** yyyy-MM of the camp issue date. */
  month: string;
  issuedQty: number;
  returnedQty: number;
  consumedQty: number;
}

export interface ConsumptionReport {
  rows: ConsumptionRow[];
  totalIssuedQty: number;
  totalReturnedQty: number;
  totalConsumedQty: number;
}

// ---- E10 reports and E9 audit log / stock adjustment ----

export interface ReportColumn {
  key: string;
  label: string;
}

/** GET /inventoryReports/{report} */
export interface InventoryReportPage {
  report: string;
  title: string;
  filters: Record<string, unknown>;
  columns: ReportColumn[];
  summary?: Record<string, unknown>;
  pageNo: number;
  pageSize: number;
  totalRecords: number;
  rows: Record<string, unknown>[];
}

export interface AuditLogEntry {
  auditID: number;
  entityType: string;
  entityID: number | null;
  action: string;
  oldValue: string | null;
  newValue: string | null;
  createdBy: string;
  createdDate: string;
  userID?: number | null;
  stateID?: number | null;
  districtID?: number | null;
  facilityID?: number | null;
  source?: string | null;
  fileName?: string | null;
  hasFile?: boolean;
}

/** GET /inventoryAudit/list */
export interface AuditLogPage {
  pageNo: number;
  pageSize: number;
  totalRecords: number;
  rows: AuditLogEntry[];
}

export type AdjustmentType = 'Damage' | 'Expiry' | 'Loss';

export interface StockAdjustmentRequest {
  adjustmentType: AdjustmentType;
  itemID: number;
  batchNo: string | null;
  quantity: number;
  reason: string;
}

export interface StockAdjustmentSaved {
  adjustmentID: number;
  adjustmentNo: string;
  ledgerID: number;
  adjustmentType: string;
  quantity: number;
}

export interface StockAdjustment {
  adjustmentID: number;
  adjustmentNo: string;
  date: string;
  itemID: number;
  itemName: string;
  batchNo: string | null;
  expiryDate: string | null;
  adjustmentType: string;
  quantity: number;
  reason: string;
  createdBy: string;
  ledgerID: number | null;
  reversed: boolean;
}

/** STOP-689: one closure of a discrepancy. */
export interface DiscrepancyClosure {
  closureType: 'WRITE_OFF' | 'REDISPATCH' | 'RETURN';
  quantity: number;
  reason: string;
  remarks?: string | null;
  closureDate: string;
  transferID?: number | null;
  transferNo?: string | null;
  transferStatus?: string | null;
  closedBy: string;
}

/** STOP-689: short / damaged quantity of a received transfer line. */
export interface DiscrepancyRow {
  discrepancyID: number;
  transferID: number;
  transferNo: string;
  transferDate: string;
  receiptID: number;
  receiptNo: string;
  senderStoreID: number;
  senderStoreName: string;
  receiverStoreID: number;
  receiverStoreName: string;
  itemID: number;
  itemName: string;
  batchNo: string | null;
  shortQty: number;
  damagedQty: number;
  closedQty: number;
  openQty: number;
  reason: string | null;
  remarks: string | null;
  status: 'Open' | 'Partially Closed' | 'Closed' | string;
  raisedBy: string;
  raisedDate: string;
  ageDays: number;
  overdue: boolean;
  canClose: boolean;
  closures: DiscrepancyClosure[];
}

/** STOP-690: in-app alert of the user's store. */
export interface InventoryAlert {
  alertID: number;
  alertType: 'TRANSFER_NOT_RECEIVED' | 'DISCREPANCY_OPEN' | string;
  referenceID: number;
  referenceNo: string | null;
  message: string;
  dueSince: string | null;
  createdDate: string;
  read: boolean;
  currentStatus: string | null;
  resolved: boolean;
}

/** STOP-681: asset line of an opening balance (one serial number per unit). */
export interface OpeningBalanceAssetLine {
  assetCategoryID: number;
  model: string;
  manufacturerID: number;
  supplierID?: number | null;
  quantity: number;
  unitCost?: number | null;
  units: { serialNumber: string; warrantyUpTo?: string | null }[];
}

/** STOP-681: asset unit entered as opening balance (unitCost only for National roles). */
export interface OpeningBalanceAssetRow {
  assetID: number;
  openingNo: string;
  date: string;
  assetType: string;
  assetName: string;
  model: string;
  serialNumber: string;
  warrantyUpTo: string | null;
  status: string;
  unitCost?: number | null;
  createdBy: string;
  assetCategoryID: number;
}
