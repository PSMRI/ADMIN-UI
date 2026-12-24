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
import { ConsentRightsService } from './consent-rights.service';

describe('ConsentRightsService', () => {
  let service: ConsentRightsService;
  let http: HttpTestingController;
  const ok = { data: {}, statusCode: 200, errorMessage: 'Success' };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(ConsentRightsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists with the filters given, leaving out the empty ones', () => {
    service.list(1, { status: 'OPEN', type: null, page: 0, size: 20 }).subscribe();
    const req = http.expectOne(environment.listConsentRightsRequests);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ serviceProviderId: 1, status: 'OPEN', page: 0, size: 20 });
    req.flush(ok);
  });

  it('lists everything with no filter', () => {
    service.list(1).subscribe();
    const req = http.expectOne(environment.listConsentRightsRequests);
    expect(req.request.body).toEqual({ serviceProviderId: 1 });
    req.flush(ok);
  });

  it('gets one request by its reference', () => {
    service.get(1, 'RR26122312345').subscribe();
    const req = http.expectOne(environment.getConsentRightsRequest);
    expect(req.request.body).toEqual({ serviceProviderId: 1, referenceNo: 'RR26122312345' });
    req.flush(ok);
  });

  it('decides with an Idempotency-Key, trimming text and leaving out empty fields', () => {
    service
      .decide(1, 'RR26122312345', { decision: 'KEEP', legalReason: '  Court order 12/2026 ', note: '   ' }, 'key-1')
      .subscribe();
    const req = http.expectOne(environment.decideConsentRightsRequest);
    expect(req.request.headers.get('Idempotency-Key')).toBe('key-1');
    expect(req.request.body).toEqual({
      serviceProviderId: 1,
      referenceNo: 'RR26122312345',
      decision: 'KEEP',
      legalReason: 'Court order 12/2026',
    });
    req.flush(ok);
  });

  it('sends a new Idempotency-Key for each decision', () => {
    service.decide(1, 'RR26122312345', { decision: 'DELETE' }).subscribe();
    service.decide(1, 'RR26122312345', { decision: 'DELETE' }).subscribe();
    const [a, b] = http.match(environment.decideConsentRightsRequest);
    const keyA = a.request.headers.get('Idempotency-Key');
    expect(keyA).toBeTruthy();
    expect(keyA).not.toBe(b.request.headers.get('Idempotency-Key'));
    a.flush(ok);
    b.flush(ok);
  });

  it('completes with the note and an Idempotency-Key', () => {
    service.complete(1, 'RR26122312345', ' Deleted the SMS data ', 'key-2').subscribe();
    const req = http.expectOne(environment.completeConsentRightsRequest);
    expect(req.request.headers.get('Idempotency-Key')).toBe('key-2');
    expect(req.request.body).toEqual({
      serviceProviderId: 1,
      referenceNo: 'RR26122312345',
      note: 'Deleted the SMS data',
    });
    req.flush(ok);
  });
});
