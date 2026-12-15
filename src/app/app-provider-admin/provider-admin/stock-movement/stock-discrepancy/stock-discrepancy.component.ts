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
import { DiscrepancyRow } from 'src/app/core/services/inventory-services/stock-movement.model';
import { DEFAULT_ERROR, InventoryContextBase } from '../inventory-context-base';

type ClosureType = 'WRITE_OFF' | 'REDISPATCH' | 'RETURN';

/**
 * S7.4 (STOP-689): short / damaged quantity recorded by the receiver at receipt.
 * "Raised against my transfers" are closed by this (sending) store: Write-off,
 * Re-dispatch (a new transfer goes out automatically) or Return (the damaged items
 * come back as a transfer the store receives), fully or in parts, with reason,
 * remarks and date. "Raised by my store" shows the receiver how each one was closed.
 */
@Component({
  selector: 'app-stock-discrepancy',
  templateUrl: './stock-discrepancy.component.html',
  styleUrls: [
    '../stock-register/stock-register.component.css',
    '../inventory-reports/inventory-reports.component.css',
    '../asset-entry/asset-entry.component.css',
  ],
})
export class StockDiscrepancyComponent extends InventoryContextBase implements OnInit {
  readonly today = this.day(new Date()) as string;
  readonly closureTypes: { value: ClosureType; label: string; hint: string }[] = [
    { value: 'WRITE_OFF', label: 'Write-off', hint: 'Accept the quantity as lost. No stock moves.' },
    { value: 'REDISPATCH', label: 'Re-dispatch', hint: 'A new transfer is created from your stock to the receiving store.' },
    { value: 'RETURN', label: 'Return', hint: 'The damaged items come back to your store as a transfer; receive it on Receipt.' },
  ];
  readonly statuses = ['Open', 'Partially Closed', 'Closed'];

  direction: 'Sent' | 'Incoming' = 'Sent';
  status: string | null = null;
  rows: DiscrepancyRow[] = [];
  loading = false;
  expanded: number | null = null;

  closing: DiscrepancyRow | null = null;
  closureType: ClosureType = 'WRITE_OFF';
  closeQty: number | null = null;
  closeReason = '';
  closeRemarks = '';
  closeDate: string = this.today;
  saving = false;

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
    this.closing = null;
    this.expanded = null;
    this.load();
  }

  setDirection(d: 'Sent' | 'Incoming'): void {
    this.direction = d;
    this.closing = null;
    this.load();
  }

  load(): void {
    this.loading = true;
    this.stockService.listDiscrepancies({ direction: this.direction, status: this.status }).subscribe(
      (response) => {
        this.loading = false;
        if (response?.statusCode === 200) this.rows = response.data?.rows ?? [];
        else {
          this.rows = [];
          this.fail(response);
        }
      },
      () => {
        this.loading = false;
        this.alertService.alert(DEFAULT_ERROR, 'error');
      },
    );
  }

  get overdueCount(): number {
    return this.rows.filter((r) => r.overdue).length;
  }

  toggle(row: DiscrepancyRow): void {
    this.expanded = this.expanded === row.discrepancyID ? null : row.discrepancyID;
  }

  /** Damaged quantity not yet returned: the most a Return can take. */
  returnable(row: DiscrepancyRow): number {
    const returned = row.closures.filter((c) => c.closureType === 'RETURN').reduce((s, c) => s + c.quantity, 0);
    return Math.max(0, row.damagedQty - returned);
  }

  maxQty(row: DiscrepancyRow): number {
    return this.closureType === 'RETURN' ? Math.min(row.openQty, this.returnable(row)) : row.openQty;
  }

  typeLabel(type: string): string {
    return this.closureTypes.find((t) => t.value === type)?.label ?? type;
  }

  get typeHint(): string {
    return this.closureTypes.find((t) => t.value === this.closureType)?.hint ?? '';
  }

  startClose(row: DiscrepancyRow): void {
    this.closing = row;
    this.closureType = 'WRITE_OFF';
    this.closeQty = row.openQty;
    this.closeReason = '';
    this.closeRemarks = '';
    this.closeDate = this.today;
  }

  cancelClose(): void {
    this.closing = null;
  }

  saveClose(): void {
    const row = this.closing;
    if (!row) return;
    const q = Number(this.closeQty);
    const max = this.maxQty(row);
    if (!Number.isInteger(q) || q <= 0 || q > max) {
      this.alertService.alert('Quantity must be a whole number from 1 to ' + max + '.', 'error');
      return;
    }
    if (!this.closeReason.trim()) {
      this.alertService.alert('Enter the reason.', 'error');
      return;
    }
    if (!this.closeDate || this.closeDate > this.today) {
      this.alertService.alert('Closure date cannot be in the future.', 'error');
      return;
    }
    const what =
      this.closureType === 'REDISPATCH'
        ? 'A new transfer of ' + q + ' will go from your stock to ' + row.receiverStoreName + '.'
        : this.closureType === 'RETURN'
          ? 'A return transfer of ' + q + ' will come from ' + row.receiverStoreName + ' to your store.'
          : q + ' will be written off. No stock moves.';
    this.alertService.confirm(this.typeLabel(this.closureType) + ' · ' + row.itemName, what).subscribe((ok: boolean) => {
      if (!ok) return;
      this.saving = true;
      this.stockService
        .closeDiscrepancy({
          discrepancyID: row.discrepancyID,
          closureType: this.closureType,
          quantity: q,
          reason: this.closeReason.trim(),
          remarks: this.closeRemarks.trim() || null,
          closureDate: this.closeDate,
        })
        .subscribe(
          (response) => {
            this.saving = false;
            if (response?.statusCode === 200 && response.data) {
              const d = response.data;
              this.alertService.alert(
                'Discrepancy ' + d.status.toLowerCase() + (d.transferNo ? '. Transfer ' + d.transferNo + ' created.' : '.'),
                'success',
              );
              this.closing = null;
              this.load();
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
}
