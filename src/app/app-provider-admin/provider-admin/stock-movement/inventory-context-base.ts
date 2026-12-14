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

import { Directive } from '@angular/core';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import { StoreContext } from 'src/app/core/services/inventory-services/stock-movement.model';
import { SelectOption, StockLevel } from './stock-movement.config';
import { storeChoices } from './stock-store';

export const DEFAULT_ERROR = 'Something went wrong. Please try again.';

/**
 * Serviceline → State → (Store) → user store context (L1), as on the stock
 * screens. Used by the Inventory Reports, Audit Log and Stock Adjustment
 * screens. A global viewer (e.g. Super Admin) gets a context with no store.
 */
@Directive()
export abstract class InventoryContextBase {
  context: StoreContext | null = null;
  level: StockLevel | null = null;
  contextLoaded = false;
  contextLoading = false;
  contextError = '';
  protected loadVersion = 0;

  serviceLines: any[] = [];
  states: any[] = [];
  serviceline: any = null;
  providerServiceMapID: number | null = null;
  storeOptions: SelectOption[] = [];
  usrMappingID: number | null = null;

  constructor(
    protected alertService: ConfirmationDialogsService,
    protected stockService: StockMovementService,
    protected indentService: IndentService,
    public commonservice: CommonServices,
    public commonDataService: dataService,
  ) {}

  /** Called when the store context is loaded. */
  protected abstract onContextReady(): void;

  /** True when the screen also works without a store (global viewers). */
  protected allowNoStore(): boolean {
    return true;
  }

  protected loadServiceLines(): void {
    this.commonservice
      .getServiceLines(this.commonDataService.uid)
      .subscribe((response: any) => {
        if (response && response.data) {
          this.serviceLines = response.data;
        }
      });
  }

  selectServiceline(serviceline: any): void {
    this.serviceline = serviceline;
    this.providerServiceMapID = null;
    this.states = [];
    this.clearContext();
    if (!serviceline) return;
    this.commonservice
      .getStatesOnServices(this.commonDataService.uid, serviceline.serviceID, false)
      .subscribe((response: any) => {
        if (response && response.data) {
          this.states = response.data;
        }
      });
  }

  selectState(providerServiceMapID: number | null): void {
    this.providerServiceMapID = providerServiceMapID;
    this.clearContext();
    if (providerServiceMapID) this.loadContext(providerServiceMapID);
  }

  selectStore(usrMappingID: number | null): void {
    const options = this.storeOptions;
    this.clearContext();
    this.storeOptions = options;
    this.usrMappingID = usrMappingID;
    if (usrMappingID) this.loadContext(this.providerServiceMapID, usrMappingID);
  }

  get selectedState(): any {
    return this.states.find(
      (state) => state.providerServiceMapID === this.providerServiceMapID,
    );
  }

  protected clearContext(): void {
    this.loadVersion++;
    this.context = null;
    this.level = null;
    this.contextLoaded = false;
    this.contextLoading = false;
    this.contextError = '';
    this.storeOptions = [];
    this.usrMappingID = null;
    this.stockService.setUsrMappingID(null);
  }

  protected loadContext(
    providerServiceMapID: number | null,
    usrMappingID: number | null = null,
  ): void {
    const version = this.loadVersion;
    this.contextLoading = true;
    this.stockService.getUserStoreContext(providerServiceMapID, usrMappingID).subscribe(
      (response) => {
        if (version !== this.loadVersion) return;
        this.contextLoading = false;
        this.contextLoaded = true;
        if (response?.statusCode === 200 && response.data) {
          this.context = response.data;
          this.level =
            response.data.level === 'Block/TU'
              ? 'Block / TU'
              : (response.data.level as StockLevel);
          this.stockService.setUsrMappingID(response.data.usrMappingID ?? null);
          if (this.context.storeID || this.allowNoStore()) {
            this.onContextReady();
          }
          return;
        }
        this.contextError = response?.errorMessage || '';
        if (response?.statusCode === 5000 && providerServiceMapID && !usrMappingID) {
          this.loadStoreOptions();
        }
      },
      () => {
        if (version !== this.loadVersion) return;
        this.contextLoading = false;
        this.contextLoaded = true;
      },
    );
  }

  private loadStoreOptions(): void {
    const version = this.loadVersion;
    const serviceID = this.serviceline?.serviceID;
    this.indentService.getAdminHierarchy(this.commonDataService.uid, serviceID).subscribe(
      (response: any) => {
        if (version !== this.loadVersion) return;
        this.storeOptions =
          response?.statusCode === 200
            ? storeChoices(response.data, serviceID, this.selectedState?.stateID)
            : [];
      },
      () => undefined,
    );
  }

  /** Why the screen cannot be used yet (empty when it can). */
  get blockedMessage(): string {
    if (!this.contextLoaded) return '';
    if (!this.context) {
      if (this.storeOptions.length) {
        return 'You have more than one store in this serviceline. Select the store to work on.';
      }
      return this.contextError || 'Your Inventory store could not be loaded. Please try again.';
    }
    if (!this.context.storeID && !this.allowNoStore()) {
      return 'Your user is not mapped to an Inventory store. Ask your admin to add a Work Location Mapping.';
    }
    return '';
  }

  get ready(): boolean {
    return !!this.context && (!!this.context.storeID || this.allowNoStore());
  }

  protected fail(response: any): void {
    this.alertService.alert(response?.errorMessage || DEFAULT_ERROR, 'error');
  }

  /** yyyy-MM-dd of a date picker value. */
  protected day(d: Date | null): string | null {
    if (!d) return null;
    const p = (n: number) => (n < 10 ? '0' + n : '' + n);
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /** Saves a downloaded file, or shows the error when the API sent a JSON envelope. */
  protected saveBlob(blob: Blob | null, fileName: string): void {
    if (!blob) {
      this.alertService.alert(DEFAULT_ERROR, 'error');
      return;
    }
    if (blob.type.includes('json')) {
      blob.text().then((text) => {
        let message = DEFAULT_ERROR;
        try {
          message = JSON.parse(text).errorMessage || message;
        } catch {
          // Not a JSON envelope; keep the default message.
        }
        this.alertService.alert(message, 'error');
      });
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }
}
