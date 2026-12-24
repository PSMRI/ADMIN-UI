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
import { of, throwError } from 'rxjs';
import { MaterialModule } from 'src/app/core/material.module';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { ConsentPurposeService } from '../services/consent-purpose.service';
import {
  ConsentRightsService,
  RightsRequestDetail,
  RightsRequestSummary,
} from '../services/consent-rights.service';
import { ConsentRequestsComponent } from './consent-requests.component';

function summary(extra: Partial<RightsRequestSummary> = {}): RightsRequestSummary {
  return {
    referenceNo: 'RR26122312345',
    requestType: 'WITHDRAWAL_REVIEW',
    channel: 'SYSTEM',
    beneficiaryRegId: 10704579,
    consentId: 'C-1',
    purposeCodes: ['P-REM'],
    serviceLine: 'MMU',
    status: 'OPEN',
    decision: null,
    raisedAt: '2026-12-23T05:00:00Z',
    dueAt: '2027-01-22T05:00:00Z',
    overdue: false,
    ...extra,
  };
}

function detail(extra: Partial<RightsRequestDetail> = {}): RightsRequestDetail {
  return {
    ...summary(),
    beneficiaryName: 'Asha Devi',
    requestedBy: null,
    remarks: 'Patient asked on the portal',
    legalReason: null,
    decisionNote: null,
    decidedBy: null,
    decidedAt: null,
    completionNote: null,
    completedBy: null,
    completedAt: null,
    ...extra,
  };
}

function page(items: RightsRequestSummary[], total = items.length) {
  return { statusCode: 200, data: { items, page: 0, size: 20, total } };
}

describe('ConsentRequestsComponent', () => {
  let fixture: ComponentFixture<ConsentRequestsComponent>;
  let component: ConsentRequestsComponent;
  let rights: jasmine.SpyObj<ConsentRightsService>;
  let purposes: jasmine.SpyObj<ConsentPurposeService>;
  let dialogs: jasmine.SpyObj<ConfirmationDialogsService>;
  let session: jasmine.SpyObj<SessionStorageService>;

  function create() {
    fixture = TestBed.createComponent(ConsentRequestsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function refresh() {
    fixture.detectChanges();
  }

  function openRequest(d: RightsRequestDetail = detail()) {
    rights.get.and.returnValue(of({ statusCode: 200, data: d }));
    (el().querySelector('.consent-requests-open') as HTMLButtonElement).click();
    refresh();
  }

  beforeEach(() => {
    rights = jasmine.createSpyObj('ConsentRightsService', ['list', 'get', 'decide', 'complete']);
    purposes = jasmine.createSpyObj('ConsentPurposeService', ['getPurposes']);
    dialogs = jasmine.createSpyObj('ConfirmationDialogsService', ['confirm', 'alert']);
    session = jasmine.createSpyObj('SessionStorageService', ['getItem']);
    session.getItem.and.callFake((key: string) => (key === 'service_providerID' ? '7' : null));
    rights.list.and.returnValue(of(page([summary(), summary({ referenceNo: 'RR26122300002', overdue: true })], 2)));
    purposes.getPurposes.and.returnValue(
      of({ statusCode: 200, data: [{ purposeCode: 'P-REM', name: 'SMS reminders' }] }),
    );
    dialogs.confirm.and.returnValue(of(true));

    TestBed.configureTestingModule({
      declarations: [ConsentRequestsComponent],
      imports: [MaterialModule, FormsModule, NoopAnimationsModule],
      providers: [
        { provide: ConsentRightsService, useValue: rights },
        { provide: ConsentPurposeService, useValue: purposes },
        { provide: ConfirmationDialogsService, useValue: dialogs },
        { provide: SessionStorageService, useValue: session },
      ],
    });
  });

  describe('queue', () => {
    it('opens on the first page of open requests of the service provider', () => {
      create();
      expect(rights.list).toHaveBeenCalledWith(7, { status: 'OPEN', page: 0, size: 20 });
      const text = el().textContent as string;
      expect(text).toContain('RR26122312345');
      expect(text).toContain('Withdrawal review');
      expect(text).toContain('Consent withdrawn');
      expect(text).toContain('SMS reminders (P-REM)');
      expect(text).toContain('10704579');
      expect(el().querySelectorAll('tr.mat-mdc-row, tr.mat-row').length).toBe(2);
    });

    it('marks overdue requests and counts them', () => {
      create();
      expect(el().querySelectorAll('.cr-row-overdue').length).toBe(1);
      expect(el().querySelectorAll('.cr-chip-overdue').length).toBe(1);
      expect(component.overdueCount).toBe(1);
    });

    it('says "All data" when a request names no purpose, and shows unknown codes as they are', () => {
      create();
      expect(component.purposesOf([])).toBe('All data');
      expect(component.purposesOf(['P-XYZ'])).toBe('P-XYZ');
    });

    it('still lists the requests when purpose names cannot be loaded', () => {
      purposes.getPurposes.and.returnValue(throwError(() => ({})));
      create();
      expect(el().textContent).toContain('P-REM');
      expect(component.loadFailed).toBeFalse();
    });

    it('goes back to the first page when the status changes; All sends no status', () => {
      create();
      component.page = 2;
      component.status = null;
      component.applyFilters();
      expect(rights.list).toHaveBeenCalledWith(7, { status: null, page: 0, size: 20 });
    });

    it('has no type filter', () => {
      create();
      expect(el().querySelectorAll('.cr-toolbar mat-select').length).toBe(1);
      expect(el().querySelector('.consent-requests-status')).not.toBeNull();
    });

    it('loads the page and size chosen', () => {
      create();
      component.onPage({ pageIndex: 1, pageSize: 50, length: 70 });
      expect(rights.list).toHaveBeenCalledWith(7, { status: 'OPEN', page: 1, size: 50 });
    });

    it('says when there are no requests', () => {
      rights.list.and.returnValue(of(page([])));
      create();
      expect(el().querySelector('.cr-empty')?.textContent).toContain('No open requests');
    });

    it('offers a retry when the queue cannot be loaded', () => {
      rights.list.and.returnValue(of({ statusCode: 5000, errorMessage: 'You are not allowed to review consent requests' }));
      create();
      expect(component.loadFailed).toBeTrue();
      rights.list.and.returnValue(of(page([summary()])));
      (el().querySelector('.consent-requests-retry') as HTMLButtonElement).click();
      refresh();
      expect(component.loadFailed).toBeFalse();
      expect(component.items.length).toBe(1);
    });
  });

  describe('one request', () => {
    it('shows the request in full', () => {
      create();
      openRequest();
      expect(rights.get).toHaveBeenCalledWith(7, 'RR26122312345');
      const text = el().textContent as string;
      expect(text).toContain('Asha Devi');
      expect(text).toContain('Patient asked on the portal');
      expect(el().querySelector('.consent-requests-decide')).not.toBeNull();
      expect(el().querySelector('.consent-requests-complete')).toBeNull();
    });

    it('offers a retry when the request cannot be loaded', () => {
      create();
      rights.get.and.returnValue(throwError(() => ({})));
      (el().querySelector('.consent-requests-open') as HTMLButtonElement).click();
      refresh();
      expect(component.detailFailed).toBeTrue();
      expect(el().querySelector('.consent-requests-detail-retry')).not.toBeNull();
    });

    it('goes back to a reloaded queue', () => {
      create();
      openRequest();
      rights.list.calls.reset();
      (el().querySelector('.consent-requests-back') as HTMLButtonElement).click();
      refresh();
      expect(component.openReference).toBeNull();
      expect(rights.list).toHaveBeenCalled();
    });

    it('needs a legal reason to keep the data, then closes the request', () => {
      create();
      openRequest();
      component.decision = 'KEEP';
      expect(component.canSaveDecision).toBeFalse();
      expect(component.legalReasonError).toContain('legal reason');
      component.legalReason = 'Court order 12/2026';
      component.decisionNote = 'Checked with legal';
      expect(component.canSaveDecision).toBeTrue();
      rights.decide.and.returnValue(
        of({ statusCode: 200, data: detail({ status: 'CLOSED', decision: 'KEEP', legalReason: 'Court order 12/2026', decidedAt: '2026-12-23T06:00:00Z' }) }),
      );
      component.saveDecision();
      refresh();
      expect(rights.decide).toHaveBeenCalledWith(7, 'RR26122312345', {
        decision: 'KEEP',
        legalReason: 'Court order 12/2026',
        note: 'Checked with legal',
      });
      expect(component.selected?.status).toBe('CLOSED');
      expect(el().querySelector('.consent-requests-decide')).toBeNull();
      expect(el().querySelector('.consent-requests-complete')).toBeNull();
      expect(el().textContent).toContain('Court order 12/2026');
      expect(dialogs.alert).toHaveBeenCalledWith('Decision saved; the request is closed', 'success');
    });

    it('anonymises or deletes, then marks it done with a note', () => {
      create();
      openRequest(detail({ requestType: 'ERASURE', channel: 'PORTAL' }));
      expect(el().textContent).toContain('Patient, on the consent portal');
      component.decision = 'DELETE';
      component.legalReason = 'left over from KEEP';
      expect(component.canSaveDecision).toBeTrue();
      rights.decide.and.returnValue(of({ statusCode: 200, data: detail({ status: 'ACTION_PENDING', decision: 'DELETE' }) }));
      component.saveDecision();
      refresh();
      expect(rights.decide.calls.mostRecent().args[2]).toEqual({ decision: 'DELETE', legalReason: undefined, note: '' });
      expect(el().querySelector('.consent-requests-decide')).toBeNull();
      expect(el().querySelector('.consent-requests-complete')).not.toBeNull();
      expect(el().textContent).toContain('Once the data is deleted');

      expect(component.canSaveCompletion).toBeFalse();
      component.completionNote = 'Deleted SMS reminder data';
      rights.complete.and.returnValue(
        of({ statusCode: 200, data: detail({ status: 'CLOSED', decision: 'DELETE', completionNote: 'Deleted SMS reminder data', completedAt: '2026-12-24T06:00:00Z' }) }),
      );
      component.saveCompletion();
      refresh();
      expect(rights.complete).toHaveBeenCalledWith(7, 'RR26122312345', 'Deleted SMS reminder data');
      expect(component.selected?.status).toBe('CLOSED');
      expect(el().querySelector('.consent-requests-complete')).toBeNull();
      expect(el().textContent).toContain('Deleted SMS reminder data');
    });

    it('sends nothing when the confirmation is cancelled', () => {
      create();
      openRequest();
      dialogs.confirm.and.returnValue(of(false));
      component.decision = 'ANONYMISE';
      component.saveDecision();
      expect(rights.decide).not.toHaveBeenCalled();
    });

    it('shows a refusal and reloads the request, which someone else may have decided', () => {
      create();
      openRequest();
      component.decision = 'ANONYMISE';
      rights.decide.and.returnValue(of({ statusCode: 5000, errorMessage: 'This request is already decided' }));
      rights.get.and.returnValue(of({ statusCode: 200, data: detail({ status: 'ACTION_PENDING', decision: 'DELETE' }) }));
      component.saveDecision();
      refresh();
      expect(dialogs.alert).toHaveBeenCalledWith('This request is already decided', 'error');
      expect(rights.get).toHaveBeenCalledTimes(2);
      expect(component.selected?.status).toBe('ACTION_PENDING');
      expect(component.busy).toBeFalse();
    });

    it('limits the legal reason and the notes to what the server accepts', () => {
      create();
      openRequest();
      component.decision = 'KEEP';
      component.legalReason = 'x'.repeat(501);
      expect(component.legalReasonError).toContain('500');
      component.legalReason = 'ok';
      component.decisionNote = 'x'.repeat(1001);
      expect(component.canSaveDecision).toBeFalse();
    });

    it('shows a closed request without forms', () => {
      create();
      openRequest(detail({ status: 'CLOSED', decision: 'KEEP', legalReason: 'Audit hold' }));
      expect(el().querySelector('.consent-requests-decide')).toBeNull();
      expect(el().querySelector('.consent-requests-complete')).toBeNull();
      expect(el().textContent).toContain('Audit hold');
    });
  });
});
