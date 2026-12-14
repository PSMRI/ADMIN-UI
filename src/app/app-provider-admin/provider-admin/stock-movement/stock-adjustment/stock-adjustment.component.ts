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
  AdjustmentType,
  ItemBatch,
  ItemClass,
  StockAdjustment,
  StockItem,
} from 'src/app/core/services/inventory-services/stock-movement.model';
import { DEFAULT_ERROR, InventoryContextBase } from '../inventory-context-base';

/**
 * S9.4 (STOP-697): take damaged, expired or lost stock out of the user's store.
 * Each adjustment is a stock ledger entry; a mistake is corrected with a
 * reversal entry, never by editing or deleting.
 */
@Component({
  selector: 'app-stock-adjustment',
  templateUrl: './stock-adjustment.component.html',
  styleUrls: [
    '../stock-register/stock-register.component.css',
    '../inventory-reports/inventory-reports.component.css',
  ],
})
export class StockAdjustmentComponent extends InventoryContextBase implements OnInit {
  readonly itemClasses: ItemClass[] = ['Consumables', 'Medicines'];
  readonly types: AdjustmentType[] = ['Damage', 'Expiry', 'Loss'];

  itemClass: ItemClass = 'Medicines';
  items: StockItem[] = [];
  itemID: number | null = null;
  batches: ItemBatch[] = [];
  batchNo: string | null = null;
  adjustmentType: AdjustmentType = 'Damage';
  quantity: number | null = null;
  reason = '';
  saving = false;

  rows: StockAdjustment[] = [];
  listLoading = false;
  fromDate: string | null = null;
  toDate: string | null = null;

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
    const now = new Date();
    this.fromDate = this.day(new Date(now.getFullYear(), now.getMonth(), 1));
    this.toDate = this.day(now);
  }

  protected override allowNoStore(): boolean {
    return false;
  }

  protected onContextReady(): void {
    this.resetForm();
    this.loadItems();
    this.loadList();
  }

  get batch(): ItemBatch | undefined {
    return this.batches.find((b) => b.batchNo === this.batchNo);
  }

  loadItems(): void {
    this.items = [];
    this.itemID = null;
    this.batches = [];
    this.batchNo = null;
    this.stockService.getItemsByClass(this.itemClass, true).subscribe(
      (response) => {
        if (response?.statusCode === 200) {
          this.items = response.data ?? [];
        } else {
          this.fail(response);
        }
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
  }

  selectItem(itemID: number | null): void {
    this.itemID = itemID;
    this.batches = [];
    this.batchNo = null;
    if (!itemID) return;
    this.stockService.getItemBatches(itemID).subscribe(
      (response) => {
        if (response?.statusCode === 200) {
          this.batches = response.data ?? [];
          if (this.batches.length === 1) this.batchNo = this.batches[0].batchNo;
        } else {
          this.fail(response);
        }
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
  }

  resetForm(): void {
    this.itemID = null;
    this.batches = [];
    this.batchNo = null;
    this.adjustmentType = 'Damage';
    this.quantity = null;
    this.reason = '';
  }

  save(): void {
    const qty = Number(this.quantity);
    if (!this.itemID) {
      this.alertService.alert('Select the item.', 'error');
      return;
    }
    if (this.batches.length && !this.batchNo) {
      this.alertService.alert('Select the batch.', 'error');
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      this.alertService.alert('Quantity must be a whole number greater than zero.', 'error');
      return;
    }
    if (this.batch && qty > this.batch.availableQty) {
      this.alertService.alert('Quantity cannot be more than the batch stock (' + this.batch.availableQty + ').', 'error');
      return;
    }
    if (!this.reason.trim()) {
      this.alertService.alert('Enter the reason.', 'error');
      return;
    }
    const item = this.items.find((i) => i.itemID === this.itemID);
    this.alertService
      .confirm(
        'Confirm',
        'Take ' + qty + ' of ' + (item?.itemName ?? 'the item') + (this.batchNo ? ' (batch ' + this.batchNo + ')' : '') +
          ' out of the store as ' + this.adjustmentType + '?',
      )
      .subscribe((ok: boolean) => {
        if (!ok) return;
        this.saving = true;
        this.stockService
          .saveAdjustment({
            adjustmentType: this.adjustmentType,
            itemID: this.itemID as number,
            batchNo: this.batchNo,
            quantity: qty,
            reason: this.reason.trim(),
          })
          .subscribe(
            (response) => {
              this.saving = false;
              if (response?.statusCode === 200 && response.data) {
                this.alertService.alert('Saved: ' + response.data.adjustmentNo, 'success');
                this.resetForm();
                this.loadItems();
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
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.alertService.alert('From Date cannot be after To Date.', 'error');
      return;
    }
    this.listLoading = true;
    this.stockService
      .listAdjustments({ fromDate: this.fromDate ?? undefined, toDate: this.toDate ?? undefined })
      .subscribe(
        (response) => {
          this.listLoading = false;
          if (response?.statusCode === 200) {
            this.rows = response.data?.rows ?? [];
          } else {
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

  reverse(row: StockAdjustment): void {
    if (!row.ledgerID) return;
    this.alertService
      .confirm(
        'Reverse adjustment',
        'Reverse ' + row.adjustmentNo + '? ' + row.quantity + ' of ' + row.itemName +
          ' goes back into the store as a reversal entry.',
      )
      .subscribe((ok: boolean) => {
        if (!ok) return;
        this.stockService.reverseLedger(row.ledgerID as number, 'Reversal of ' + row.adjustmentNo).subscribe(
          (response) => {
            if (response?.statusCode === 200) {
              this.alertService.alert('Reversed', 'success');
              this.loadItems();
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
