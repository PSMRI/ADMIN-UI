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
  ItemClass,
  OpeningBalanceRow,
  StockItem,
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
    this.remarks = '';
    this.editing = null;
    this.itemClasses.forEach((c) => this.loadItems(c));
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

  private validate(): string | null {
    const keys = new Set<string>();
    for (let i = 0; i < this.lines.length; i++) {
      const l = this.lines[i];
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
      .confirm('Confirm', 'Add ' + this.lines.length + ' opening balance line(s) to ' + (this.context?.storeName ?? 'the store') + ' stock?')
      .subscribe((ok: boolean) => {
        if (!ok) return;
        this.saving = true;
        this.stockService
          .saveOpeningBalance({
            remarks: this.remarks.trim() || null,
            items: this.lines.map((l) => ({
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
        if (response?.statusCode === 200) this.rows = response.data?.rows ?? [];
        else {
          this.rows = [];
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
}
