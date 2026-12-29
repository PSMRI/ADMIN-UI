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
import { Component, OnDestroy, OnInit } from '@angular/core';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { Subscription } from 'rxjs';
import {
  AuditIntegrity,
  ConsentAuditService,
} from '../services/consent-audit.service';

/** DPO screen: checks that no entry of the consent audit log was changed or removed. */
@Component({
  selector: 'app-consent-audit-check',
  templateUrl: './consent-audit-check.component.html',
  styleUrls: ['./consent-audit.css'],
})
export class ConsentAuditCheckComponent implements OnInit, OnDestroy {
  running = false;
  error: string | null = null;
  result: AuditIntegrity | null = null;

  private subscription: Subscription | null = null;

  constructor(
    private auditService: ConsentAuditService,
    readonly sessionstorage: SessionStorageService,
  ) {}

  ngOnInit() {
    // Back on the screen while the check started earlier still runs: wait for that one.
    if (this.auditService.checking) {
      this.run();
    }
  }

  ngOnDestroy() {
    this.subscription?.unsubscribe();
  }

  run() {
    if (this.running) {
      return;
    }
    this.running = true;
    this.error = null;
    this.result = null;
    this.subscription = this.auditService
      .checkIntegrity(Number(this.sessionstorage.getItem('service_providerID')))
      .subscribe({
        next: (res: any) => {
          this.running = false;
          if (res?.statusCode === 200 && res.data) {
            this.result = res.data;
          } else {
            this.fail(res);
          }
        },
        error: (err: any) => this.fail(err),
      });
  }

  private fail(res: any) {
    this.running = false;
    this.error = res?.errorMessage || 'The audit log could not be checked';
  }
}
