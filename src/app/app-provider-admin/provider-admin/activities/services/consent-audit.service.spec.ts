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
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { environment } from 'src/environments/environment';
import { ConsentAuditService } from './consent-audit.service';

describe('ConsentAuditService', () => {
  let service: ConsentAuditService;
  let http: HttpTestingController;
  let privileges: string | null;

  beforeEach(() => {
    privileges = null;
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        {
          provide: SessionStorageService,
          useValue: {
            getItem: (key: string) =>
              key === 'userPriveliges' ? privileges : null,
          },
        },
      ],
    });
    service = TestBed.inject(ConsentAuditService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lets a DPO and a provider admin check the log, but only a DPO export', () => {
    [' Dpo ', 'ProviderAdmin'].forEach((RoleName) => {
      privileges = JSON.stringify([
        { serviceName: '104', roles: [{ RoleName: 'Nurse' }] },
        { serviceName: 'MMU', roles: [{ RoleName: 'Nurse' }, { RoleName }] },
      ]);
      expect(service.canCheckAuditLog()).withContext(RoleName).toBeTrue();
      expect(service.canExportRecords())
        .withContext(RoleName)
        .toBe(RoleName === ' Dpo ');
    });
  });

  it('allows nobody else', () => {
    [
      null,
      'not json',
      '{}',
      '[]',
      JSON.stringify([{ roles: [{ RoleName: 'Nurse' }, {}] }, {}]),
    ].forEach((value) => {
      privileges = value;
      expect(service.canCheckAuditLog()).withContext(String(value)).toBeFalse();
      expect(service.canExportRecords()).withContext(String(value)).toBeFalse();
    });
  });

  it('runs one integrity check at a time, even when its caller leaves', () => {
    const first = service.checkIntegrity(1).subscribe();
    first.unsubscribe();
    expect(service.checking).toBeTrue();
    let result: any;
    service.checkIntegrity(1).subscribe((res) => (result = res));
    const req = http.expectOne(environment.checkConsentAuditIntegrity);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ serviceProviderId: 1 });
    req.flush({ statusCode: 200, data: { intact: true } });
    expect(result.data.intact).toBeTrue();
    expect(service.checking).toBeFalse();
  });

  it('can check again after a failed check', () => {
    service.checkIntegrity(1).subscribe({ error: () => undefined });
    http
      .expectOne(environment.checkConsentAuditIntegrity)
      .flush(null, { status: 504, statusText: 'Timeout' });
    expect(service.checking).toBeFalse();
    service.checkIntegrity(1).subscribe();
    http.expectOne(environment.checkConsentAuditIntegrity).flush({});
  });

  it('exports one patient', () => {
    service.exportPatient(1, 123456, 'AUDIT').subscribe();
    const req = http.expectOne(environment.exportConsentRecords);
    expect(req.request.body).toEqual({
      serviceProviderId: 1,
      beneficiaryRegId: 123456,
      reason: 'AUDIT',
    });
    req.flush({ statusCode: 200, data: {} });
  });
});
