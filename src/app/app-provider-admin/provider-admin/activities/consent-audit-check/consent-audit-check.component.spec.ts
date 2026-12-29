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
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { SessionStorageService } from 'Common-UI/src/registrar/services/session-storage.service';
import { Subject, throwError } from 'rxjs';
import { MaterialModule } from 'src/app/core/material.module';
import { ConsentAuditService } from '../services/consent-audit.service';
import { AuditIntegrityResultComponent } from './audit-integrity-result.component';
import { ConsentAuditCheckComponent } from './consent-audit-check.component';

describe('ConsentAuditCheckComponent', () => {
  let fixture: ComponentFixture<ConsentAuditCheckComponent>;
  let audit: { checking: boolean; checkIntegrity: jasmine.Spy };
  let response: Subject<any>;

  const el = (): HTMLElement => fixture.nativeElement;
  const text = () => (el().textContent || '').replace(/\s+/g, ' ');
  const button = () =>
    el().querySelector('.consent-audit-run') as HTMLButtonElement;

  function create() {
    fixture = TestBed.createComponent(ConsentAuditCheckComponent);
    fixture.detectChanges();
  }

  function answer(res: any) {
    button().click();
    response.next(res);
    fixture.detectChanges();
  }

  beforeEach(() => {
    response = new Subject();
    audit = {
      checking: false,
      checkIntegrity: jasmine.createSpy().and.returnValue(response),
    };
    TestBed.configureTestingModule({
      declarations: [ConsentAuditCheckComponent, AuditIntegrityResultComponent],
      imports: [MaterialModule, NoopAnimationsModule],
      providers: [
        { provide: ConsentAuditService, useValue: audit },
        { provide: SessionStorageService, useValue: { getItem: () => '7' } },
      ],
    });
  });

  it('checks only on a click, once, showing that it runs', () => {
    create();
    expect(audit.checkIntegrity).not.toHaveBeenCalled();
    button().click();
    fixture.detectChanges();
    expect(el().querySelector('.consent-audit-running')).toBeTruthy();
    expect(button().disabled).toBeTrue();
    fixture.componentInstance.run();
    expect(audit.checkIntegrity).toHaveBeenCalledOnceWith(7);
  });

  it('waits for a check started before the screen was left', () => {
    audit.checking = true;
    create();
    expect(audit.checkIntegrity).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.running).toBeTrue();
  });

  it('shows an intact log in green with what was checked', () => {
    create();
    answer({
      statusCode: 200,
      data: {
        intact: true,
        entriesChecked: 125430,
        chainsChecked: 3,
        checkedAt: '2026-12-29T10:15:31.204Z',
        problems: [],
        problemsTruncated: false,
      },
    });
    expect(el().querySelector('.ca-banner-ok')?.textContent).toContain(
      'Audit log intact',
    );
    expect(text()).toContain('125,430 entries in 3 chains checked on');
    expect(el().querySelector('table')).toBeNull();
    expect(button().disabled).toBeFalse();
  });

  it('groups the problems in plain language and says when there are more', () => {
    create();
    answer({
      statusCode: 200,
      data: {
        intact: false,
        entriesChecked: 10,
        chainsChecked: 1,
        checkedAt: '2026-12-29T10:15:31.204Z',
        problems: [
          { entryId: 8812, chain: 'CENTRAL', problem: 'CONTENT_CHANGED' },
          { entryId: 8813, chain: 'CENTRAL', problem: 'CONTENT_CHANGED' },
          { entryId: 8814, chain: 'CENTRAL', problem: 'CONTENT_CHANGED' },
          { entryId: 8820, chain: 'CENTRAL', problem: 'CONTENT_CHANGED' },
          { entryId: 12, chain: 'VAN:4', problem: 'PREDECESSOR_MISSING' },
        ],
        problemsTruncated: true,
      },
    });
    expect(el().querySelector('.ca-banner-error')?.textContent).toContain(
      'Problems found',
    );
    const rows = Array.from(el().querySelectorAll('tr[mat-row]')).map((r) =>
      Array.from(r.querySelectorAll('td')).map((c) => c.textContent?.trim()),
    );
    expect(rows).toEqual([
      [
        'The entry does not match its original record',
        'Central',
        '4',
        '8812–8814, 8820',
      ],
      ['An earlier entry was removed or rewritten', 'Van 4', '1', '12'],
    ]);
    expect(text()).toContain(
      'More than 100 problems; only the first 100 are counted here',
    );
  });

  it('shows the reason of a refusal and lets the user retry', () => {
    create();
    answer({
      statusCode: 5000,
      errorMessage: 'Consent service unavailable, try again',
    });
    expect(el().querySelector('.consent-audit-error')?.textContent).toBe(
      'Consent service unavailable, try again',
    );
    expect(button().disabled).toBeFalse();
  });

  it('survives a failed call without a body', () => {
    create();
    audit.checkIntegrity.and.returnValue(throwError(() => null));
    button().click();
    fixture.detectChanges();
    expect(text()).toContain('The audit log could not be checked');
  });
});
