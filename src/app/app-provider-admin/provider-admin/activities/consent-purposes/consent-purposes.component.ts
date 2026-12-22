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
  Component,
  Input,
  OnChanges,
  OnInit,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { MatPaginator } from '@angular/material/paginator';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatTableDataSource } from '@angular/material/table';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import {
  ConsentPurpose,
  ConsentPurposeService,
  PurposeFields,
  PurposeTranslation,
} from '../services/consent-purpose.service';
import {
  languageName,
  SOURCE_LANGUAGE_CODE,
  withMandatoryLanguages,
} from '../services/consent-languages';

/** The server saves at most this many purposes in one call. */
export const MAX_PURPOSE_ROWS = 100;
export const CODE_PATTERN = /^[A-Za-z0-9_.:-]{1,20}$/;
export const NAME_MAX_LENGTH = 200;
export const LEGAL_BASIS_MAX_LENGTH = 100;
export const GENERIC_ERROR = 'Something went wrong. Please try again.';

/** One language's name and description of a purpose, as the form holds it. */
export interface TranslationRow {
  languageCode: string;
  languageName: string;
  name: string;
  description: string;
  /** As last saved, to tell what changed. */
  savedName: string;
  savedDescription: string;
}

/** Why a translation row cannot be saved, or null. */
export function translationError(row: TranslationRow): string | null {
  const name = trim(row.name);
  if (!name && trim(row.description)) {
    return 'Enter the name too';
  }
  if (!name && trim(row.savedName)) {
    return 'A saved name cannot be cleared; enter a name';
  }
  return name.length > NAME_MAX_LENGTH ? `At most ${NAME_MAX_LENGTH} characters` : null;
}

/** One purpose as the form holds it: text as typed, yes/no unanswered as null. */
export interface PurposeForm {
  purposeCode: string;
  name: string;
  description: string;
  legalBasis: string;
  isMandatory: boolean | null;
  isWithdrawable: boolean | null;
  validityDays: string;
}

export type PurposeErrors = Partial<Record<keyof PurposeForm, string>>;

export function emptyForm(): PurposeForm {
  return {
    purposeCode: '',
    name: '',
    description: '',
    legalBasis: '',
    isMandatory: null,
    isWithdrawable: null,
    validityDays: '',
  };
}

/** The edit form of a listed purpose; missing optional fields become empty. */
export function formOf(p: ConsentPurpose): PurposeForm {
  return {
    purposeCode: p.purposeCode,
    name: p.name || '',
    description: p.description || '',
    legalBasis: p.legalBasis || '',
    isMandatory: p.isMandatory,
    isWithdrawable: p.isWithdrawable,
    validityDays: p.validityDays ? String(p.validityDays) : '',
  };
}

const trim = (v: string | null | undefined) => (v || '').trim();

/** The field rules of the source contract; the server checks them again. */
export function purposeRowErrors(f: PurposeForm): PurposeErrors {
  const errors: PurposeErrors = {};
  const code = trim(f.purposeCode);
  const name = trim(f.name);
  const validity = trim(f.validityDays);
  if (!code) {
    errors.purposeCode = 'Enter a code';
  } else if (!CODE_PATTERN.test(code)) {
    errors.purposeCode = 'Use 1–20 letters, digits or _ . : - (no spaces)';
  }
  if (!name) {
    errors.name = 'Enter a name';
  } else if (name.length > NAME_MAX_LENGTH) {
    errors.name = `At most ${NAME_MAX_LENGTH} characters`;
  }
  if (trim(f.legalBasis).length > LEGAL_BASIS_MAX_LENGTH) {
    errors.legalBasis = `At most ${LEGAL_BASIS_MAX_LENGTH} characters`;
  }
  if (f.isMandatory === null) {
    errors.isMandatory = 'Choose yes or no';
  }
  if (f.isWithdrawable === null) {
    errors.isWithdrawable = 'Choose yes or no';
  }
  if (validity && !(/^\d+$/.test(validity) && Number(validity) > 0)) {
    errors.validityDays =
      'Leave empty for no expiry, or enter a whole number above 0';
  }
  return errors;
}

/**
 * The IDs a purpose is saved with: the IDs it already has plus the open project's ID. The project
 * is sent in serviceIDs, so a purpose added here is mapped to this project without a service line
 * field.
 */
export function withProject(ids: number[], projectId: number | null): number[] {
  return projectId === null || ids.includes(projectId)
    ? [...ids]
    : [...ids, projectId];
}

/** Request fields: text trimmed, empty optional fields left out. */
export function toFields(f: PurposeForm, serviceIDs: number[]): PurposeFields {
  const fields: PurposeFields = {
    purposeCode: trim(f.purposeCode),
    name: trim(f.name),
    isMandatory: f.isMandatory === true,
    isWithdrawable: f.isWithdrawable === true,
    serviceIDs: [...serviceIDs],
  };
  const description = trim(f.description);
  const legalBasis = trim(f.legalBasis);
  const validity = trim(f.validityDays);
  if (description) {
    fields.description = description;
  }
  if (legalBasis) {
    fields.legalBasis = legalBasis;
  }
  if (validity) {
    fields.validityDays = Number(validity);
  }
  return fields;
}

/** The admin has typed or chosen anything in this row. */
export function hasInput(f: PurposeForm): boolean {
  return (
    [f.purposeCode, f.name, f.description, f.legalBasis, f.validityDays].some(
      (v) => trim(v) !== '',
    ) ||
    f.isMandatory !== null ||
    f.isWithdrawable !== null
  );
}

/** A change to any of these fields makes the server save a new version. */
export function rulesChanged(a: PurposeForm, b: PurposeForm): boolean {
  return (
    trim(a.name) !== trim(b.name) ||
    trim(a.description) !== trim(b.description) ||
    trim(a.legalBasis) !== trim(b.legalBasis) ||
    a.isMandatory !== b.isMandatory ||
    a.isWithdrawable !== b.isWithdrawable ||
    trim(a.validityDays) !== trim(b.validityDays)
  );
}

@Component({
  selector: 'app-consent-purposes',
  templateUrl: './consent-purposes.component.html',
  styleUrls: ['./consent-purposes.component.css'],
})
export class ConsentPurposesComponent implements OnInit, OnChanges {
  /** Sent as createdBy / modifiedBy. */
  @Input() userName = '';
  /** The open project: the list shows its purposes and saves map to it. */
  @Input() projectId: number | null = null;
  /** The project's languages: purpose names are entered for each of them except English. */
  @Input() languages: string[] = [];

  view: 'list' | 'add' | 'edit' | 'translations' = 'list';
  readonly maxRows = MAX_PURPOSE_ROWS;

  purposes: ConsentPurpose[] = [];
  loadFailed = false;
  searchText = '';
  dataSource = new MatTableDataSource<ConsentPurpose>();
  displayedColumns = [
    'purposeCode',
    'name',
    'isMandatory',
    'isWithdrawable',
    'validityDays',
    'version',
    'isActive',
    'edit',
  ];
  /** Purpose codes whose on/off request is in flight. */
  private busy = new Set<string>();

  rows: PurposeForm[] = [];
  editing: ConsentPurpose | null = null;
  editForm: PurposeForm | null = null;
  submitted = false;
  saving = false;

  /** The purpose whose names per language are open, and one row per project language. */
  translating: ConsentPurpose | null = null;
  translationRows: TranslationRow[] = [];
  translationsLoading = false;
  translationsFailed = false;

  @ViewChild(MatPaginator) set paginator(paginator: MatPaginator) {
    this.dataSource.paginator = paginator;
  }

  constructor(
    private purposeService: ConsentPurposeService,
    private confirmationService: ConfirmationDialogsService,
  ) {}

  ngOnInit() {
    this.loadPurposes();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['projectId'] && !changes['projectId'].firstChange) {
      this.loadPurposes();
    }
  }

  /** Saving needs the project the purposes are mapped to. */
  get noProject(): boolean {
    return this.projectId === null || this.projectId === undefined;
  }

  /**
   * Reads the AMRIT response: 200 runs onOk; 5000 shows the server's message as written; 5002 is left
   * to the HTTP interceptor (back to login); anything else shows a generic message.
   */
  private handle(res: any, onOk: (data: any) => void): boolean {
    if (res?.statusCode === 200) {
      onOk(res.data);
      return true;
    }
    if (res?.statusCode === 5000) {
      this.confirmationService.alert(res.errorMessage, 'error');
    } else if (res?.statusCode !== 5002) {
      this.confirmationService.alert(GENERIC_ERROR, 'error');
    }
    return false;
  }

  loadPurposes() {
    this.loadFailed = false;
    this.purposeService.getPurposes(this.projectId).subscribe(
      (res: any) => {
        this.loadFailed = !this.handle(res, (data) => {
          this.purposes = data || [];
          this.applySearch();
        });
      },
      () => (this.loadFailed = true),
    );
  }

  applySearch() {
    const text = this.searchText.toLowerCase().trim();
    this.dataSource.data = this.purposes.filter((p) =>
      [p.purposeCode, p.name].some((v) =>
        (v || '').toLowerCase().includes(text),
      ),
    );
  }

  validityText(p: ConsentPurpose): string {
    return p.validityDays ? String(p.validityDays) : 'No expiry';
  }

  get activeCount(): number {
    return this.purposes.filter((p) => p.isActive).length;
  }

  get mandatoryCount(): number {
    return this.purposes.filter((p) => p.isMandatory).length;
  }

  get dirty(): boolean {
    if (this.view === 'add') {
      return this.rows.some(hasInput);
    }
    if (this.view === 'translations') {
      return this.translationChanged.length > 0;
    }
    return this.view === 'edit' && this.editChanged;
  }

  // ---- Add ----

  startAdd() {
    this.rows = [emptyForm()];
    this.submitted = false;
    this.view = 'add';
  }

  addRow() {
    if (this.rows.length < MAX_PURPOSE_ROWS) {
      this.rows.push(emptyForm());
    }
  }

  removeRow(index: number) {
    if (this.rows.length > 1) {
      this.rows.splice(index, 1);
    }
  }

  /** Errors per add row, including a code entered in more than one row. */
  get rowErrors(): PurposeErrors[] {
    const codes = this.rows.map((r) => trim(r.purposeCode));
    return this.rows.map((row, i) => {
      const errors = purposeRowErrors(row);
      if (
        !errors.purposeCode &&
        codes.indexOf(codes[i]) !== codes.lastIndexOf(codes[i])
      ) {
        errors.purposeCode = 'This code is entered more than once';
      }
      return errors;
    });
  }

  saveAdd() {
    this.submitted = true;
    if (
      this.saving ||
      this.noProject ||
      this.rowErrors.some((e) => Object.keys(e).length > 0)
    ) {
      return;
    }
    const count = this.rows.length;
    this.saving = true;
    this.purposeService
      .savePurposes(
        this.rows.map((r) => ({
          ...toFields(r, withProject([], this.projectId)),
          createdBy: this.userName,
        })),
      )
      .subscribe(
        (res: any) => {
          this.saving = false;
          this.handle(res, () => {
            this.confirmationService.alert(
              count === 1
                ? 'Consent purpose saved'
                : `${count} consent purposes saved`,
              'success',
            );
            this.showList();
          });
        },
        () => (this.saving = false),
      );
  }

  // ---- Edit ----

  startEdit(p: ConsentPurpose) {
    this.editing = p;
    this.editForm = formOf(p);
    this.submitted = false;
    this.view = 'edit';
  }

  get editErrors(): PurposeErrors {
    return this.editForm ? purposeRowErrors(this.editForm) : {};
  }

  /** Name, description, legal basis, mandatory, withdrawable or validity differ. */
  get createsVersion(): boolean {
    return (
      !!this.editing &&
      !!this.editForm &&
      rulesChanged(formOf(this.editing), this.editForm)
    );
  }

  get editChanged(): boolean {
    return this.createsVersion;
  }

  get canSaveEdit(): boolean {
    return this.editChanged && !this.saving && !this.noProject;
  }

  saveEdit() {
    this.submitted = true;
    if (!this.canSaveEdit || Object.keys(this.editErrors).length > 0) {
      return;
    }
    const editing = this.editing as ConsentPurpose;
    this.saving = true;
    this.purposeService
      .updatePurpose({
        ...toFields(
          this.editForm as PurposeForm,
          withProject(
            (editing.serviceLines || []).map((l) => l.serviceID),
            this.projectId,
          ),
        ),
        purposeCode: editing.purposeCode,
        version: editing.version,
        modifiedBy: this.userName,
      })
      .subscribe(
        (res: any) => {
          this.saving = false;
          this.handle(res, (data) => {
            this.confirmationService.alert(
              `Consent purpose saved, version ${data?.version ?? editing.version}`,
              'success',
            );
            this.showList();
          });
        },
        () => (this.saving = false),
      );
  }

  // ---- Leaving a form ----

  cancel() {
    if (!this.dirty) {
      this.closeForm();
      return;
    }
    this.confirmationService
      .confirm('Confirm', 'Discard your unsaved changes?')
      .subscribe((discard) => {
        if (discard) {
          this.closeForm();
        }
      });
  }

  private closeForm() {
    this.view = 'list';
    this.rows = [];
    this.editing = null;
    this.editForm = null;
    this.translating = null;
    this.translationRows = [];
    this.submitted = false;
  }

  // ---- Names in each language ----

  /** The project's languages other than English, where purpose names are entered. */
  get translationLanguages(): string[] {
    return withMandatoryLanguages(this.languages).filter((c) => c !== SOURCE_LANGUAGE_CODE);
  }

  startTranslations(p: ConsentPurpose) {
    this.translating = p;
    this.submitted = false;
    this.view = 'translations';
    this.loadTranslations();
  }

  loadTranslations() {
    const purpose = this.translating;
    if (!purpose) {
      return;
    }
    this.translationsLoading = true;
    this.translationsFailed = false;
    this.translationRows = [];
    this.purposeService.getTranslations(purpose.purposeCode).subscribe(
      (res: any) => {
        this.translationsLoading = false;
        this.translationsFailed = !this.handle(res, (data) =>
          this.fillTranslations(data || []),
        );
      },
      () => {
        this.translationsLoading = false;
        this.translationsFailed = true;
      },
    );
  }

  /** One row per project language, filled with what is saved; saved languages the project no longer uses are kept. */
  private fillTranslations(saved: PurposeTranslation[]) {
    const codes = [
      ...this.translationLanguages,
      ...saved.map((t) => t.languageCode).filter(
        (c) => c !== SOURCE_LANGUAGE_CODE && !this.translationLanguages.includes(c),
      ),
    ];
    this.translationRows = codes.map((code) => {
      const t = saved.find((s) => s.languageCode === code);
      return {
        languageCode: code,
        languageName: languageName(code),
        name: t?.name || '',
        description: t?.description || '',
        savedName: t?.name || '',
        savedDescription: t?.description || '',
      };
    });
  }

  translationErrorOf(row: TranslationRow): string | null {
    return translationError(row);
  }

  /** Rows whose name or description changed. */
  get translationChanged(): TranslationRow[] {
    return this.translationRows.filter(
      (r) => r.name !== r.savedName || r.description !== r.savedDescription,
    );
  }

  get canSaveTranslations(): boolean {
    return (
      !this.saving &&
      this.translationChanged.length > 0 &&
      this.translationRows.every((r) => !translationError(r))
    );
  }

  /** Saves the changed languages; languages not sent stay as they are. */
  saveTranslations() {
    this.submitted = true;
    const purpose = this.translating;
    if (!purpose || !this.canSaveTranslations) {
      return;
    }
    const translations = this.translationChanged
      .filter((r) => trim(r.name))
      .map((r) => {
        const t: PurposeTranslation = { languageCode: r.languageCode, name: trim(r.name) };
        const description = trim(r.description);
        if (description) {
          t.description = description;
        }
        return t;
      });
    if (translations.length === 0) {
      return;
    }
    this.saving = true;
    this.purposeService
      .saveTranslations({ purposeCode: purpose.purposeCode, createdBy: this.userName, translations })
      .subscribe(
        (res: any) => {
          this.saving = false;
          this.handle(res, (data) => {
            this.fillTranslations(data || []);
            this.submitted = false;
            this.confirmationService.alert('Purpose names saved', 'success');
          });
        },
        () => (this.saving = false),
      );
  }

  /** Back to the list, reloaded with the current filter. */
  showList() {
    this.closeForm();
    this.loadPurposes();
  }

  // ---- Activate / deactivate ----

  isBusy(p: ConsentPurpose): boolean {
    return this.busy.has(p.purposeCode);
  }

  toggleActive(p: ConsentPurpose, event: MatSlideToggleChange) {
    const restore = () => (event.source.checked = p.isActive);
    if (this.isBusy(p)) {
      restore();
      return;
    }
    if (event.checked) {
      this.sendActive(p, true, restore);
      return;
    }
    this.confirmationService
      .confirm(
        'Deactivate purpose',
        `Deactivate ${p.purposeCode}? It will no longer be shown on any consent screen.`,
      )
      .subscribe((yes) =>
        yes ? this.sendActive(p, false, restore) : restore(),
      );
  }

  private sendActive(p: ConsentPurpose, active: boolean, restore: () => void) {
    this.busy.add(p.purposeCode);
    this.purposeService
      .activatePurpose({
        purposeCode: p.purposeCode,
        active,
        modifiedBy: this.userName,
      })
      .subscribe(
        (res: any) => {
          this.busy.delete(p.purposeCode);
          this.handle(res, (data) => {
            p.isActive = active;
            Object.assign(p, data);
          });
          restore();
        },
        () => {
          this.busy.delete(p.purposeCode);
          restore();
        },
      );
  }
}
