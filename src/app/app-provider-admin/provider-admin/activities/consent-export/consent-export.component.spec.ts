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
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { of, Subject } from 'rxjs';
import { MaterialModule } from 'src/app/core/material.module';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import * as XLSX from 'xlsx';
import { AuditIntegrityResultComponent } from '../consent-audit-check/audit-integrity-result.component';
import {
  ConsentAuditService,
  ConsentExport,
} from '../services/consent-audit.service';
import { exportFileName, exportWorkbook } from './consent-export-file';
import {
  ConsentExportComponent,
  DOWNLOAD_WARNING,
} from './consent-export.component';

function records(extra: Partial<ConsentExport> = {}): ConsentExport {
  return {
    beneficiaryRegId: 123456,
    generatedAt: '2026-12-29T10:20:05.118Z',
    generatedBy: 501,
    consents: {
      current: [
        {
          purposeCode: 'P-REG',
          name: 'Registration',
          isMandatory: true,
          isWithdrawable: false,
          status: 'GRANTED',
          validUntil: null,
          versionNo: 2,
        },
      ],
      history: [
        {
          consentId: '26122900001',
          eventType: 'GRANT',
          consentingParty: 'SELF',
          noticeVersionId: 4,
          languageCode: 'en',
          mode: 'DIGITAL',
          capturedBy: 42,
          capturedAt: '2026-12-20T05:10:02Z',
          facilityId: null,
          serviceLine: 'MMU',
          deviceId: null,
          syncStatus: null,
          purposes: [
            {
              purposeCode: 'P-REG',
              status: 'GRANTED',
              versionNo: 2,
              current: true,
            },
            {
              purposeCode: 'P-REM',
              status: 'DENIED',
              versionNo: 1,
              current: false,
            },
          ],
          withdrawalReason: null,
          withdrawalRemarks: '=1+1',
        },
      ],
    },
    proofs: [
      {
        evidenceId: 'e-1',
        consentId: '26122900001',
        type: 'SIGNED_FORM_PHOTO',
        sha256: '9f86d08',
        contentType: 'image/jpeg',
        sizeBytes: 204800,
        createdAt: '2026-12-20T05:10:00Z',
      },
    ],
    auditEntries: [
      {
        id: 8812,
        action: 'CONSENT_CAPTURED',
        consentId: '26122900001',
        purpose: 'P-REG:GRANTED',
        status: 'GRANTED',
        initiator: 42,
        sourceIp: '10.0.0.1',
        createdAt: '2026-12-20T05:10:02.311Z',
        vanId: null,
        prevHash: 'a3f1',
        entryHash: '7bc2',
      },
    ],
    integrity: {
      intact: true,
      entriesChecked: 1,
      chainsChecked: 0,
      problems: [],
      problemsTruncated: false,
    },
    ...extra,
  };
}

describe('ConsentExportComponent', () => {
  let fixture: ComponentFixture<ConsentExportComponent>;
  let component: ConsentExportComponent;
  let exportPatient: jasmine.Spy;
  let confirm: jasmine.Spy;
  let response: Subject<any>;

  const el = (): HTMLElement => fixture.nativeElement;
  const find = (css: string) => el().querySelector(css) as HTMLElement;
  const runButton = () => find('.consent-export-run') as HTMLButtonElement;

  function type(value: string) {
    const input = find('.consent-export-id') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function choose(reason: string) {
    const select = find('.consent-export-reason') as HTMLSelectElement;
    select.value = reason;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function runWith(res: any) {
    type('123456');
    choose('AUDIT');
    runButton().click();
    response.next(res);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    response = new Subject();
    exportPatient = jasmine.createSpy().and.returnValue(response);
    confirm = jasmine.createSpy().and.returnValue(of(true));
    TestBed.configureTestingModule({
      declarations: [ConsentExportComponent, AuditIntegrityResultComponent],
      imports: [MaterialModule, FormsModule, NoopAnimationsModule],
      providers: [
        { provide: ConsentAuditService, useValue: { exportPatient } },
        { provide: ConfirmationDialogsService, useValue: { confirm } },
        { provide: SessionStorageService, useValue: { getItem: () => '7' } },
      ],
    });
    fixture = TestBed.createComponent(ConsentExportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('asks for a valid beneficiary registration ID first', () => {
    expect(runButton().disabled).toBeTrue();
    ['0', '-4', '1.5', '1e3', 'abc', '9999999999999999'].forEach((value) => {
      type(value);
      expect(runButton().disabled).withContext(value).toBeTrue();
      expect(find('.consent-export-id-error')).withContext(value).toBeTruthy();
    });
    component.run();
    expect(exportPatient).not.toHaveBeenCalled();
    type(' 123456 ');
    choose('AUDIT');
    expect(runButton().disabled).toBeFalse();
  });

  it('needs a reason, chosen again for another patient', () => {
    type('123456');
    expect(runButton().disabled).toBeTrue();
    component.run();
    expect(exportPatient).not.toHaveBeenCalled();
    choose('COMPLAINT');
    expect(runButton().disabled).toBeFalse();
    type('99');
    expect(component.reason).toBe('');
    expect(runButton().disabled).toBeTrue();
  });

  it('exports once per click', () => {
    type('123456');
    choose('AUDIT');
    runButton().click();
    component.run();
    fixture.detectChanges();
    expect(runButton().disabled).toBeTrue();
    expect(exportPatient).toHaveBeenCalledOnceWith(7, 123456, 'AUDIT');
  });

  it('offers both downloads from the one export', () => {
    const save = spyOn(component, 'save');
    runWith({ statusCode: 200, data: records() });
    expect(find('.consent-export-warning')).toBeNull();
    expect(find('.consent-export-empty')).toBeNull();
    find('.consent-export-json').click();
    find('.consent-export-excel').click();
    expect(JSON.parse(save.calls.argsFor(0)[0] as string)).toEqual(records());
    expect(save.calls.argsFor(0)[2]).toBe(
      'consent-records-123456-2026-12-29-10-20-05.json',
    );
    expect(save.calls.argsFor(1)[2]).toBe(
      'consent-records-123456-2026-12-29-10-20-05.xlsx',
    );
    expect(exportPatient).toHaveBeenCalledTimes(1);
  });

  it('downloads nothing unless the personal data warning is accepted', () => {
    const save = spyOn(component, 'save');
    confirm.and.returnValue(of(false));
    runWith({ statusCode: 200, data: records() });
    find('.consent-export-json').click();
    find('.consent-export-excel').click();
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm.calls.argsFor(0)[1]).toBe(DOWNLOAD_WARNING);
    expect(save).not.toHaveBeenCalled();
  });

  it('warns clearly when the entries are not intact', () => {
    runWith({
      statusCode: 200,
      data: records({
        integrity: {
          intact: false,
          entriesChecked: 1,
          chainsChecked: 0,
          problems: [
            { entryId: 8812, chain: 'CENTRAL', problem: 'CONTENT_CHANGED' },
          ],
          problemsTruncated: false,
        },
      }),
    });
    expect(find('.consent-export-warning')).toBeTruthy();
    expect(el().textContent).toContain(
      'The entry does not match its original record',
    );
  });

  it('accepts a patient with nothing on record, and says so', () => {
    runWith({
      statusCode: 200,
      data: records({
        consents: { current: [], history: [] },
        proofs: [],
        auditEntries: [],
      }),
    });
    expect(find('.consent-export-empty')).toBeTruthy();
    expect(find('.consent-export-json')).toBeTruthy();
  });

  it('drops the export when another ID is typed', () => {
    runWith({ statusCode: 200, data: records() });
    type('99');
    expect(find('.consent-export-json')).toBeNull();
  });

  it('shows the reason of a refusal', () => {
    runWith({
      statusCode: 5000,
      errorMessage: 'You do not have access to export consent records',
    });
    expect(find('.consent-export-error').textContent).toContain(
      'You do not have access',
    );
    expect(find('.consent-export-json')).toBeNull();
  });
});

describe('Consent export workbook', () => {
  function reopen(data: ConsentExport) {
    const bytes = XLSX.write(exportWorkbook(data), {
      type: 'array',
      bookType: 'xlsx',
    });
    return XLSX.read(bytes, { type: 'array' });
  }

  it('holds every section, with IDs and hashes in full', () => {
    const book = reopen(records());
    expect(book.SheetNames).toEqual([
      'Summary',
      'Current consents',
      'Consent history',
      'Proofs',
      'Audit entries',
    ]);
    const [history] = XLSX.utils.sheet_to_json<any>(
      book.Sheets['Consent history'],
    );
    expect(history['Consent ID']).toBe('26122900001');
    expect(history['Purposes']).toBe('P-REG: GRANTED (current); P-REM: DENIED');
    const [entry] = XLSX.utils.sheet_to_json<any>(book.Sheets['Audit entries']);
    expect(entry['Entry ID']).toBe(8812);
    expect(entry['Previous hash']).toBe('a3f1');
    expect(entry['Entry hash']).toBe('7bc2');
  });

  it('keeps text that looks like a formula as text', () => {
    const sheet = reopen(records()).Sheets['Consent history'];
    const found = Object.keys(sheet)
      .filter((ref) => !ref.startsWith('!'))
      .map((ref) => sheet[ref])
      .find((c) => c.v === '=1+1');
    expect(found.t).toBe('s');
    expect(found.f).toBeUndefined();
  });

  it('lists problems and cuts text too long for a cell', () => {
    const data = records();
    data.auditEntries[0].purpose = 'x'.repeat(40000);
    data.integrity = {
      ...data.integrity,
      intact: false,
      problems: [
        { entryId: 8812, chain: 'CENTRAL', problem: 'CONTENT_CHANGED' },
      ],
    };
    const book = reopen(data);
    const [problem] = XLSX.utils.sheet_to_json<any>(book.Sheets['Problems']);
    expect(problem['Problem']).toBe(
      'The entry does not match its original record',
    );
    const [entry] = XLSX.utils.sheet_to_json<any>(book.Sheets['Audit entries']);
    expect(entry['Purpose'].length).toBe(32767);
    expect(entry['Purpose']).toContain('see the JSON file');
  });

  it('names the file by patient and time', () => {
    expect(exportFileName(records(), 'json')).toBe(
      'consent-records-123456-2026-12-29-10-20-05.json',
    );
  });
});
