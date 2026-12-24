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
import { environment } from 'src/environments/environment';
import {
  ConsentPurposeService,
  SavePurposeRequest,
  UpdatePurposeRequest,
} from './consent-purpose.service';

describe('ConsentPurposeService', () => {
  let service: ConsentPurposeService;
  let http: HttpTestingController;
  const ok = { data: [], statusCode: 200, errorMessage: 'Success' };

  const fields = {
    purposeCode: 'P-NCD',
    name: 'NCD screening',
    isMandatory: false,
    isWithdrawable: true,
    validityDays: 365,
    serviceIDs: [2, 4],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(ConsentPurposeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function expectPost(url: string, body: any) {
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush(ok);
  }

  it('loads every purpose when no project ID is given', () => {
    service.getPurposes().subscribe();
    expectPost(environment.getConsentPurposes, {});
  });

  it('loads every purpose when the filter is cleared', () => {
    service.getPurposes(null).subscribe();
    expectPost(environment.getConsentPurposes, {});
  });

  it('loads the purposes of one project', () => {
    service.getPurposes(4).subscribe();
    expectPost(environment.getConsentPurposes, { serviceID: 4 });
  });

  it('saves new purposes as an array', () => {
    const rows: SavePurposeRequest[] = [{ ...fields, createdBy: 'padmin' }];
    service.savePurposes(rows).subscribe();
    expectPost(environment.saveConsentPurposes, rows);
  });

  it('updates one purpose with its version', () => {
    const reqObj: UpdatePurposeRequest = {
      ...fields,
      version: 1,
      modifiedBy: 'padmin',
    };
    service.updatePurpose(reqObj).subscribe();
    expectPost(environment.updateConsentPurpose, reqObj);
  });

  it('switches a purpose on or off', () => {
    const reqObj = {
      purposeCode: 'P-NCD',
      active: false,
      modifiedBy: 'padmin',
    };
    service.activatePurpose(reqObj).subscribe();
    expectPost(environment.activateConsentPurpose, reqObj);
  });

  it('loads the names of a purpose in each language', () => {
    service.getTranslations('P-TELE').subscribe();
    expectPost(environment.getConsentPurposeTranslations, { purposeCode: 'P-TELE' });
  });

  it('saves the names of a purpose in the listed languages', () => {
    const reqObj = {
      purposeCode: 'P-TELE',
      createdBy: 'padmin',
      translations: [{ languageCode: 'hi', name: 'टेलीमेडिसिन', description: 'दूर से परामर्श' }],
    };
    service.saveTranslations(reqObj).subscribe();
    expectPost(environment.saveConsentPurposeTranslations, reqObj);
  });
});
