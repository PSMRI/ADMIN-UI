/* * AMRIT – Accessible Medical Records via Integrated Technology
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
import { ConfirmationDialogsService } from '../../core/services/dialog/confirmation.service';
import { HttpServices } from '../../core/services/http-services/http_services.service';
import {
  screensForLevel,
  stockLevelOfAdmin,
  stockRegisterScreens,
  stockScreens,
} from './stock-movement/stock-movement.config';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { ConsentAuditService } from './activities/services/consent-audit.service';

@Component({
  selector: 'app-provider-admin',
  templateUrl: './provider-admin.component.html',
  styleUrls: ['./provider-admin.component.css'],
})
export class ProviderAdminComponent implements OnInit {
  readonly stockScreens = stockScreens;

  get stockScreen() {
    return this.stockScreens.find(
      (screen) => screen.id === this.Activity_Number,
    );
  }

  readonly stockRegisterScreens = stockRegisterScreens;

  get stockRegisterScreen() {
    return this.stockRegisterScreens.find(
      (screen) => screen.id === this.Activity_Number,
    );
  }

  // Stock menu: only the screens of the admin's level (e.g. no Local
  // Purchase for National). Unknown level: every screen is listed.
  menuStockScreens = screensForLevel(stockScreens, null);
  menuStockRegisterScreens = screensForLevel(stockRegisterScreens, null);

  commitDetailsPath: any = 'assets/git-version.json';
  version: any;
  commitDetails: any;
  // National level has no store above it, so it cannot raise an indent.
  isNationalAdmin = false;
  // Block / TU is the lowest level, so no indent ever comes to it for approval.
  isBlockAdmin = false;
  /** DPO or provider admin: sees the consent audit log check. */
  canCheckAuditLog = false;
  /** DPO only: sees the consent records export. */
  canExportRecords = false;

  constructor(
    public alertService: ConfirmationDialogsService,
    public HttpServices: HttpServices,
    readonly sessionstorage: SessionStorageService,
    private consentAudit: ConsentAuditService,
  ) {}

  ngOnInit() {
    this.getCommitDetails();
    this.canCheckAuditLog = this.consentAudit.canCheckAuditLog();
    this.canExportRecords = this.consentAudit.canExportRecords();
    const adminPermissionType = this.getAdminPermissionType();
    this.isNationalAdmin = adminPermissionType === 'National Admin';
    this.isBlockAdmin = adminPermissionType === 'Block Admin';
    const stockLevel = stockLevelOfAdmin(adminPermissionType);
    this.menuStockScreens = screensForLevel(stockScreens, stockLevel);
    this.menuStockRegisterScreens = screensForLevel(
      stockRegisterScreens,
      stockLevel,
    );
  }

  getAdminPermissionType(): string | null {
    try {
      const userData = JSON.parse(this.sessionstorage.getItem('Userdata'));
      return userData?.facilityData?.user?.adminPermissionType ?? null;
    } catch {
      return null;
    }
  }

  Activity_Number: any = '0';

  show(value: any) {
    if (this.Activity_Number !== '0' && this.Activity_Number !== value) {
      this.alertService
        .confirm(
          'confirm',
          'Do you really want to navigate? Any unsaved data would be lost',
        )
        .subscribe((response) => {
          if (response) {
            this.Activity_Number = value;
          }
        });
    } else {
      this.Activity_Number = value;
    }
  }
  getCommitDetails() {
    const Data = this.commitDetailsPath;
    this.HttpServices.getCommitDetails(this.commitDetailsPath).subscribe(
      (res) => this.successhandeler1(res),
      (err) => this.successhandeler1(err),
    );
  }
  successhandeler1(response: any) {
    this.commitDetails = response;
    this.version = this.commitDetails['version'];
  }
  logOutKeyUp(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === '') {
      console.log('button entered via key board');
    }
  }
}
