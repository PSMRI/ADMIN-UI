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
import { PageEvent } from '@angular/material/paginator';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import { AuditLogEntry } from 'src/app/core/services/inventory-services/stock-movement.model';
import { DEFAULT_ERROR, InventoryContextBase } from '../inventory-context-base';

/**
 * S9.3 (STOP-696): read-only audit log of inventory actions and master changes.
 * Super Admin sees everything; Inventory Super Admin and State Admin their
 * location and below (the API decides and answers 403 to other roles).
 */
@Component({
  selector: 'app-inventory-audit-log',
  templateUrl: './inventory-audit-log.component.html',
  styleUrls: [
    '../stock-register/stock-register.component.css',
    '../inventory-reports/inventory-reports.component.css',
  ],
})
export class InventoryAuditLogComponent extends InventoryContextBase implements OnInit {
  readonly entityTypes = [
    'STOCK_ENTRY',
    'INVENTORY_MOVEMENT',
    'LOCAL_PURCHASE',
    'CAMP_ISSUE',
    'STOCK_ADJUSTMENT',
    'STOCK_LEDGER',
    'STOCK_DOCUMENT',
    'LOCAL_SUPPLIER',
    'USER_ROLE_MAPPING',
    'PROVIDER_ADMIN_MAPPING',
    'STORE',
    'STORE_MAPPING',
    'ITEM_STORE_MAPPING',
    'ITEM_MASTER',
    'USER_BULK_UPLOAD',
  ];
  readonly pageSizes = [25, 50, 100];

  entityType: string | null = null;
  action = '';
  userName = '';
  fromDate: string | null = null;
  toDate: string | null = null;

  rows: AuditLogEntry[] = [];
  total = 0;
  pageNo = 1;
  pageSize = 25;
  loading = false;
  loaded = false;
  expanded: number | null = null;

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

  protected onContextReady(): void {
    this.search();
  }

  label(type: string): string {
    return type
      .toLowerCase()
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  search(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.alertService.alert('From Date cannot be after To Date.', 'error');
      return;
    }
    this.pageNo = 1;
    this.load();
  }

  clear(): void {
    this.entityType = null;
    this.action = '';
    this.userName = '';
    this.fromDate = null;
    this.toDate = null;
    this.search();
  }

  load(): void {
    if (!this.ready) return;
    const version = this.loadVersion;
    this.loading = true;
    this.stockService
      .getAuditLog({
        entityType: this.entityType,
        action: this.action.trim(),
        userName: this.userName.trim(),
        fromDate: this.fromDate,
        toDate: this.toDate,
        pageNo: this.pageNo,
        pageSize: this.pageSize,
      })
      .subscribe(
        (response) => {
          if (version !== this.loadVersion) return;
          this.loading = false;
          this.loaded = true;
          if (response?.statusCode === 200 && response.data) {
            this.rows = response.data.rows ?? [];
            this.total = response.data.totalRecords ?? 0;
          } else {
            this.rows = [];
            this.total = 0;
            this.fail(response);
          }
        },
        () => {
          this.loading = false;
          this.alertService.alert(DEFAULT_ERROR, 'error');
        },
      );
  }

  onPage(event: PageEvent): void {
    this.pageNo = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.load();
  }

  toggle(row: AuditLogEntry): void {
    this.expanded = this.expanded === row.auditID ? null : row.auditID;
  }

  /** Old / new value as readable JSON when it is JSON. */
  pretty(value: string | null | undefined): string {
    if (!value) return '—';
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }

  downloadFile(row: AuditLogEntry): void {
    this.stockService.downloadAuditFile(row.auditID).subscribe(
      (blob) => this.saveBlob(blob, row.fileName || 'audit-' + row.auditID + '.json'),
      () => this.alertService.alert(DEFAULT_ERROR, 'error'),
    );
  }
}
