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
import { SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { MaterialModule } from 'src/app/core/material.module';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import {
  ConsentPurpose,
  ConsentPurposeService,
} from '../services/consent-purpose.service';
import {
  ConsentPurposesComponent,
  emptyForm,
  formOf,
  GENERIC_ERROR,
  hasInput,
  MAX_PURPOSE_ROWS,
  PurposeForm,
  purposeRowErrors,
  rulesChanged,
  translationError,
  toFields,
  withProject,
} from './consent-purposes.component';

function care(): ConsentPurpose {
  return {
    purposeCode: 'P-CARE',
    version: 1,
    name: 'Treatment and care',
    description: 'Use of your health data to treat you',
    legalBasis: 'CONSENT',
    isMandatory: true,
    isWithdrawable: false,
    isActive: true,
    serviceLines: [{ serviceID: 4, serviceName: 'TM' }],
    createdBy: 'admin',
  };
}

/** Optional fields left out, as the server does when they are empty. */
function tele(): ConsentPurpose {
  return {
    purposeCode: 'P-TELE',
    version: 2,
    name: 'Teleconsultation',
    isMandatory: false,
    isWithdrawable: true,
    validityDays: 365,
    isActive: false,
    serviceLines: [{ serviceID: 4, serviceName: 'TM' }],
  };
}

function valid(code = 'P-NCD'): PurposeForm {
  return {
    purposeCode: code,
    name: 'NCD screening',
    description: '',
    legalBasis: '',
    isMandatory: false,
    isWithdrawable: true,
    validityDays: '',
  };
}

const ok = (data: any) => ({ statusCode: 200, data, errorMessage: 'Success' });
const refused = (errorMessage: string) => ({
  statusCode: 5000,
  errorMessage,
  status: 'Failure',
});

describe('consent purpose rules', () => {
  it('accepts a complete purpose', () => {
    expect(purposeRowErrors(valid())).toEqual({});
    expect(purposeRowErrors({ ...valid(), validityDays: ' 30 ' })).toEqual({});
  });

  it('checks every field', () => {
    expect(purposeRowErrors(emptyForm())).toEqual({
      purposeCode: 'Enter a code',
      name: 'Enter a name',
      isMandatory: 'Choose yes or no',
      isWithdrawable: 'Choose yes or no',
    });
    const bad = purposeRowErrors({
      ...valid('P NCD'),
      name: 'x'.repeat(201),
      legalBasis: 'y'.repeat(101),
      validityDays: '0',
    });
    expect(bad.purposeCode).toContain('1–20');
    expect(bad.name).toBe('At most 200 characters');
    expect(bad.legalBasis).toBe('At most 100 characters');
    expect(bad.validityDays).toContain('whole number above 0');
    expect(
      purposeRowErrors({ ...valid('A'.repeat(21)) }).purposeCode,
    ).toBeTruthy();
    expect(
      purposeRowErrors({ ...valid(), validityDays: '1.5' }).validityDays,
    ).toBeTruthy();
    expect(purposeRowErrors({ ...valid('a_b.c:d-1') })).toEqual({});
  });

  it('builds a trimmed request without empty optional fields', () => {
    expect(toFields({ ...valid(' P-NCD '), name: ' NCD ' }, [2, 4])).toEqual({
      purposeCode: 'P-NCD',
      name: 'NCD',
      isMandatory: false,
      isWithdrawable: true,
      serviceIDs: [2, 4],
    });
    expect(
      toFields(
        {
          ...valid(),
          description: ' Shown ',
          legalBasis: 'CONSENT',
          validityDays: '365',
          isMandatory: true,
          isWithdrawable: false,
        },
        [2, 4],
      ),
    ).toEqual({
      purposeCode: 'P-NCD',
      name: 'NCD screening',
      description: 'Shown',
      legalBasis: 'CONSENT',
      validityDays: 365,
      isMandatory: true,
      isWithdrawable: false,
      serviceIDs: [2, 4],
    });
  });

  it('fills the edit form from a listed purpose', () => {
    expect(formOf(tele())).toEqual({
      purposeCode: 'P-TELE',
      name: 'Teleconsultation',
      description: '',
      legalBasis: '',
      isMandatory: false,
      isWithdrawable: true,
      validityDays: '365',
    });
    expect(formOf({ ...care(), name: '' })).toEqual(
      jasmine.objectContaining({ name: '', validityDays: '' }),
    );
  });

  it('notices any input in a row', () => {
    expect(hasInput(emptyForm())).toBeFalse();
    expect(hasInput({ ...emptyForm(), name: 'x' })).toBeTrue();
    expect(hasInput({ ...emptyForm(), isMandatory: false })).toBeTrue();
    expect(hasInput({ ...emptyForm(), isWithdrawable: true })).toBeTrue();
  });

  it('knows which changes create a version', () => {
    const base = formOf(tele());
    expect(
      rulesChanged(base, { ...base, name: 'Teleconsultation ' }),
    ).toBeFalse();
    for (const change of [
      { name: 'Tele' },
      { description: 'd' },
      { legalBasis: 'l' },
      { isMandatory: true },
      { isWithdrawable: false },
      { validityDays: '30' },
    ]) {
      expect(rulesChanged(base, { ...base, ...change })).toBeTrue();
    }
  });

  it('maps a purpose to the open project (sent as serviceIDs)', () => {
    expect(withProject([], 3)).toEqual([3]);
    expect(withProject([4], 3)).toEqual([4, 3]);
    expect(withProject([3, 4], 3)).toEqual([3, 4]);
    expect(withProject([4], null)).toEqual([4]);
  });
});

describe('ConsentPurposesComponent', () => {
  let fixture: ComponentFixture<ConsentPurposesComponent>;
  let component: ConsentPurposesComponent;
  let service: jasmine.SpyObj<ConsentPurposeService>;
  let dialogs: jasmine.SpyObj<ConfirmationDialogsService>;

  function create(purposes: ConsentPurpose[] = [care(), tele()]) {
    service.getPurposes.and.returnValue(of(ok(purposes)));
    fixture = TestBed.createComponent(ConsentPurposesComponent);
    component = fixture.componentInstance;
    component.userName = 'padmin1';
    component.projectId = 3;
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function toggleEvent(checked: boolean) {
    return {
      checked,
      source: { checked },
    } as unknown as MatSlideToggleChange;
  }

  beforeEach(() => {
    service = jasmine.createSpyObj('ConsentPurposeService', [
      'getPurposes',
      'savePurposes',
      'updatePurpose',
      'activatePurpose',
      'getTranslations',
      'saveTranslations',
    ]);
    dialogs = jasmine.createSpyObj('ConfirmationDialogsService', [
      'alert',
      'confirm',
    ]);
    TestBed.configureTestingModule({
      declarations: [ConsentPurposesComponent],
      imports: [MaterialModule, FormsModule, NoopAnimationsModule],
      providers: [
        { provide: ConsentPurposeService, useValue: service },
        { provide: ConfirmationDialogsService, useValue: dialogs },
      ],
    });
  });

  describe('list (US1)', () => {
    it("shows the project's purposes in the server order", () => {
      create();
      expect(service.getPurposes).toHaveBeenCalledWith(3);
      expect(component.dataSource.data.map((p) => p.purposeCode)).toEqual([
        'P-CARE',
        'P-TELE',
      ]);
      const text = el().textContent as string;
      expect(text).toContain('patients of this project');
      expect(text).toContain('Treatment and care');
      expect(text).toContain('No expiry');
      expect(text).toContain('365');
      expect(el().querySelectorAll('.consent-purposes-active').length).toBe(2);
      expect(component.dirty).toBeFalse();
    });

    it('counts active and mandatory purposes in the header', () => {
      create();
      expect(component.activeCount).toBe(
        component.purposes.filter((p) => p.isActive).length,
      );
      expect(component.mandatoryCount).toBe(
        component.purposes.filter((p) => p.isMandatory).length,
      );
      const stats = el().querySelectorAll('.cp-stat-value');
      expect(stats.length).toBe(3);
      expect(stats[0].textContent?.trim()).toBe('2');
    });

    it('reloads when another project is opened', () => {
      create();
      component.projectId = 7;
      component.ngOnChanges({
        projectId: new SimpleChange(3, 7, false),
      });
      expect(service.getPurposes).toHaveBeenCalledWith(7);
      component.ngOnChanges({});
      expect(service.getPurposes).toHaveBeenCalledTimes(2);
    });

    it('searches code and name', () => {
      create();
      component.searchText = 'tele';
      component.applySearch();
      expect(component.dataSource.data.map((p) => p.purposeCode)).toEqual([
        'P-TELE',
      ]);
      component.searchText = 'p-';
      component.applySearch();
      expect(component.dataSource.data.length).toBe(2);
      component.searchText = 'zzz';
      component.applySearch();
      fixture.detectChanges();
      expect(el().textContent).toContain('No Records Found');
    });

    it('shows the empty state', () => {
      create([]);
      expect(el().textContent).toContain('No consent purposes yet');
    });

    it('treats missing data as empty', () => {
      service.getPurposes.and.returnValue(of(ok(null)));
      fixture = TestBed.createComponent(ConsentPurposesComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      expect(service.getPurposes).toHaveBeenCalledWith(null);
      expect(component.purposes).toEqual([]);
      component.purposes = [{ ...care(), name: undefined as never }];
      component.searchText = 'treatment';
      component.applySearch();
      expect(component.dataSource.data.length).toBe(0);
    });

    it('shows the server message on a refused load and can try again', () => {
      service.getPurposes.and.returnValue(of(refused('Not allowed')));
      fixture = TestBed.createComponent(ConsentPurposesComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      expect(component.loadFailed).toBeTrue();
      expect(dialogs.alert).toHaveBeenCalledWith('Not allowed', 'error');
      expect(el().textContent).toContain('could not be loaded');
      service.getPurposes.and.returnValue(of(ok([care()])));
      (
        el().querySelector('.consent-purposes-retry') as HTMLButtonElement
      ).click();
      expect(component.loadFailed).toBeFalse();
      expect(component.purposes.length).toBe(1);
    });

    it('leaves a session failure to the interceptor', () => {
      service.getPurposes.and.returnValue(of({ statusCode: 5002 }));
      fixture = TestBed.createComponent(ConsentPurposesComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      expect(component.loadFailed).toBeTrue();
      expect(dialogs.alert).not.toHaveBeenCalled();
    });

    it('shows a generic message for other server errors and none for HTTP errors', () => {
      service.getPurposes.and.returnValue(
        of({ statusCode: 5005, errorMessage: 'NPE' }),
      );
      fixture = TestBed.createComponent(ConsentPurposesComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      expect(dialogs.alert).toHaveBeenCalledWith(GENERIC_ERROR, 'error');
      dialogs.alert.calls.reset();
      service.getPurposes.and.returnValue(throwError(() => ({ status: 500 })));
      component.loadPurposes();
      expect(component.loadFailed).toBeTrue();
      expect(dialogs.alert).not.toHaveBeenCalled();
    });

    it('blocks saving without a project', () => {
      create();
      component.projectId = null;
      component.startAdd();
      fixture.detectChanges();
      expect(component.noProject).toBeTrue();
      expect(el().textContent).toContain('Open a project first');
      const save = el().querySelector(
        '.consent-purposes-save',
      ) as HTMLButtonElement;
      expect(save.disabled).toBeTrue();
      component.rows = [valid()];
      component.saveAdd();
      expect(service.savePurposes).not.toHaveBeenCalled();
    });
  });

  describe('add (US2)', () => {
    beforeEach(() => {
      create();
      component.startAdd();
      fixture.detectChanges();
    });

    it('starts with one empty row and grows to at most 100', () => {
      expect(component.view).toBe('add');
      expect(component.rows.length).toBe(1);
      expect(el().querySelector('.consent-purposes-remove')).toBeNull();
      component.addRow();
      fixture.detectChanges();
      expect(el().querySelectorAll('.consent-purposes-remove').length).toBe(2);
      component.removeRow(0);
      component.removeRow(0);
      expect(component.rows.length).toBe(1);
      for (let i = 1; i < MAX_PURPOSE_ROWS + 5; i++) {
        component.addRow();
      }
      fixture.detectChanges();
      expect(component.rows.length).toBe(MAX_PURPOSE_ROWS);
      expect(el().textContent).toContain('At most 100 purposes');
      expect(
        (el().querySelector('.consent-purposes-add-row') as HTMLButtonElement)
          .disabled,
      ).toBeTrue();
    });

    it('shows field errors after Save and sends nothing', () => {
      expect(el().querySelector('.consent-purposes-error')).toBeNull();
      component.saveAdd();
      fixture.detectChanges();
      expect(service.savePurposes).not.toHaveBeenCalled();
      expect(el().textContent).toContain('Enter a code');
      expect(el().textContent).toContain('Choose yes or no');
    });

    it('marks a code entered twice', () => {
      component.rows = [valid(), valid(' P-NCD '), valid('P-TELE')];
      const errors = component.rowErrors;
      expect(errors[0].purposeCode).toBe('This code is entered more than once');
      expect(errors[1].purposeCode).toBe('This code is entered more than once');
      expect(errors[2]).toEqual({});
      component.saveAdd();
      expect(service.savePurposes).not.toHaveBeenCalled();
    });

    it('saves all rows mapped to the project and returns to the reloaded list', () => {
      component.rows = [valid(), { ...valid('P-TELE'), validityDays: '30' }];
      service.savePurposes.and.returnValue(of(ok([])));
      component.saveAdd();
      expect(service.savePurposes).toHaveBeenCalledWith([
        { ...toFields(valid(), [3]), serviceIDs: [3], createdBy: 'padmin1' },
        {
          ...toFields(valid('P-TELE'), [3]),
          validityDays: 30,
          createdBy: 'padmin1',
        },
      ]);
      expect(dialogs.alert).toHaveBeenCalledWith(
        '2 consent purposes saved',
        'success',
      );
      expect(component.view).toBe('list');
      expect(component.rows).toEqual([]);
      expect(service.getPurposes).toHaveBeenCalledTimes(2);
    });

    it('says one purpose was saved', () => {
      component.rows = [valid()];
      service.savePurposes.and.returnValue(of(ok([])));
      component.saveAdd();
      expect(dialogs.alert).toHaveBeenCalledWith(
        'Consent purpose saved',
        'success',
      );
    });

    it('shows a refusal word for word and keeps the rows', () => {
      component.rows = [valid()];
      service.savePurposes.and.returnValue(
        of(refused('Purpose code already exists: P-NCD')),
      );
      component.saveAdd();
      expect(dialogs.alert).toHaveBeenCalledWith(
        'Purpose code already exists: P-NCD',
        'error',
      );
      expect(component.view).toBe('add');
      expect(component.rows.length).toBe(1);
      expect(component.saving).toBeFalse();
    });

    it('clears the saving state on an HTTP error', () => {
      component.rows = [valid()];
      service.savePurposes.and.returnValue(throwError(() => ({ status: 500 })));
      component.saveAdd();
      expect(component.saving).toBeFalse();
      expect(component.view).toBe('add');
    });

    it('does not send twice while saving', () => {
      component.rows = [valid()];
      component.saving = true;
      component.saveAdd();
      expect(service.savePurposes).not.toHaveBeenCalled();
    });

    it('closes at once when nothing was typed', () => {
      component.cancel();
      expect(dialogs.confirm).not.toHaveBeenCalled();
      expect(component.view).toBe('list');
    });

    it('asks before discarding typed rows', () => {
      component.rows[0].name = 'NCD';
      expect(component.dirty).toBeTrue();
      dialogs.confirm.and.returnValue(of(false));
      component.cancel();
      expect(component.view).toBe('add');
      dialogs.confirm.and.returnValue(of(true));
      component.cancel();
      expect(component.view).toBe('list');
      expect(component.dirty).toBeFalse();
    });
  });

  describe('edit (US3)', () => {
    beforeEach(() => {
      create();
      component.startEdit(component.purposes[1]);
      fixture.detectChanges();
    });

    it('opens the purpose with the code read-only and Save disabled', () => {
      expect(component.view).toBe('edit');
      const code = el().querySelector(
        '.consent-purposes-code',
      ) as HTMLInputElement;
      expect(code.readOnly).toBeTrue();
      expect(component.editChanged).toBeFalse();
      expect(component.dirty).toBeFalse();
      expect(
        (el().querySelector('.consent-purposes-save') as HTMLButtonElement)
          .disabled,
      ).toBeTrue();
      expect(el().textContent).toContain('version 2');
    });

    it('warns that a wording change creates a version and sends the loaded version', () => {
      (component.editForm as PurposeForm).name =
        'Teleconsultation and follow-up';
      fixture.detectChanges();
      expect(component.createsVersion).toBeTrue();
      expect(el().textContent).toContain('Saving creates version 3');
      service.updatePurpose.and.returnValue(of(ok({ ...tele(), version: 3 })));
      component.saveEdit();
      expect(service.updatePurpose).toHaveBeenCalledWith({
        purposeCode: 'P-TELE',
        name: 'Teleconsultation and follow-up',
        isMandatory: false,
        isWithdrawable: true,
        validityDays: 365,
        serviceIDs: [4, 3],
        version: 2,
        modifiedBy: 'padmin1',
      });
      expect(dialogs.alert).toHaveBeenCalledWith(
        'Consent purpose saved, version 3',
        'success',
      );
      expect(component.view).toBe('list');
    });

    it('keeps the existing mapping when the purpose has none', () => {
      component.startEdit({ ...tele(), serviceLines: undefined as never });
      (component.editForm as PurposeForm).isMandatory = true;
      service.updatePurpose.and.returnValue(of(ok(null)));
      component.saveEdit();
      expect(service.updatePurpose).toHaveBeenCalledWith(
        jasmine.objectContaining({ serviceIDs: [3] }),
      );
      expect(dialogs.alert).toHaveBeenCalledWith(
        'Consent purpose saved, version 2',
        'success',
      );
    });

    it('blocks an invalid edit', () => {
      (component.editForm as PurposeForm).name = ' ';
      component.saveEdit();
      fixture.detectChanges();
      expect(service.updatePurpose).not.toHaveBeenCalled();
      expect(el().textContent).toContain('Enter a name');
    });

    it('does nothing when unchanged', () => {
      component.saveEdit();
      expect(service.updatePurpose).not.toHaveBeenCalled();
    });

    it('shows a stale-version refusal word for word', () => {
      (component.editForm as PurposeForm).validityDays = '';
      const message =
        'Purpose P-TELE was changed by someone else (now version 3); reload it and try again';
      service.updatePurpose.and.returnValue(of(refused(message)));
      component.saveEdit();
      expect(dialogs.alert).toHaveBeenCalledWith(message, 'error');
      expect(component.view).toBe('edit');
      expect(component.saving).toBeFalse();
    });

    it('clears the saving state on an HTTP error', () => {
      (component.editForm as PurposeForm).isMandatory = true;
      service.updatePurpose.and.returnValue(
        throwError(() => ({ status: 500 })),
      );
      component.saveEdit();
      expect(component.saving).toBeFalse();
    });

    it('asks before discarding an edit', () => {
      (component.editForm as PurposeForm).legalBasis = 'LAW';
      dialogs.confirm.and.returnValue(of(true));
      component.cancel();
      expect(dialogs.confirm).toHaveBeenCalled();
      expect(component.view).toBe('list');
      expect(component.editErrors).toEqual({});
      expect(component.createsVersion).toBeFalse();
    });
  });

  describe('activate / deactivate (US4)', () => {
    beforeEach(() => create());

    it('switches a purpose on without asking', () => {
      const p = component.purposes[1];
      const event = toggleEvent(true);
      service.activatePurpose.and.returnValue(
        of(ok({ ...tele(), isActive: true })),
      );
      component.toggleActive(p, event);
      expect(dialogs.confirm).not.toHaveBeenCalled();
      expect(service.activatePurpose).toHaveBeenCalledWith({
        purposeCode: 'P-TELE',
        active: true,
        modifiedBy: 'padmin1',
      });
      expect(p.isActive).toBeTrue();
      expect(p.version).toBe(2);
      expect(event.source.checked).toBeTrue();
      expect(component.isBusy(p)).toBeFalse();
    });

    it('asks before switching off', () => {
      const p = component.purposes[0];
      const event = toggleEvent(false);
      dialogs.confirm.and.returnValue(of(true));
      service.activatePurpose.and.returnValue(of(ok(null)));
      component.toggleActive(p, event);
      expect(dialogs.confirm).toHaveBeenCalled();
      expect(p.isActive).toBeFalse();
      expect(event.source.checked).toBeFalse();
    });

    it('puts the switch back when the admin cancels', () => {
      const p = component.purposes[0];
      const event = toggleEvent(false);
      dialogs.confirm.and.returnValue(of(false));
      component.toggleActive(p, event);
      expect(service.activatePurpose).not.toHaveBeenCalled();
      expect(event.source.checked).toBeTrue();
    });

    it('puts the switch back when refused or failed', () => {
      const p = component.purposes[1];
      const event = toggleEvent(true);
      service.activatePurpose.and.returnValue(
        of(refused('Purpose P-TELE does not exist')),
      );
      component.toggleActive(p, event);
      expect(dialogs.alert).toHaveBeenCalledWith(
        'Purpose P-TELE does not exist',
        'error',
      );
      expect(event.source.checked).toBeFalse();
      const again = toggleEvent(true);
      service.activatePurpose.and.returnValue(
        throwError(() => ({ status: 500 })),
      );
      component.toggleActive(p, again);
      expect(again.source.checked).toBeFalse();
      expect(component.isBusy(p)).toBeFalse();
    });

    it('ignores a second click while the first is in flight', () => {
      const p = component.purposes[1];
      service.activatePurpose.and.returnValue(of());
      component.toggleActive(p, toggleEvent(true));
      expect(component.isBusy(p)).toBeTrue();
      const second = toggleEvent(true);
      component.toggleActive(p, second);
      expect(service.activatePurpose).toHaveBeenCalledTimes(1);
      expect(second.source.checked).toBeFalse();
    });
  });

  describe('names in each language', () => {
    function row(extra: any = {}) {
      return {
        languageCode: 'hi',
        languageName: 'Hindi',
        name: '',
        description: '',
        savedName: '',
        savedDescription: '',
        ...extra,
      };
    }

    beforeEach(() => {
      create();
      component.languages = ['en', 'hi', 'kn'];
      service.getTranslations.and.returnValue(
        of(ok([{ languageCode: 'hi', name: 'पंजीकरण', description: 'रिकॉर्ड' }, { languageCode: 'ta', name: 'பதிவு' }])),
      );
      component.startTranslations(care());
      fixture.detectChanges();
    });

    it('checks each row', () => {
      expect(translationError(row())).toBeNull();
      expect(translationError(row({ description: 'x' }))).toBe('Enter the name too');
      expect(translationError(row({ savedName: 'पुराना' }))).toContain('cannot be cleared');
      expect(translationError(row({ name: 'x'.repeat(201) }))).toBe('At most 200 characters');
    });

    it('lists the project languages except English, plus other saved ones', () => {
      expect(service.getTranslations).toHaveBeenCalledWith(care().purposeCode);
      expect(component.view).toBe('translations');
      expect(component.translationRows.map((r) => r.languageCode)).toEqual(['hi', 'kn', 'ta']);
      expect(component.translationRows[0].name).toBe('पंजीकरण');
      expect(el().querySelectorAll('.consent-purposes-translation').length).toBe(3);
      expect(component.dirty).toBeFalse();
      expect(component.canSaveTranslations).toBeFalse();
    });

    it('saves only the changed languages, trimmed', () => {
      component.translationRows[1].name = ' ಪ್ರವೇಶ ';
      component.translationRows[1].description = ' ';
      expect(component.dirty).toBeTrue();
      service.saveTranslations.and.returnValue(
        of(ok([{ languageCode: 'hi', name: 'पंजीकरण' }, { languageCode: 'kn', name: 'ಪ್ರವೇಶ' }])),
      );
      component.saveTranslations();
      expect(service.saveTranslations).toHaveBeenCalledWith({
        purposeCode: care().purposeCode,
        createdBy: 'padmin1',
        translations: [{ languageCode: 'kn', name: 'ಪ್ರವೇಶ' }],
      });
      expect(component.translationRows.find((r) => r.languageCode === 'kn')!.savedName).toBe('ಪ್ರವೇಶ');
      expect(component.dirty).toBeFalse();
      expect(dialogs.alert).toHaveBeenCalledWith('Purpose names saved', 'success');
    });

    it('does not save a row with a description but no name', () => {
      component.translationRows[1].description = 'only text';
      expect(component.canSaveTranslations).toBeFalse();
      component.saveTranslations();
      expect(service.saveTranslations).not.toHaveBeenCalled();
    });

    it('shows the server refusal and keeps the edits', () => {
      component.translationRows[1].name = 'x';
      service.saveTranslations.and.returnValue(of(refused('Unknown or inactive language kn')));
      component.saveTranslations();
      expect(dialogs.alert).toHaveBeenCalledWith('Unknown or inactive language kn', 'error');
      expect(component.translationRows[1].name).toBe('x');
      expect(component.saving).toBeFalse();
    });

    it('offers a retry when the names cannot be loaded', () => {
      service.getTranslations.and.returnValue(throwError(() => ({})));
      component.loadTranslations();
      fixture.detectChanges();
      expect(component.translationsFailed).toBeTrue();
      expect(el().querySelector('.consent-purposes-translations-retry')).not.toBeNull();
    });

    it('asks before leaving unsaved names, and goes back to the list', () => {
      component.translationRows[0].name = 'बदला';
      dialogs.confirm.and.returnValue(of(false));
      component.cancel();
      expect(component.view).toBe('translations');
      dialogs.confirm.and.returnValue(of(true));
      component.cancel();
      expect(component.view).toBe('list');
      expect(component.translationRows).toEqual([]);
    });

    it('opens from the translate button in the list', () => {
      component.cancel();
      fixture.detectChanges();
      (el().querySelector('.consent-purposes-translate') as HTMLButtonElement).click();
      expect(component.view).toBe('translations');
    });
  });
});
