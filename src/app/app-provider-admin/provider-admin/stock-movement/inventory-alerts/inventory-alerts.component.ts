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
import { InventoryAlert } from 'src/app/core/services/inventory-services/stock-movement.model';
import { DEFAULT_ERROR, InventoryContextBase } from '../inventory-context-base';

/**
 * S7.5 (STOP-690): in-app alerts of the user's store. A transfer not fully received
 * within 7 days alerts the sending store, the receiving store and the receiving
 * store's parent, once; an open discrepancy older than 7 days alerts the sending
 * store. Pending transfers are in Reports > Pending Receipts.
 */
@Component({
  selector: 'app-inventory-alerts',
  templateUrl: './inventory-alerts.component.html',
  styleUrls: ['../stock-register/stock-register.component.css', '../inventory-reports/inventory-reports.component.css'],
})
export class InventoryAlertsComponent extends InventoryContextBase implements OnInit {
  rows: InventoryAlert[] = [];
  unread = 0;
  unreadOnly = false;
  loading = false;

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
    this.load();
  }

  load(): void {
    this.loading = true;
    this.stockService.listAlerts(this.unreadOnly).subscribe(
      (response) => {
        this.loading = false;
        if (response?.statusCode === 200) {
          this.rows = response.data?.rows ?? [];
          this.unread = response.data?.unread ?? 0;
        } else {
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

  typeLabel(type: string): string {
    return type === 'TRANSFER_NOT_RECEIVED' ? 'Transfer not received' : type === 'DISCREPANCY_OPEN' ? 'Discrepancy not closed' : type;
  }

  markRead(row: InventoryAlert): void {
    this.mark({ alertIDs: [row.alertID] });
  }

  markAll(): void {
    this.mark({ all: true });
  }

  private mark(body: { alertIDs?: number[]; all?: boolean }): void {
    this.stockService.markAlertsRead(body).subscribe(
      (response) => {
        if (response?.statusCode === 200) this.load();
        else this.fail(response);
      },
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
  }
}
