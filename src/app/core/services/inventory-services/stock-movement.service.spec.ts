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
import { TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { ConfigService } from '../config/config.service';
import { StockMovementService } from './stock-movement.service';

describe('StockMovementService', () => {
  let service: StockMovementService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        StockMovementService,
        {
          provide: ConfigService,
          useValue: {
            getAdminBaseUrl: () => 'https://amrit/admin-api/',
            getCommonBaseURL: () => 'https://amrit/common-api/',
          },
        },
      ],
    });
    service = TestBed.inject(StockMovementService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts lookups under /inventory/ without a mapping until one is set', () => {
    service.getItemBatches(88).subscribe();
    const request = http.expectOne(
      'https://amrit/admin-api/inventory/getItemBatches',
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ itemID: 88 });
    request.flush({ data: [], statusCode: 200 });
  });

  it('adds usrMappingID to every call except the user context', () => {
    service.setUsrMappingID(77);

    service.getUserStoreContext().subscribe();
    http
      .expectOne('https://amrit/admin-api/inventory/getUserStoreContext')
      .flush({ statusCode: 200 });

    service.getTransferLines(71).subscribe();
    const request = http.expectOne(
      'https://amrit/admin-api/inventory/receipt/getTransferLines',
    );
    expect(request.request.body).toEqual({ transferID: 71, usrMappingID: 77 });
    request.flush({ statusCode: 200 });
  });

  it('uploads files as multipart form data', () => {
    service.setUsrMappingID(77);
    const file = new File(['x'], 'receipt.xlsx');

    service.uploadReceiptDocument(71, file).subscribe();

    const request = http.expectOne(
      'https://amrit/admin-api/inventory/receipt/uploadDocument',
    );
    const body = request.request.body as FormData;
    expect(body instanceof FormData).toBeTrue();
    expect(body.get('transferID')).toBe('71');
    expect(body.get('usrMappingID')).toBe('77');
    expect((body.get('file') as File).name).toBe('receipt.xlsx');
    request.flush({ statusCode: 200, data: { documentID: 15 } });
  });

  it('reads State → District → Block / TU from the location master', () => {
    service.getStatesByCountry(1).subscribe();
    service.getDistricts(5).subscribe();
    service.getBlocks(61).subscribe();

    for (const url of [
      'https://amrit/common-api/location/states/1',
      'https://amrit/common-api/location/districts/5',
      'https://amrit/common-api/location/taluks/61',
    ]) {
      const request = http.expectOne(url);
      expect(request.request.method).toBe('GET');
      request.flush({ data: [] });
    }
  });

  it('loads the store of a serviceline, or of a chosen mapping', () => {
    service.getUserStoreContext(7).subscribe();
    let request = http.expectOne(
      'https://amrit/admin-api/inventory/getUserStoreContext',
    );
    expect(request.request.body).toEqual({ providerServiceMapID: 7 });
    request.flush({ statusCode: 200 });

    service.getUserStoreContext(7, 812).subscribe();
    request = http.expectOne(
      'https://amrit/admin-api/inventory/getUserStoreContext',
    );
    expect(request.request.body).toEqual({
      providerServiceMapID: 7,
      usrMappingID: 812,
    });
    request.flush({ statusCode: 200 });
  });

  it('asks approved indents of the chosen store as query parameters', () => {
    service.setUsrMappingID(812);
    service
      .getApprovedIndents({
        status: 'Approved,Partially Approved',
        pageNo: 1,
        pageSize: 100,
      })
      .subscribe();
    const request = http.expectOne(
      (req) => req.url === 'https://amrit/admin-api/indent/forApproval',
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('status')).toBe(
      'Approved,Partially Approved',
    );
    expect(request.request.params.get('usrMappingId')).toBe('812');
    request.flush({ statusCode: 200, data: { rows: [] } });
  });

  it('posts receipts, store stock and the consumption report with the mapping', () => {
    service.setUsrMappingID(812);
    service.getReceiptsByTransfer(4410).subscribe();
    service.getStoreStockSummary({ itemClass: 'Medicines' }).subscribe();
    service.getConsumptionReport({ fromDate: '2026-11-01' }).subscribe();

    const receipts = http.expectOne(
      'https://amrit/admin-api/inventory/receipt/getByTransfer',
    );
    expect(receipts.request.body).toEqual({
      transferID: 4410,
      usrMappingID: 812,
    });
    receipts.flush({ statusCode: 200 });

    const stock = http.expectOne(
      'https://amrit/admin-api/inventory/stock/summary',
    );
    expect(stock.request.body).toEqual({
      itemClass: 'Medicines',
      usrMappingID: 812,
    });
    stock.flush({ statusCode: 200 });

    // The report lives under /inventoryReport, not /inventory.
    const report = http.expectOne(
      'https://amrit/admin-api/inventoryReport/consumption',
    );
    expect(report.request.body).toEqual({
      fromDate: '2026-11-01',
      usrMappingID: 812,
    });
    report.flush({ statusCode: 200 });
  });

  it('downloads the receipt template as a file', () => {
    service.downloadReceiptTemplate(71).subscribe();
    const request = http.expectOne(
      'https://amrit/admin-api/inventory/receipt/downloadTemplate',
    );
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['xlsx']));
  });
});
