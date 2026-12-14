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
import * as XLSX from 'xlsx';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import {
  AssetCategory,
  AssetEntry,
  AssetUnitRow,
  Manufacturer,
  Supplier,
} from 'src/app/core/services/inventory-services/stock-movement.model';
import { DEFAULT_ERROR, InventoryContextBase } from '../inventory-context-base';

/** Most unit rows one asset entry can hold (one Excel sheet). */
const MAX_UNITS = 1000;

/** Template columns, in order, for filling unit rows from Excel. */
const TEMPLATE_HEADERS = ['Serial Number*', 'Warranty Up To (yyyy-MM-dd)', 'Items Inside Box', 'Remarks'];

/**
 * S4.1 (STOP-678), BRD 2.2.O: record purchased assets. One header per invoice and
 * model, then one row per unit: a quantity of 10 opens 10 rows for serial number,
 * warranty, items inside the box and remarks. Save is allowed only when every row
 * has a serial number. Unit rows can be filled from an Excel sheet. The API lets
 * only the National Store Manager save; price shows only to National roles.
 */
@Component({
  selector: 'app-asset-entry',
  templateUrl: './asset-entry.component.html',
  styleUrls: [
    '../stock-register/stock-register.component.css',
    '../inventory-reports/inventory-reports.component.css',
    './asset-entry.component.css',
  ],
})
export class AssetEntryComponent extends InventoryContextBase implements OnInit {
  categories: AssetCategory[] = [];
  manufacturers: Manufacturer[] = [];
  suppliers: Supplier[] = [];

  assetCategoryId: number | null = null;
  manufacturerId: number | null = null;
  supplierId: number | null = null;
  invoiceNumber = '';
  invoiceDate: string | null = null;
  purchaseOrderNumber = '';
  model = '';
  quantity: number | null = null;
  totalPrice: number | null = null;
  remarks = '';
  units: AssetUnitRow[] = [];
  saving = false;
  readonly today = this.day(new Date()) as string;

  entries: AssetEntry[] = [];
  listLoading = false;
  viewing: AssetEntry | null = null;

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
    this.resetForm();
    this.loadMasters();
    this.loadList();
  }

  /** Per Item Rate = Total Price / Quantity (read-only). */
  get perItemRate(): number | null {
    const q = Number(this.quantity);
    const t = Number(this.totalPrice);
    if (!q || q < 1 || this.totalPrice === null || isNaN(t)) return null;
    return Math.round((t / q) * 100) / 100;
  }

  /** Price is shown only to National roles (BRD 2.2.O). */
  get showPrice(): boolean {
    return !!this.context?.canViewPrice;
  }

  categoryLabel(id: number | null | undefined): string {
    const c = this.categories.find((x) => x.assetCategoryId === id);
    return c ? c.assetType + ' >> ' + c.assetName : '';
  }

  manufacturerName(id: number | null | undefined): string {
    return this.manufacturers.find((m) => m.manufacturerID === id)?.manufacturerName ?? '';
  }

  supplierName(id: number | null | undefined): string {
    return this.suppliers.find((s) => s.supplierID === id)?.supplierName ?? '';
  }

  private loadMasters(): void {
    this.stockService.getAssetCategories().subscribe(
      (response) => {
        if (response?.statusCode === 200) {
          const rows = this.parse<AssetCategory[]>(response.data) ?? [];
          this.categories = rows
            .filter((c) => !c.deleted && (!c.status || c.status === 'Active'))
            .sort((a, b) => (a.assetType + a.assetName).localeCompare(b.assetType + b.assetName));
        } else {
          this.fail(response);
        }
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
    this.stockService.getManufacturers(this.providerServiceMapID).subscribe(
      (response) => {
        if (response?.statusCode === 200) this.manufacturers = response.data ?? [];
        else this.fail(response);
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
    this.stockService.getSuppliers(false, this.providerServiceMapID).subscribe(
      (response) => {
        if (response?.statusCode === 200) this.suppliers = response.data ?? [];
        else this.fail(response);
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
  }

  /** Quantity changed: keep the rows already typed, add or drop rows at the end. */
  setQuantity(value: number | null): void {
    this.quantity = value;
    const q = Number(value);
    if (!Number.isInteger(q) || q < 1) {
      this.units = [];
      return;
    }
    if (q > MAX_UNITS) {
      this.alertService.alert('One asset entry can have at most ' + MAX_UNITS + ' units.', 'error');
      return;
    }
    const rows = this.units.slice(0, q);
    while (rows.length < q) rows.push(this.emptyUnit());
    this.units = rows;
  }

  private emptyUnit(): AssetUnitRow {
    return { serialNumber: '', warrantyUpTo: null, itemsInsideBox: '', remarks: '' };
  }

  trackUnit(index: number): number {
    return index;
  }

  resetForm(): void {
    this.assetCategoryId = null;
    this.manufacturerId = null;
    this.supplierId = null;
    this.invoiceNumber = '';
    this.invoiceDate = this.today;
    this.purchaseOrderNumber = '';
    this.model = '';
    this.quantity = null;
    this.totalPrice = null;
    this.remarks = '';
    this.units = [];
  }

  /** Excel template with the unit columns, one row per unit of the current quantity. */
  downloadTemplate(): void {
    const q = Math.max(1, Number(this.quantity) || 1);
    const rows: (string | null)[][] = [TEMPLATE_HEADERS];
    for (let i = 0; i < q; i++) rows.push(['', '', '', '']);
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Units');
    XLSX.writeFile(book, 'asset-units-template.xlsx');
  }

  /** Fill unit rows from an Excel sheet (template columns); the quantity becomes the row count. */
  uploadUnits(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      this.alertService.alert('Upload the .xlsx template.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.alertService.alert('The file is larger than 10 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const book = XLSX.read(new Uint8Array(reader.result as ArrayBuffer), { type: 'array', cellDates: true });
        const sheet = book.Sheets[book.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, raw: true });
        const body = rows.slice(1).filter((r) => r && String(r[0] ?? '').trim() !== '');
        if (!body.length) {
          this.alertService.alert('No serial numbers found in the sheet.', 'error');
          return;
        }
        if (body.length > MAX_UNITS) {
          this.alertService.alert('The sheet has more than ' + MAX_UNITS + ' rows.', 'error');
          return;
        }
        const errors: string[] = [];
        this.units = body.map((r, i) => {
          const warranty = this.cellDate(r[1]);
          if (r[1] !== undefined && r[1] !== null && String(r[1]).trim() !== '' && !warranty) {
            errors.push('Row ' + (i + 2) + ': warranty date is not a date');
          }
          return {
            serialNumber: String(r[0]).trim(),
            warrantyUpTo: warranty,
            itemsInsideBox: r[2] == null ? '' : String(r[2]).trim(),
            remarks: r[3] == null ? '' : String(r[3]).trim(),
          };
        });
        this.quantity = this.units.length;
        if (errors.length) {
          this.alertService.alert(errors.slice(0, 5).join('\n'), 'error');
        } else {
          this.alertService.alert(this.units.length + ' unit rows filled from the sheet.', 'success');
        }
      } catch {
        this.alertService.alert('The file could not be read. Use the template.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  }

  private cellDate(v: unknown): string | null {
    if (v === undefined || v === null || String(v).trim() === '') return null;
    if (v instanceof Date && !isNaN(v.getTime())) return this.day(v);
    const s = String(v).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
  }

  /** First problem with the form, or null when it can be saved. */
  private validate(): string | null {
    if (!this.assetCategoryId) return 'Select the Type of Asset.';
    if (!this.manufacturerId) return 'Select the Manufacturer.';
    if (!this.supplierId) return 'Select the Distributor / Supplier.';
    if (!this.invoiceNumber.trim()) return 'Enter the Invoice Number.';
    if (!this.invoiceDate) return 'Enter the Invoice Date.';
    if (this.invoiceDate > this.today) return 'Invoice Date cannot be a future date.';
    if (!this.model.trim()) return 'Enter the Model.';
    const q = Number(this.quantity);
    if (!Number.isInteger(q) || q < 1) return 'Number of Items must be a whole number of 1 or more.';
    if (this.totalPrice === null || isNaN(Number(this.totalPrice)) || Number(this.totalPrice) < 0) {
      return 'Enter the Total Price incl. GST.';
    }
    if (this.units.length !== q) return 'There must be one unit row per item (' + q + ').';
    const seen = new Set<string>();
    for (let i = 0; i < this.units.length; i++) {
      const serial = (this.units[i].serialNumber || '').trim();
      if (!serial) return 'Enter the Serial Number of unit ' + (i + 1) + '.';
      const key = serial.toLowerCase();
      if (seen.has(key)) return 'Serial Number ' + serial + ' is entered twice.';
      seen.add(key);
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
        'Save ' + this.quantity + ' unit(s) of ' + this.categoryLabel(this.assetCategoryId) + ' (' + this.model.trim() + ')?',
      )
      .subscribe((ok: boolean) => {
        if (!ok) return;
        this.saving = true;
        this.stockService
          .saveAssetEntry({
            assetCategoryId: this.assetCategoryId as number,
            manufacturerId: this.manufacturerId as number,
            supplierId: this.supplierId as number,
            invoiceNumber: this.invoiceNumber.trim(),
            invoiceDate: this.invoiceDate as string,
            purchaseOrderNumber: this.purchaseOrderNumber.trim() || null,
            model: this.model.trim(),
            quantity: Number(this.quantity),
            totalPrice: Number(this.totalPrice),
            remarks: this.remarks.trim() || null,
            units: this.units.map((u) => ({
              serialNumber: u.serialNumber.trim(),
              warrantyUpTo: u.warrantyUpTo || null,
              itemsInsideBox: (u.itemsInsideBox || '').trim() || null,
              remarks: (u.remarks || '').trim() || null,
            })),
          })
          .subscribe(
            (response) => {
              this.saving = false;
              if (response?.statusCode === 200) {
                const saved = this.parse<AssetEntry>(response.data);
                this.alertService.alert(
                  'Saved' + (saved?.assetEntryId ? ': asset entry ' + saved.assetEntryId : '') + '.',
                  'success',
                );
                this.resetForm();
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
    this.stockService.listAssetEntries().subscribe(
      (response) => {
        this.listLoading = false;
        if (response?.statusCode === 200) {
          this.entries = this.parse<AssetEntry[]>(response.data) ?? [];
        } else {
          this.entries = [];
          this.fail(response);
        }
      },
      () => {
        this.listLoading = false;
        this.alertService.alert(DEFAULT_ERROR, 'error');
      },
    );
  }

  view(entry: AssetEntry): void {
    if (this.viewing?.assetEntryId === entry.assetEntryId) {
      this.viewing = null;
      return;
    }
    this.stockService.getAssetUnits(entry.assetEntryId).subscribe(
      (response) => {
        if (response?.statusCode === 200) {
          this.viewing = this.parse<AssetEntry>(response.data);
        } else {
          this.fail(response);
        }
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
  }

  /** Asset APIs send data as a JSON string or as an object. */
  private parse<T>(data: unknown): T | null {
    if (data === null || data === undefined) return null;
    if (typeof data === 'string') {
      try {
        return JSON.parse(data) as T;
      } catch {
        return null;
      }
    }
    return data as T;
  }

  dateText(value: unknown): string {
    if (!value) return '';
    if (typeof value === 'number') return this.day(new Date(value)) ?? '';
    const s = String(value);
    return s.length >= 10 ? s.substring(0, 10) : s;
  }
}
