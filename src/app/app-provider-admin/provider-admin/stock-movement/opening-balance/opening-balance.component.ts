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
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import {
  AssetCategory,
  ItemClass,
  Manufacturer,
  OpeningBalanceAssetRow,
  OpeningBalanceRow,
  StockItem,
  Supplier,
} from 'src/app/core/services/inventory-services/stock-movement.model';
import { DEFAULT_ERROR, InventoryContextBase } from '../inventory-context-base';

interface DraftLine {
  itemClass: ItemClass;
  itemID: number | null;
  batchNo: string;
  expiryDate: string | null;
  quantity: number | null;
  unitCost: number | null;
}

interface AssetDraft {
  assetCategoryID: number | null;
  model: string;
  manufacturerID: number | null;
  supplierID: number | null;
  quantity: number | null;
  unitCost: number | null;
  units: { serialNumber: string; warrantyUpTo: string | null }[];
}

const MAX_ASSET_UNITS = 200;

/**
 * S5.2 (STOP-681): opening balance of the user's store. Every store role enters the
 * stock already in the store; it goes into stock at once (no approval). A line can be
 * corrected later with a reason; the stock moves by the difference and the change is
 * kept in the audit log. Unit cost is entered and shown only for National roles.
 */
@Component({
  selector: 'app-opening-balance',
  templateUrl: './opening-balance.component.html',
  styleUrls: [
    '../stock-register/stock-register.component.css',
    '../inventory-reports/inventory-reports.component.css',
    '../asset-entry/asset-entry.component.css',
  ],
})
export class OpeningBalanceComponent extends InventoryContextBase implements OnInit {
  readonly itemClasses: ItemClass[] = ['Medicines', 'Consumables'];
  readonly today = this.day(new Date()) as string;

  itemsByClass: Record<string, StockItem[]> = { Medicines: [], Consumables: [] };
  lines: DraftLine[] = [];
  remarks = '';
  saving = false;

  rows: OpeningBalanceRow[] = [];
  listLoading = false;
  editing: OpeningBalanceRow | null = null;
  editQty: number | null = null;
  editExpiry: string | null = null;
  editCost: number | null = null;
  editReason = '';

  // assets (Jira: included in the opening balance)
  categories: AssetCategory[] = [];
  manufacturers: Manufacturer[] = [];
  suppliers: Supplier[] = [];
  assetLines: AssetDraft[] = [];
  assetRows: OpeningBalanceAssetRow[] = [];
  editingAsset: OpeningBalanceAssetRow | null = null;
  assetSerial = '';
  assetWarranty: string | null = null;
  assetReason = '';
  assetRemove = false;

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
    this.loadServiceLines();
  }

  protected override allowNoStore(): boolean {
    return false;
  }

  protected onContextReady(): void {
    this.lines = [this.emptyLine()];
    this.assetLines = [];
    this.remarks = '';
    this.editing = null;
    this.editingAsset = null;
    this.itemClasses.forEach((c) => this.loadItems(c));
    this.loadAssetMasters();
    this.loadList();
  }

  /** Unit cost is National-only (BRD 2.2.I). */
  get showCost(): boolean {
    return !!this.context?.canViewPrice;
  }

  private loadItems(itemClass: ItemClass): void {
    this.stockService.getItemsByClass(itemClass, false).subscribe(
      (response) => {
        if (response?.statusCode === 200) this.itemsByClass[itemClass] = response.data ?? [];
        else this.fail(response);
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
  }

  private emptyLine(): DraftLine {
    return { itemClass: 'Medicines', itemID: null, batchNo: '', expiryDate: null, quantity: null, unitCost: null };
  }

  itemsFor(line: DraftLine): StockItem[] {
    return this.itemsByClass[line.itemClass] ?? [];
  }

  addLine(): void {
    this.lines.push(this.emptyLine());
  }

  removeLine(index: number): void {
    this.lines.splice(index, 1);
    if (!this.lines.length) this.lines.push(this.emptyLine());
  }

  trackLine(index: number): number {
    return index;
  }

  /** Item lines with something entered (a fully blank line is ignored). */
  private get filledLines(): DraftLine[] {
    return this.lines.filter((l) => l.itemID || l.quantity || l.batchNo.trim());
  }

  private validate(): string | null {
    if (!this.filledLines.length && !this.assetLines.length) return 'Enter at least one item or asset line.';
    const assetProblem = this.validateAssets();
    if (assetProblem) return assetProblem;
    const keys = new Set<string>();
    const lines = this.filledLines;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const n = 'Line ' + (i + 1) + ': ';
      if (!l.itemID) return n + 'select the item.';
      const medicine = l.itemClass === 'Medicines';
      if (medicine && (!l.batchNo.trim() || !l.expiryDate)) return n + 'Batch No. and Expiry Date are mandatory for Medicines.';
      if (l.expiryDate && l.expiryDate < this.today) return n + 'expiry date has passed.';
      const q = Number(l.quantity);
      if (!Number.isInteger(q) || q <= 0) return n + 'quantity must be a whole number greater than zero.';
      if (l.unitCost !== null && l.unitCost !== undefined && Number(l.unitCost) < 0) return n + 'unit cost cannot be negative.';
      const key = l.itemID + '|' + l.batchNo.trim().toLowerCase();
      if (keys.has(key)) return n + 'the same item and batch is entered twice.';
      keys.add(key);
    }
    return null;
  }

  save(): void {
    const problem = this.validate();
    if (problem) {
      this.alertService.alert(problem, 'error');
      return;
    }
    this.alertService
      .confirm(
        'Confirm',
        'Add ' + this.filledLines.length + ' item line(s) and ' + this.assetUnitCount + ' asset unit(s) to ' +
          (this.context?.storeName ?? 'the store') + ' opening balance?',
      )
      .subscribe((ok: boolean) => {
        if (!ok) return;
        this.saving = true;
        this.stockService
          .saveOpeningBalance({
            remarks: this.remarks.trim() || null,
            assets: this.assetLines.map((a) => ({
              assetCategoryID: a.assetCategoryID as number,
              model: a.model.trim(),
              manufacturerID: a.manufacturerID as number,
              supplierID: a.supplierID,
              quantity: Number(a.quantity),
              unitCost: this.showCost && a.unitCost !== null ? Number(a.unitCost) : null,
              units: a.units.map((u) => ({ serialNumber: u.serialNumber.trim(), warrantyUpTo: u.warrantyUpTo || null })),
            })),
            items: this.filledLines.map((l) => ({
              itemID: l.itemID as number,
              batchNo: l.batchNo.trim() || null,
              expiryDate: l.expiryDate || null,
              quantity: Number(l.quantity),
              unitCost: this.showCost && l.unitCost !== null ? Number(l.unitCost) : null,
            })),
          })
          .subscribe(
            (response) => {
              this.saving = false;
              if (response?.statusCode === 200 && response.data) {
                this.alertService.alert('Saved: ' + response.data.openingNo, 'success');
                this.lines = [this.emptyLine()];
                this.assetLines = [];
                this.remarks = '';
                this.loadList();
              } else {
                this.fail(response);
              }
            },
            () => {
              this.saving = false;
              this.alertService.alert(DEFAULT_ERROR, 'error');
            },
          );
      });
  }

  loadList(): void {
    this.listLoading = true;
    this.stockService.listOpeningBalance().subscribe(
      (response) => {
        this.listLoading = false;
        if (response?.statusCode === 200) {
          this.rows = response.data?.rows ?? [];
          this.assetRows = response.data?.assets ?? [];
        } else {
          this.rows = [];
          this.assetRows = [];
          this.fail(response);
        }
      },
      () => {
        this.listLoading = false;
        this.alertService.alert(DEFAULT_ERROR, 'error');
      },
    );
  }

  startEdit(row: OpeningBalanceRow): void {
    this.editing = row;
    this.editQty = row.quantity;
    this.editExpiry = row.expiryDate;
    this.editCost = row.unitCost ?? null;
    this.editReason = '';
  }

  cancelEdit(): void {
    this.editing = null;
  }

  saveEdit(): void {
    const row = this.editing;
    if (!row) return;
    const q = Number(this.editQty);
    if (!Number.isInteger(q) || q < 0) {
      this.alertService.alert('Quantity must be a whole number, 0 or more.', 'error');
      return;
    }
    if (row.itemClass === 'Medicines' && !this.editExpiry) {
      this.alertService.alert('Expiry Date is mandatory for Medicines.', 'error');
      return;
    }
    if (!this.editReason.trim()) {
      this.alertService.alert('Enter the reason for the correction.', 'error');
      return;
    }
    const change = q - row.quantity;
    this.alertService
      .confirm(
        'Correct opening balance',
        row.itemName + (row.batchNo ? ' (batch ' + row.batchNo + ')' : '') + ': ' + row.quantity + ' → ' + q +
          (change ? '. Stock ' + (change > 0 ? 'increases' : 'decreases') + ' by ' + Math.abs(change) + '.' : '.'),
      )
      .subscribe((ok: boolean) => {
        if (!ok) return;
        this.stockService
          .updateOpeningBalance({
            openingBalanceID: row.openingBalanceID,
            quantity: q,
            expiryDate: this.editExpiry,
            ...(this.showCost ? { unitCost: this.editCost } : {}),
            reason: this.editReason.trim(),
          })
          .subscribe(
            (response) => {
              if (response?.statusCode === 200) {
                this.alertService.alert('Corrected', 'success');
                this.editing = null;
                this.loadList();
              } else {
                this.fail(response);
              }
            },
            () => this.alertService.alert(DEFAULT_ERROR, 'error'),
          );
      });
  }

  // ------------------------------ assets ------------------------------

  private loadAssetMasters(): void {
    this.stockService.getAssetCategories().subscribe(
      (response) => {
        if (response?.statusCode === 200) {
          const data = response.data;
          const rows: AssetCategory[] = typeof data === 'string' ? this.parseJson<AssetCategory[]>(data) ?? [] : data ?? [];
          this.categories = rows
            .filter((c) => !c.deleted && (!c.status || c.status === 'Active'))
            .sort((a, b) => (a.assetType + a.assetName).localeCompare(b.assetType + b.assetName));
        }
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
    this.stockService.getManufacturers(this.providerServiceMapID).subscribe(
      (response) => {
        if (response?.statusCode === 200) this.manufacturers = response.data ?? [];
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
    this.stockService.getSuppliers(false, this.providerServiceMapID).subscribe(
      (response) => {
        if (response?.statusCode === 200) this.suppliers = response.data ?? [];
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
  }

  private parseJson<T>(data: string): T | null {
    try {
      return JSON.parse(data) as T;
    } catch {
      return null;
    }
  }

  categoryLabel(id: number | null | undefined): string {
    const c = this.categories.find((x) => x.assetCategoryId === id);
    return c ? c.assetType + ' >> ' + c.assetName : '';
  }

  get assetUnitCount(): number {
    return this.assetLines.reduce((n, a) => n + a.units.length, 0);
  }

  addAssetLine(): void {
    this.assetLines.push({
      assetCategoryID: null,
      model: '',
      manufacturerID: null,
      supplierID: null,
      quantity: 1,
      unitCost: null,
      units: [{ serialNumber: '', warrantyUpTo: null }],
    });
  }

  removeAssetLine(index: number): void {
    this.assetLines.splice(index, 1);
  }

  /** Quantity changed: keep the serial numbers already typed, add or drop rows at the end. */
  setAssetQuantity(a: AssetDraft, value: number | null): void {
    a.quantity = value;
    const q = Number(value);
    if (!Number.isInteger(q) || q < 1) {
      a.units = [];
      return;
    }
    if (q > MAX_ASSET_UNITS) {
      this.alertService.alert('One asset line can have at most ' + MAX_ASSET_UNITS + ' units.', 'error');
      return;
    }
    while (a.units.length < q) a.units.push({ serialNumber: '', warrantyUpTo: null });
    a.units.length = q;
  }

  private validateAssets(): string | null {
    const serials = new Set<string>();
    for (let i = 0; i < this.assetLines.length; i++) {
      const a = this.assetLines[i];
      const n = 'Asset line ' + (i + 1) + ': ';
      if (!a.assetCategoryID) return n + 'select the Type of Asset.';
      if (!a.model.trim()) return n + 'enter the model.';
      if (!a.manufacturerID) return n + 'select the manufacturer.';
      const q = Number(a.quantity);
      if (!Number.isInteger(q) || q < 1 || a.units.length !== q) return n + 'quantity must be a whole number, 1 or more.';
      if (a.unitCost !== null && a.unitCost !== undefined && Number(a.unitCost) < 0) return n + 'unit cost cannot be negative.';
      for (const u of a.units) {
        const serial = u.serialNumber.trim();
        if (!serial) return n + 'enter a serial number for every unit.';
        const key = a.assetCategoryID + '|' + serial.toLowerCase();
        if (serials.has(key)) return n + 'serial number ' + serial + ' is entered twice.';
        serials.add(key);
      }
    }
    return null;
  }

  startAssetEdit(row: OpeningBalanceAssetRow, remove: boolean): void {
    this.editingAsset = row;
    this.assetRemove = remove;
    this.assetSerial = row.serialNumber;
    this.assetWarranty = row.warrantyUpTo;
    this.assetReason = '';
  }

  cancelAssetEdit(): void {
    this.editingAsset = null;
  }

  saveAssetEdit(): void {
    const row = this.editingAsset;
    if (!row) return;
    if (!this.assetRemove && !this.assetSerial.trim()) {
      this.alertService.alert('Serial number cannot be blank.', 'error');
      return;
    }
    if (!this.assetReason.trim()) {
      this.alertService.alert('Enter the reason.', 'error');
      return;
    }
    const what = this.assetRemove
      ? 'Remove ' + row.assetName + ' ' + row.serialNumber + ' from the opening balance?'
      : row.assetName + ': serial ' + row.serialNumber + ' → ' + this.assetSerial.trim() + '?';
    this.alertService.confirm(this.assetRemove ? 'Remove asset' : 'Correct asset', what).subscribe((ok: boolean) => {
      if (!ok) return;
      this.stockService
        .updateOpeningBalanceAsset({
          assetID: row.assetID,
          ...(this.assetRemove
            ? { remove: true }
            : { serialNumber: this.assetSerial.trim(), warrantyUpTo: this.assetWarranty || null }),
          reason: this.assetReason.trim(),
        })
        .subscribe(
          (response) => {
            if (response?.statusCode === 200) {
              this.alertService.alert(this.assetRemove ? 'Removed' : 'Corrected', 'success');
              this.editingAsset = null;
              this.loadList();
            } else {
              this.fail(response);
            }
          },
          () => this.alertService.alert(DEFAULT_ERROR, 'error'),
        );
    });
  }
}
