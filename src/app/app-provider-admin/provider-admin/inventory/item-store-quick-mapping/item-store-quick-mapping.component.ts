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
import { dataService } from 'src/app/core/services/dataService/data.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { ItemFacilityMappingService } from 'src/app/core/services/inventory-services/item-facility-mapping.service';

interface MapRow {
  itemID: number;
  itemCode: string;
  itemName: string;
  itemCategoryID: number;
  itemCategoryName: string;
  itemClass: string;
  wasMapped: boolean;
  oldThreshold: number | null;
  mapped: boolean;
  thresholdLevel: number | null;
}

/**
 * Item to Store mapping on one screen: choose service line, state and store, tick the
 * medicines / consumables the store keeps, set the threshold, save once.
 */
@Component({
  selector: 'app-item-store-quick-mapping',
  templateUrl: './item-store-quick-mapping.component.html',
  styleUrls: ['./item-store-quick-mapping.component.css'],
})
export class ItemStoreQuickMappingComponent implements OnInit {
  userID: any;
  services: any[] = [];
  states: any[] = [];
  stores: any[] = [];
  service: any;
  state: any;
  store: any;
  providerServiceMapID: any;

  itemClass = 'Medicines';
  categoryID: any = null;
  categories: { id: number; name: string }[] = [];
  search = '';
  show = 'all'; // all | mapped | notMapped | changed
  bulkThreshold: number | null = null;

  rows: MapRow[] = [];
  filtered: MapRow[] = [];
  pageIndex = 0;
  pageSize = 25;
  loading = false;
  saving = false;

  constructor(
    public commonDataService: dataService,
    public commonServices: CommonServices,
    public mappingService: ItemFacilityMappingService,
    public dialogService: ConfirmationDialogsService,
  ) {}

  ngOnInit() {
    this.userID = this.commonDataService.uid;
    this.commonServices.getServiceLines(this.userID).subscribe(
      (res: any) => (this.services = (res && res.data) || []),
      () => this.dialogService.alert('Could not load service lines', 'error'),
    );
  }

  onServiceChange() {
    this.states = [];
    this.state = null;
    this.resetStore();
    if (!this.service) {
      return;
    }
    this.commonServices
      .getStatesOnServices(this.userID, this.service.serviceID, false)
      .subscribe(
        (res: any) => (this.states = (res && res.data) || []),
        () => this.dialogService.alert('Could not load states', 'error'),
      );
  }

  onStateChange() {
    this.resetStore();
    if (!this.state) {
      return;
    }
    this.providerServiceMapID = this.state.providerServiceMapID;
    this.mappingService.getQuickMappingStores(this.providerServiceMapID).subscribe(
      (res: any) => {
        if (res && res.statusCode === 200) {
          this.stores = res.data || [];
        } else {
          this.dialogService.alert((res && res.errorMessage) || 'Could not load stores', 'error');
        }
      },
      () => this.dialogService.alert('Could not load stores', 'error'),
    );
  }

  resetStore() {
    this.stores = [];
    this.store = null;
    this.rows = [];
    this.filtered = [];
    this.categories = [];
  }

  storeLabel(s: any): string {
    const place = [s.blockName, s.districtName].filter((x: any) => !!x).join(', ');
    return s.facilityName + (s.level ? ' (' + s.level + ')' : '') + (place ? ' - ' + place : '');
  }

  /** Loads every item of the service line with its mapping to the chosen store. */
  loadItems() {
    if (!this.store) {
      return;
    }
    if (this.changedCount() > 0) {
      this.dialogService
        .confirm('Unsaved changes', 'You have unsaved changes. Discard them?', 'Discard', 'Keep')
        .subscribe((ok: boolean) => {
          if (ok) {
            this.fetchItems();
          }
        });
      return;
    }
    this.fetchItems();
  }

  private fetchItems() {
    this.loading = true;
    this.mappingService
      .getQuickMappingItems({
        providerServiceMapID: this.providerServiceMapID,
        facilityID: this.store.facilityID,
        itemClass: 'All',
      })
      .subscribe(
        (res: any) => {
          this.loading = false;
          if (!res || res.statusCode !== 200) {
            this.dialogService.alert((res && res.errorMessage) || 'Could not load items', 'error');
            return;
          }
          this.rows = (res.data.items || []).map((i: any) => ({
            itemID: i.itemID,
            itemCode: i.itemCode,
            itemName: i.itemName,
            itemCategoryID: i.itemCategoryID,
            itemCategoryName: i.itemCategoryName,
            itemClass: i.itemClass,
            wasMapped: !!i.mapped,
            oldThreshold: i.thresholdLevel,
            mapped: !!i.mapped,
            thresholdLevel: i.thresholdLevel,
          }));
          this.buildCategories();
          this.applyFilter();
        },
        () => {
          this.loading = false;
          this.dialogService.alert('Could not load items', 'error');
        },
      );
  }

  private buildCategories() {
    const seen = new Map<number, string>();
    this.rows
      .filter((r) => this.itemClass === 'All' || r.itemClass === this.itemClass)
      .forEach((r) => {
        if (r.itemCategoryID != null && !seen.has(r.itemCategoryID)) {
          seen.set(r.itemCategoryID, r.itemCategoryName || 'Category ' + r.itemCategoryID);
        }
      });
    this.categories = Array.from(seen.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (this.categoryID != null && !seen.has(this.categoryID)) {
      this.categoryID = null;
    }
  }

  onClassChange() {
    this.buildCategories();
    this.applyFilter();
  }

  applyFilter() {
    const q = (this.search || '').trim().toLowerCase();
    this.filtered = this.rows.filter(
      (r) =>
        (this.itemClass === 'All' || r.itemClass === this.itemClass) &&
        (this.categoryID == null || r.itemCategoryID === this.categoryID) &&
        (!q ||
          (r.itemName || '').toLowerCase().includes(q) ||
          (r.itemCode || '').toLowerCase().includes(q)) &&
        (this.show === 'all' ||
          (this.show === 'mapped' && r.mapped) ||
          (this.show === 'notMapped' && !r.mapped) ||
          (this.show === 'changed' && this.isChanged(r))),
    );
    this.pageIndex = 0;
  }

  get pageRows(): MapRow[] {
    const start = this.pageIndex * this.pageSize;
    return this.filtered.slice(start, start + this.pageSize);
  }

  onPage(e: any) {
    this.pageIndex = e.pageIndex;
    this.pageSize = e.pageSize;
  }

  isChanged(r: MapRow): boolean {
    return (
      r.mapped !== r.wasMapped ||
      (r.mapped && this.num(r.thresholdLevel) !== this.num(r.oldThreshold))
    );
  }

  private num(v: any): number | null {
    return v === null || v === undefined || v === '' ? null : Number(v);
  }

  changedCount(): number {
    return this.rows.filter((r) => this.isChanged(r)).length;
  }

  mappedCount(): number {
    return this.rows.filter((r) => r.mapped).length;
  }

  allFilteredMapped(): boolean {
    return this.filtered.length > 0 && this.filtered.every((r) => r.mapped);
  }

  someFilteredMapped(): boolean {
    return this.filtered.some((r) => r.mapped) && !this.allFilteredMapped();
  }

  /** Header tick: maps / unmaps every item in the current filter (all pages). */
  toggleAllFiltered(checked: boolean) {
    this.filtered.forEach((r) => (r.mapped = checked));
  }

  /** Sets the threshold on every ticked item in the current filter. */
  applyBulkThreshold() {
    const t = this.num(this.bulkThreshold);
    if (t !== null && (t < 0 || !Number.isInteger(t))) {
      this.dialogService.alert('Threshold must be a whole number, 0 or more', 'error');
      return;
    }
    this.filtered.filter((r) => r.mapped).forEach((r) => (r.thresholdLevel = t));
  }

  undoChanges() {
    this.rows.forEach((r) => {
      r.mapped = r.wasMapped;
      r.thresholdLevel = r.oldThreshold;
    });
    this.applyFilter();
  }

  save() {
    const changed = this.rows.filter((r) => this.isChanged(r));
    if (changed.length === 0) {
      this.dialogService.alert('Nothing to save');
      return;
    }
    const bad = changed.find((r) => {
      const t = this.num(r.thresholdLevel);
      return r.mapped && t !== null && (t < 0 || !Number.isInteger(t));
    });
    if (bad) {
      this.dialogService.alert('Threshold of ' + bad.itemName + ' must be a whole number, 0 or more', 'error');
      return;
    }
    const added = changed.filter((r) => r.mapped && !r.wasMapped).length;
    const removed = changed.filter((r) => !r.mapped && r.wasMapped).length;
    const thresholds = changed.length - added - removed;
    const msg =
      'Store: ' + this.store.facilityName + '. Map ' + added + ' item(s), remove ' + removed +
      ' item(s), change threshold of ' + thresholds + ' item(s)?';
    this.dialogService.confirm('Save mapping', msg, 'Save', 'Cancel').subscribe((ok: boolean) => {
      if (ok) {
        this.doSave(changed);
      }
    });
  }

  private doSave(changed: MapRow[]) {
    this.saving = true;
    this.mappingService
      .saveQuickMapping({
        providerServiceMapID: this.providerServiceMapID,
        facilityID: this.store.facilityID,
        items: changed.map((r) => ({
          itemID: r.itemID,
          mapped: r.mapped,
          thresholdLevel: r.mapped ? this.num(r.thresholdLevel) : null,
        })),
      })
      .subscribe(
        (res: any) => {
          this.saving = false;
          if (!res || res.statusCode !== 200) {
            this.dialogService.alert((res && res.errorMessage) || 'Save failed', 'error');
            return;
          }
          const d = res.data || {};
          this.dialogService.alert(
            'Saved: ' + ((d.added || 0) + (d.restored || 0)) + ' mapped, ' + (d.removed || 0) +
              ' removed, ' + (d.thresholdUpdated || 0) + ' threshold(s) updated',
            'success',
          );
          this.fetchItems();
        },
        () => {
          this.saving = false;
          this.dialogService.alert('Save failed', 'error');
        },
      );
  }
}
