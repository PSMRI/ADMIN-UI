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
import { ChangeUsernameService } from 'src/app/core/services/ProviderAdminServices/change-username.service';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { SSD_DISTRICTS_SORTED } from 'src/app/core/constants/ssd-districts';

/** An SSD ASHA / ANM / CHO already in AMRIT whose username is not yet their Employee ID. */
interface SsdRenameRow {
  kind: string;
  name: string;
  district: string;
  facility: string;
  userID: number;
  currentUserName: string;
  currentEmployeeId: string;
  /** SSD id (ASHA MCTS id / ANM-CHO emp id): the new username and Employee ID. */
  employeeId: string;
}

@Component({
  selector: 'app-change-username',
  templateUrl: './change-username.component.html',
  styleUrls: ['./change-username.component.css'],
})
export class ChangeUsernameComponent implements OnInit {
  serviceProviderID: any;
  user: any;
  newUserName = '';

  currentEmployeeId = '';
  newEmployeeId = '';

  userNamesList: any = [];

  updateContactFields = true;

  renameResult: any = null;
  submitting = false;

  userNameTaken = false;
  employeeIdTaken = false;

  readonly maxUserNameLength = 20;
  readonly maxContactLength = 12;
  readonly maxEmployeeIdLength = 20;

  /* ---- users coming from SSD: username becomes the Employee ID ---- */
  ssdSource: 'ASHA' | 'ANM' = 'ASHA';
  readonly ssdAshaDistricts = SSD_DISTRICTS_SORTED;
  ssdAnmDistricts: any[] = [];
  ssdDistId: number | null = null;
  ssdDistrictName = '';
  ssdRows: SsdRenameRow[] = [];
  ssdSearch = '';
  ssdLoading = false;
  ssdLoaded = false;
  private readonly ssdPageSize = 500;

  constructor(
    private changeUsernameService: ChangeUsernameService,
    private alertService: ConfirmationDialogsService,
    readonly sessionstorage: SessionStorageService,
  ) {}

  ngOnInit() {
    this.serviceProviderID = this.sessionstorage.getItem('service_providerID');
    this.getUserList();
  }

  setSsdSource(source: 'ASHA' | 'ANM') {
    this.ssdSource = source;
    this.ssdRows = [];
    this.ssdLoaded = false;
    if (source === 'ANM' && this.ssdAnmDistricts.length === 0) {
      this.changeUsernameService.getSsdAnmDistricts().subscribe(
        (res: any) => {
          this.ssdAnmDistricts = res?.statusCode === 200 ? res.data?.districts || [] : [];
          if (res?.statusCode !== 200) {
            this.alertService.alert(res?.errorMessage || 'Unable to load SSD districts', 'error');
          }
        },
        () => this.alertService.alert('Unable to load SSD districts', 'error'),
      );
    }
  }

  /** Loads every page of the SSD list of the district and keeps the users to rename. */
  loadSsdUsers() {
    const asha = this.ssdSource === 'ASHA';
    if (asha ? !this.ssdDistId : !this.ssdDistrictName) {
      this.alertService.alert('Select the SSD district', 'error');
      return;
    }
    this.ssdRows = [];
    this.ssdLoaded = false;
    this.ssdLoading = true;
    this.loadSsdPage(asha, 1);
  }

  private loadSsdPage(asha: boolean, page: number) {
    const call = asha
      ? this.changeUsernameService.getSsdAshaList(this.ssdDistId as number, page, this.ssdPageSize)
      : this.changeUsernameService.getSsdAnmList(this.ssdDistrictName, page, this.ssdPageSize);
    call.subscribe(
      (res: any) => {
        if (res?.statusCode !== 200 || !res.data) {
          this.ssdLoading = false;
          this.alertService.alert(res?.errorMessage || 'Unable to load the SSD list', 'error');
          return;
        }
        const d = res.data;
        for (const r of d.rows || []) {
          const row = this.toRenameRow(r, asha);
          if (row) this.ssdRows.push(row);
        }
        if (page < (d.totalPages || 1) && page < 50) {
          this.loadSsdPage(asha, page + 1);
        } else {
          this.ssdLoading = false;
          this.ssdLoaded = true;
          this.ssdRows.sort((a, b) => a.name.localeCompare(b.name));
        }
      },
      () => {
        this.ssdLoading = false;
        this.alertService.alert('Unable to load the SSD list', 'error');
      },
    );
  }

  /** Keeps SSD users already in AMRIT whose username (or Employee ID) is not their SSD id. */
  private toRenameRow(r: any, asha: boolean): SsdRenameRow | null {
    const id = String((asha ? r.mctsId : r.empId) || '').trim();
    const userID = Number(r.existingUserId);
    const userName = String(r.existingUserName || '').trim();
    if (!id || !userID || !userName) return null;
    const employeeId = String(r.existingEmployeeId || '').trim();
    if (userName === id && employeeId === id) return null;
    return {
      kind: asha ? 'ASHA' : r.designation || r.ssdDesignation || 'ANM / CHO',
      name: (asha ? r.ashaName : r.name) || r.existingName || '',
      district: r.districtName || '',
      facility: asha ? r.healthSubfacility || r.healthFacility || '' : r.facilityName || '',
      userID: userID,
      currentUserName: userName,
      currentEmployeeId: employeeId,
      employeeId: id,
    };
  }

  get ssdFiltered(): SsdRenameRow[] {
    const q = (this.ssdSearch || '').trim().toLowerCase();
    if (!q) return this.ssdRows;
    return this.ssdRows.filter((r) =>
      [r.name, r.currentUserName, r.employeeId, r.facility].some((v) =>
        (v || '').toLowerCase().includes(q),
      ),
    );
  }

  /** Puts the SSD user in the form: old username selected, new username = Employee ID. */
  selectSsdRow(r: SsdRenameRow) {
    let option = (this.userNamesList || []).find((u: any) => Number(u.userID) === r.userID);
    if (!option) {
      option = { userID: r.userID, userName: r.currentUserName };
      this.userNamesList = [option, ...(this.userNamesList || [])];
    }
    this.user = option;
    this.onSelectionChange();
    this.currentEmployeeId = r.currentEmployeeId;
    this.updateContactFields = false;
    this.newUserName = r.currentUserName === r.employeeId ? '' : r.employeeId;
    this.newEmployeeId = r.currentEmployeeId === r.employeeId ? '' : r.employeeId;
    this.checkUserNameAvailability();
    this.checkEmployeeIdAvailability();
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }

  /** One click: username and Employee ID become the SSD id. */
  updateSsdRow(r: SsdRenameRow) {
    const request = {
      userID: r.userID,
      oldUserName: r.currentUserName,
      newUserName: r.currentUserName === r.employeeId ? null : r.employeeId,
      newEmployeeId: r.currentEmployeeId === r.employeeId ? null : r.employeeId,
      updateContactFields: false,
    };
    if (request.newUserName && request.newUserName.length > this.maxUserNameLength) {
      this.alertService.alert(`Employee ID ${r.employeeId} is longer than ${this.maxUserNameLength} characters`, 'error');
      return;
    }
    this.currentEmployeeId = r.currentEmployeeId;
    this.alertService.confirm('Confirm', this.confirmMessage(request)).subscribe((accept: any) => {
      if (!accept) return;
      this.submitting = true;
      this.changeUsernameService.renameUsername(request).subscribe(
        (response: any) => {
          this.submitting = false;
          if (response?.statusCode && response.statusCode !== 200) {
            this.alertService.alert(response.errorMessage || 'Update failed', 'error');
            return;
          }
          this.alertService.alert(`${r.name}: username is now ${r.employeeId}`, 'success');
          this.ssdRows = this.ssdRows.filter((x) => x !== r);
          this.currentEmployeeId = '';
          this.getUserList();
        },
        (err: any) => {
          this.submitting = false;
          this.alertService.alert(err?.errorMessage || err?.error?.errorMessage || 'Update failed', 'error');
        },
      );
    });
  }

  getUserList() {
    this.changeUsernameService.getUserList(this.serviceProviderID).subscribe(
      (response: any) => {
        this.userNamesList = response.data;
      },
      (err: any) => this.alertService.alert(err.errorMessage, 'error'),
    );
  }

  onSelectionChange() {
    this.renameResult = null;
  }

  onUserChange() {
    this.onSelectionChange();
    this.currentEmployeeId = '';
    this.newUserName = '';
    this.newEmployeeId = '';
    this.userNameTaken = false;
    this.employeeIdTaken = false;
    if (!this.user) {
      return;
    }
    this.changeUsernameService.getUserDetail(this.user.userName).subscribe(
      (response: any) => {
        this.currentEmployeeId = response.data?.employeeID || '';
      },
      (err: any) => this.alertService.alert(err.errorMessage, 'error'),
    );
  }

  checkUserNameAvailability() {
    this.onSelectionChange();
    this.userNameTaken = false;
    const newUserName = (this.newUserName || '').trim();
    if (!this.user || !newUserName || newUserName === this.user.userName) {
      return;
    }
    this.changeUsernameService.checkUserAvailability(newUserName).subscribe(
      (response: any) => {
        this.userNameTaken = response.data?.response === 'userexist';
      },
      (err: any) => console.log('error', err),
    );
  }

  checkEmployeeIdAvailability() {
    this.onSelectionChange();
    this.employeeIdTaken = false;
    const newEmployeeId = (this.newEmployeeId || '').trim();
    if (!newEmployeeId || newEmployeeId === this.currentEmployeeId) {
      return;
    }
    this.changeUsernameService.checkEmpIdAvailability(newEmployeeId).subscribe(
      (response: any) => {
        this.employeeIdTaken = response.data?.response === 'true';
      },
      (err: any) => console.log('error', err),
    );
  }

  get effectiveMaxLength(): number {
    return this.updateContactFields
      ? this.maxContactLength
      : this.maxUserNameLength;
  }

  get validationMessage(): string | null {
    if (!this.user) {
      return 'Select a user';
    }
    const newUserName = (this.newUserName || '').trim();
    const newEmployeeId = (this.newEmployeeId || '').trim();

    const userNameChanged = !!newUserName && newUserName !== this.user.userName;
    const employeeIdChanged =
      !!newEmployeeId && newEmployeeId !== this.currentEmployeeId;

    if (!userNameChanged && !employeeIdChanged) {
      return 'Enter a new username or a new employee ID';
    }
    if (userNameChanged) {
      if (newUserName.length > this.effectiveMaxLength) {
        return this.updateContactFields
          ? `Maximum ${this.maxContactLength} characters while contact numbers are being updated`
          : `Maximum ${this.maxUserNameLength} characters`;
      }
      if (this.userNameTaken) {
        return `Username ${newUserName} is already in use`;
      }
    }
    if (employeeIdChanged) {
      if (newEmployeeId.length > this.maxEmployeeIdLength) {
        return `Employee ID: maximum ${this.maxEmployeeIdLength} characters`;
      }
      if (this.employeeIdTaken) {
        return `Employee ID ${newEmployeeId} is already in use`;
      }
    }
    return null;
  }

  get canSubmit(): boolean {
    return this.validationMessage === null && !this.submitting;
  }

  private buildRequest() {
    const newUserName = (this.newUserName || '').trim();
    const newEmployeeId = (this.newEmployeeId || '').trim();
    return {
      userID: this.user.userID,
      oldUserName: this.user.userName,
      newUserName: newUserName || null,
      newEmployeeId: newEmployeeId || null,
      updateContactFields: this.updateContactFields,
    };
  }

  confirmAndRename() {
    if (!this.canSubmit) {
      return;
    }
    const request = this.buildRequest();
    this.alertService
      .confirm('Confirm', this.confirmMessage(request))
      .subscribe((accept: any) => {
        if (accept) {
          this.rename(request);
        }
      });
  }

  private confirmMessage(request: any): string {
    const changes: string[] = [];
    if (request.newUserName) {
      changes.push(
        `username from ${request.oldUserName} to ${request.newUserName}`,
      );
    }
    if (request.newEmployeeId) {
      changes.push(
        `employee ID from ${this.currentEmployeeId || 'not set'} to ${request.newEmployeeId}`,
      );
    }
    const audit = request.newUserName
      ? ' This also repoints the Created By and Modified By records they own.'
      : '';
    return `Change ${changes.join(' and ')}?${audit} This cannot be undone.`;
  }

  private rename(request: any) {
    this.submitting = true;
    this.changeUsernameService.renameUsername(request).subscribe(
      (response: any) => {
        this.submitting = false;
        this.renameResult = response.data;
        this.alertService.alert('Username updated successfully', 'success');
        this.newUserName = '';
        this.newEmployeeId = '';
        this.currentEmployeeId = '';
        this.userNameTaken = false;
        this.employeeIdTaken = false;
        this.user = null;
        this.getUserList();
      },
      (err: any) => {
        this.submitting = false;
        this.alertService.alert(err.errorMessage, 'error');
      },
    );
  }
}
