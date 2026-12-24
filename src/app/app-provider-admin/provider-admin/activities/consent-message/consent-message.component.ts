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
  SimpleChanges,
} from '@angular/core';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import {
  AudioChange,
  PendingAudio,
  SAVE_MAX_BYTES,
} from '../consent-message-audio/consent-message-audio.component';
import {
  ConsentConfigurationService,
  ConsentContext,
  ConsentGrievance,
  ConsentNoticeContent,
  ConsentNoticeEntry,
} from '../services/consent-configuration.service';
import {
  languageName,
  RTL_LANGUAGES,
  withMandatoryLanguages,
  CONSENT_LANGUAGES,
} from '../services/consent-languages';
import {
  audioRefOf,
  noticeAudioUrl,
  AudioFile,
  ConsentNoticeService,
  emptyLanguageText,
  LanguageFlags,
  LanguageText,
  languageTextOf,
  LANGUAGE_TEXT_KEYS,
  NoticeAudioType,
  NoticeLanguage,
  NoticeMessage,
  NoticeMessagesStatus,
  NOTICE_AUDIO_TYPES,
} from '../services/consent-notice.service';

export const MESSAGE_MAX_LENGTH = 5000;
/** Other languages: the message body and the other text fields (saveLanguage rules). */
export const TRANSLATION_BODY_MAX_LENGTH = 20000;
export const TRANSLATION_FIELD_MAX_LENGTH = 4000;
/** The English message is written in the main editor and saved with saveDraft. */
export const SOURCE_LANGUAGE = 'en';
export const DECLARATION_MAX_LENGTH = 1000;

type SectionKey = 'dataItems' | 'retention' | 'recipients' | 'withdrawalInfo';
type TextKey =
  | 'body'
  | SectionKey
  | 'grievanceInfo'
  | 'declaration'
  | 'representativeDeclaration';

const TEXT_KEYS: TextKey[] = [
  'body',
  'dataItems',
  'retention',
  'recipients',
  'withdrawalInfo',
  'grievanceInfo',
  'declaration',
  'representativeDeclaration',
];

/** Optional notice sections shown under the message in the field app. */
export const NOTICE_SECTIONS: {
  key: SectionKey;
  label: string;
  hint: string;
}[] = [
  {
    key: 'dataItems',
    label: 'Data collected',
    hint: 'e.g. Name, age, phone, address',
  },
  {
    key: 'retention',
    label: 'How long it is kept',
    hint: 'e.g. 5 years after the last visit',
  },
  {
    key: 'recipients',
    label: 'Who it is shared with',
    hint: 'e.g. Treating facility only',
  },
  {
    key: 'withdrawalInfo',
    label: 'How to withdraw',
    hint: 'e.g. Ask staff at any visit',
  },
];

/** Grievance contact fields (DPDP), in the order shown. */
export const GRIEVANCE_FIELDS: {
  key: keyof ConsentGrievance;
  label: string;
  hint: string;
  max: number;
}[] = [
  {
    key: 'officerName',
    label: 'Grievance officer',
    hint: 'e.g. Grievance Officer, PSMRI',
    max: 100,
  },
  { key: 'phone', label: 'Phone', hint: 'e.g. 1800-000-0000', max: 15 },
  {
    key: 'email',
    label: 'Email',
    hint: 'e.g. grievance@example.org',
    max: 100,
  },
  { key: 'address', label: 'Address', hint: 'Office address', max: 300 },
  {
    key: 'officeHours',
    label: 'Office hours',
    hint: 'e.g. Mon–Sat 10:00–17:00',
    max: 100,
  },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Digits in groups, one space or hyphen between groups, and + only at the start. */
const PHONE_FORMAT = /^\+?\d+(?:[ -]\d+)*$/;
/** 10-digit mobile, optionally after 91 or 0. */
const MOBILE = /^(?:91|0)?[6-9]\d{9}$/;
/** Landline with its STD code: 0, then 10 digits (STD code + number). */
const LANDLINE = /^0[1-9]\d{9}$/;
/** Toll-free and shared-cost numbers, e.g. 1800-000-0000. */
const TOLL_FREE = /^18[06]0\d{6,7}$/;
/** After +91: a mobile or a landline without its leading 0. */
const INTERNATIONAL = /^91[1-9]\d{9}$/;

export const PHONE_ERROR =
  'Enter a valid phone number: a 10-digit mobile, a landline with STD code or a 1800 number';

/** An Indian phone number for the grievance contact; spaces and hyphens are allowed between digits. */
export function isValidPhone(value: string): boolean {
  const phone = (value || '').trim();
  if (!PHONE_FORMAT.test(phone)) {
    return false;
  }
  const digits = phone.replace(/\D/g, '');
  if (phone.startsWith('+')) {
    return INTERNATIONAL.test(digits);
  }
  return MOBILE.test(digits) || LANDLINE.test(digits) || TOLL_FREE.test(digits);
}

export function emptyGrievance(): ConsentGrievance {
  return {
    officerName: '',
    phone: '',
    email: '',
    address: '',
    officeHours: '',
  };
}

export function emptyContent(): ConsentNoticeContent {
  return {
    body: '',
    dataItems: '',
    retention: '',
    recipients: '',
    withdrawalInfo: '',
    grievanceInfo: '',
    declaration: '',
    representativeDeclaration: '',
    grievance: emptyGrievance(),
  };
}

function contentOf(source: ConsentNoticeContent | null): ConsentNoticeContent {
  const content = emptyContent();
  if (source) {
    TEXT_KEYS.forEach((key) => (content[key] = source[key] || ''));
    const grievance = source.grievance || emptyGrievance();
    GRIEVANCE_FIELDS.forEach(
      (f) => (content.grievance[f.key] = grievance[f.key] || ''),
    );
  }
  return content;
}

/** One line for older field apps that only show `grievanceInfo`. */
export function grievanceLine(g: ConsentGrievance): string {
  return GRIEVANCE_FIELDS.map((f) => g[f.key].trim())
    .filter((v) => v.length > 0)
    .join(', ');
}

/** What a language has in the draft and the published version (getMessages). */
export interface LanguageRow {
  code: string;
  name: string;
  nativeName: string;
  draft: LanguageFlags | null;
  published: LanguageFlags | null;
}

/** How far a language has got, shown on its button in the language picker. */
export interface LanguageStatus {
  label: string;
  icon: string;
  tone: 'done' | 'todo' | 'warn';
}

/** The optional text fields of another language, below its message and declarations. */
export const TRANSLATION_DETAILS: {
  key: keyof LanguageText;
  label: string;
  english: keyof ConsentNoticeContent | null;
}[] = [
  { key: 'dataItems', label: 'Data collected', english: 'dataItems' },
  { key: 'retention', label: 'How long it is kept', english: 'retention' },
  { key: 'recipients', label: 'Who it is shared with', english: 'recipients' },
  { key: 'withdrawalInfo', label: 'How to withdraw', english: 'withdrawalInfo' },
  { key: 'grievanceInfo', label: 'Grievance contact', english: 'grievanceInfo' },
  { key: 'helplineScript', label: 'Helpline script', english: null },
];

function noChanges(): Record<NoticeAudioType, AudioChange> {
  return { MESSAGE: null, DECLARATION: null, GUARDIAN: null };
}

/** "Hindi, Kannada and Tamil". */
export function listOf(names: string[]): string {
  return names.length > 1
    ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
    : names[0] || '';
}

function errorOf(res: any, err: any, fallback: string): string {
  return res?.errorMessage || err?.error?.errorMessage || err?.errorMessage || fallback;
}

/**
 * The consent message of a project in each of its languages (Registration). English is written in
 * the main editor and saved with saveDraft, which creates the draft; every other language is
 * entered here with its three recordings and saved into that draft with one Save. One Publish puts
 * all saved languages live together.
 */
@Component({
  selector: 'app-consent-message',
  templateUrl: './consent-message.component.html',
  styleUrls: ['./consent-message.component.css'],
})
export class ConsentMessageComponent implements OnChanges {
  @Input() projectId!: number;
  @Input() serviceProviderId!: number;
  @Input() userName = '';

  private configured: string[] = withMandatoryLanguages([]);
  /** The project's languages (Languages tab); English and Hindi always included. */
  @Input()
  set languages(codes: string[] | null | undefined) {
    this.configured = withMandatoryLanguages(codes);
  }
  get languages(): string[] {
    return this.configured;
  }

  readonly sections = NOTICE_SECTIONS;
  readonly grievanceFields = GRIEVANCE_FIELDS;
  readonly details = TRANSLATION_DETAILS;
  readonly maxLength = MESSAGE_MAX_LENGTH;
  readonly declarationMaxLength = DECLARATION_MAX_LENGTH;
  readonly translationBodyMax = TRANSLATION_BODY_MAX_LENGTH;
  readonly translationFieldMax = TRANSLATION_FIELD_MAX_LENGTH;
  readonly context: ConsentContext = 'REGISTRATION';

  /** English drafts and published messages (Common-API). */
  entries: ConsentNoticeEntry[] = [];
  loadFailed = false;
  /** The status grid (Admin-API getMessages). */
  status: NoticeMessagesStatus | null = null;
  statusFailed = false;
  /** Names, scripts and text direction (Admin-API getLanguages). */
  languageInfo: NoticeLanguage[] = [];

  /** The language open in the editor. */
  languageCode = SOURCE_LANGUAGE;

  /** English text being edited. */
  content: ConsentNoticeContent = emptyContent();
  dirty = false;
  showPreview = false;
  requireReconsent = false;

  /** The open language's draft as getMessage returned it (its recordings, and its text if not English). */
  message: NoticeMessage | null = null;
  /** The published message of the open language, loaded when there is no draft, for its recordings. */
  publishedMessage: NoticeMessage | null = null;
  messageLoading = false;
  messageFailed = false;
  /** Another language's text being edited, and as last saved. */
  text: LanguageText = emptyLanguageText();
  savedText: LanguageText = emptyLanguageText();
  /** Recordings to send, remove or keep on Save. */
  audioChanges: Record<NoticeAudioType, AudioChange> = noChanges();

  busy = false;

  constructor(
    private consentConfigService: ConsentConfigurationService,
    private noticeService: ConsentNoticeService,
    private confirmationService: ConfirmationDialogsService,
  ) {}

  ngOnChanges(changes: SimpleChanges) {
    if (changes['projectId'] && this.projectId) {
      this.languageCode = SOURCE_LANGUAGE;
      this.load();
    } else if (changes['languages'] && !this.configured.includes(this.languageCode)) {
      // The open language was turned off in the Languages tab.
      this.openLanguage(SOURCE_LANGUAGE);
    }
  }

  // ---------------------------------------------------------------- loading

  load() {
    this.loadFailed = false;
    if (this.languageInfo.length === 0) {
      this.noticeService.getLanguages().subscribe(
        (res: any) => {
          if (res && res.statusCode === 200 && Array.isArray(res.data)) {
            this.languageInfo = res.data;
          }
        },
        () => undefined,
      );
    }
    this.consentConfigService.fetchNotices(this.projectId, this.serviceProviderId).subscribe(
      (res: any) => {
        if (res && res.statusCode === 200) {
          this.entries = res.data || [];
          this.fill();
          this.refreshStatus();
          this.loadMessage();
        } else {
          this.loadFailed = true;
        }
      },
      () => (this.loadFailed = true),
    );
  }

  refreshStatus() {
    this.statusFailed = false;
    this.noticeService.getMessages(this.projectId, this.context).subscribe(
      (res: any) => {
        if (res && res.statusCode === 200 && res.data) {
          this.status = res.data;
        } else {
          this.statusFailed = true;
        }
      },
      () => (this.statusFailed = true),
    );
  }

  /** Loads the open language's draft: its recordings, and its text when it is not English. */
  loadMessage() {
    const code = this.languageCode;
    this.message = null;
    this.publishedMessage = null;
    this.messageFailed = false;
    this.audioChanges = noChanges();
    if (!this.isSource) {
      this.setText(emptyLanguageText());
    }
    if (!this.hasDraft) {
      this.loadPublishedRecordings(code);
      return;
    }
    this.messageLoading = true;
    this.noticeService.getMessage(this.projectId, this.context, code, 'DRAFT').subscribe(
      (res: any) => {
        if (code !== this.languageCode) {
          return;
        }
        this.messageLoading = false;
        if (res && res.statusCode === 200 && res.data) {
          this.message = res.data;
          if (!this.isSource) {
            this.setText(languageTextOf(res.data));
          }
        } else {
          this.messageFailed = true;
        }
      },
      () => {
        if (code === this.languageCode) {
          this.messageLoading = false;
          this.messageFailed = true;
        }
      },
    );
  }

  /**
   * No draft: the published message of the language. English shows its recordings (a failure only hides
   * them); another language also starts from its published text, so a failure stops it from being edited.
   */
  private loadPublishedRecordings(code: string) {
    const english = code === SOURCE_LANGUAGE;
    const published = english ? !!this.englishEntry?.published : !!this.rowOf(code).published?.hasMessage;
    if (!published) {
      return;
    }
    this.messageLoading = !english;
    this.noticeService.getMessage(this.projectId, this.context, code, 'PUBLISHED').subscribe(
      (res: any) => {
        if (code !== this.languageCode || this.hasDraft) {
          return;
        }
        this.messageLoading = false;
        if (res && res.statusCode === 200 && res.data) {
          this.publishedMessage = res.data;
          if (!english) {
            this.setText(languageTextOf(res.data));
          }
        } else {
          this.messageFailed = !english;
        }
      },
      () => {
        if (code === this.languageCode && !this.hasDraft) {
          this.messageLoading = false;
          this.messageFailed = !english;
        }
      },
    );
  }

  private setText(text: LanguageText) {
    this.text = { ...text };
    this.savedText = { ...text };
  }

  // ---------------------------------------------------------------- languages

  get isSource(): boolean {
    return this.languageCode === SOURCE_LANGUAGE;
  }

  private infoOf(code: string): NoticeLanguage | null {
    return this.languageInfo.find((l) => l.languageCode === code) || null;
  }

  nameOf(code: string): string {
    return this.infoOf(code)?.languageName || languageName(code);
  }

  nativeOf(code: string): string {
    const native =
      this.infoOf(code)?.nativeName ||
      CONSENT_LANGUAGES.find((l) => l.code === code)?.nativeName ||
      '';
    return native === this.nameOf(code) ? '' : native;
  }

  isRtl(code: string): boolean {
    const info = this.infoOf(code);
    return info ? info.textDirection === 'RTL' : RTL_LANGUAGES.includes(code);
  }

  get currentLanguageName(): string {
    return this.nameOf(this.languageCode);
  }

  /** Opens another language; unsaved changes are dropped only after asking. */
  selectLanguage(code: string) {
    if (code === this.languageCode || this.busy) {
      return;
    }
    if (!this.unsaved) {
      this.openLanguage(code);
      return;
    }
    this.confirmationService
      .confirm('Confirm', `Discard your unsaved changes to ${this.currentLanguageName}?`)
      .subscribe((discard) => {
        if (discard) {
          this.openLanguage(code);
        }
      });
  }

  private openLanguage(code: string) {
    this.languageCode = code;
    this.showPreview = false;
    this.fill();
    this.loadMessage();
  }

  // ---------------------------------------------------------------- language status

  entryFor(context: ConsentContext, languageCode: string | null): ConsentNoticeEntry | null {
    return (
      this.entries.find((e) => e.context === context && e.languageCode === languageCode) || null
    );
  }

  get englishEntry(): ConsentNoticeEntry | null {
    return this.entryFor(this.context, SOURCE_LANGUAGE);
  }

  /** The English message has a draft, so other languages and recordings can be saved. */
  get hasDraft(): boolean {
    return !!this.status?.draft || !!this.englishEntry?.draft;
  }

  /**
   * Another language can be edited: there is a draft, or the published English message can start one.
   * A new draft copies every published language with its recordings (Consent-API saveDraft).
   */
  get canEditLanguage(): boolean {
    return this.hasDraft || !!this.englishEntry?.published;
  }

  private statusOf(code: string) {
    return this.status?.languages.find((l) => l.languageCode === code) || null;
  }

  /** English flags from its saved message, when the grid does not list English. */
  private englishFlags(saved: ConsentNoticeContent | null | undefined): LanguageFlags | null {
    if (!saved) {
      return null;
    }
    return {
      hasMessage: !!saved.body?.trim(),
      hasDeclaration: !!saved.declaration?.trim(),
      hasGuardianMessage: !!saved.representativeDeclaration?.trim(),
      hasMessageAudio: false,
      hasDeclarationAudio: false,
      hasGuardianAudio: false,
      machineTranslated: false,
    };
  }

  rowOf(code: string): LanguageRow {
    const s = this.statusOf(code);
    const english = code === SOURCE_LANGUAGE && !s;
    return {
      code,
      name: this.nameOf(code),
      nativeName: this.nativeOf(code),
      draft: english ? this.englishFlags(this.englishEntry?.draft) : s?.draft ?? null,
      published: english ? this.englishFlags(this.englishEntry?.published) : s?.published ?? null,
    };
  }

  /** Where a language stands, for its button: saved in the draft, recordings, published. */
  languageStatus(code: string): LanguageStatus {
    if (code === SOURCE_LANGUAGE) {
      const entry = this.englishEntry;
      if (!entry?.published) {
        return { label: entry?.draft ? 'Draft' : 'Not published', icon: 'edit_note', tone: 'todo' };
      }
      return entry.draft
        ? { label: 'Unpublished changes', icon: 'pending', tone: 'warn' }
        : { label: 'Published', icon: 'check_circle', tone: 'done' };
    }
    const row = this.rowOf(code);
    const d = row.draft;
    if (!d || (!d.hasMessage && !d.hasDeclaration)) {
      return row.published?.hasMessage
        ? { label: 'Not in this draft', icon: 'history', tone: 'warn' }
        : { label: 'Not added', icon: 'edit_note', tone: 'todo' };
    }
    if (d.hasMessage !== d.hasDeclaration) {
      return { label: 'Incomplete', icon: 'warning', tone: 'warn' };
    }
    const recordings = [d.hasMessageAudio, d.hasDeclarationAudio, d.hasGuardianAudio].filter((x) => x).length;
    return recordings > 0
      ? { label: `Saved, ${recordings} ${recordings === 1 ? 'recording' : 'recordings'}`, icon: 'check_circle', tone: 'done' }
      : { label: 'Saved, no audio', icon: 'mic_none', tone: 'warn' };
  }

  /** "Audio saved for 2 of 4 languages", over the languages other than English. */
  get audioSummary(): string {
    const others = this.configured.filter((c) => c !== SOURCE_LANGUAGE);
    const done = others.filter((c) => !!this.rowOf(c).draft?.hasMessageAudio).length;
    return `Audio saved for ${done} of ${others.length} ${others.length === 1 ? 'language' : 'languages'}`;
  }

  /** Configured languages with nothing in the draft: Publish leaves them out. */
  get languagesNotInDraft(): string[] {
    return this.configured.filter((c) => c !== SOURCE_LANGUAGE && !this.rowOf(c).draft?.hasMessage);
  }

  /** Languages saved without a message or declaration: the server refuses the publish. */
  get incompleteLanguages(): string[] {
    return this.configured.filter((c) => {
      const d = this.rowOf(c).draft;
      return c !== SOURCE_LANGUAGE && !!d && d.hasMessage !== d.hasDeclaration;
    });
  }

  /** Languages Publish puts live: English and every language with text in the draft. */
  get languagesInDraft(): string[] {
    return this.configured.filter((c) => c === SOURCE_LANGUAGE || !!this.rowOf(c).draft?.hasMessage);
  }

  get versionLine(): string {
    const d = this.status?.draft;
    const p = this.status?.published;
    const parts = [d ? `Draft v${d.versionNo}` : 'No draft', p ? `Published v${p.versionNo}` : 'Not published yet'];
    return parts.join(' · ');
  }

  // ---------------------------------------------------------------- English editor

  /** English text from the draft, or else the published message. */
  private fill() {
    const entry = this.englishEntry;
    this.content = contentOf(entry ? entry.draft || entry.published : null);
    this.requireReconsent = false;
    this.dirty = false;
  }

  markDirty() {
    this.dirty = true;
  }

  get bodyMissing(): boolean {
    return this.content.body.trim().length === 0;
  }

  get declarationMissing(): boolean {
    return this.content.declaration.trim().length === 0;
  }

  private get englishSaved(): ConsentNoticeContent | null {
    const e = this.englishEntry;
    return e ? e.draft || e.published : null;
  }

  /** Grievance contact is optional, but once started it needs a valid phone or email. */
  get grievanceError(): string | null {
    const g = this.content.grievance;
    const phone = g.phone.trim();
    const email = g.email.trim();
    if (phone && !isValidPhone(phone)) {
      return PHONE_ERROR;
    }
    if (email && !EMAIL.test(email)) {
      return 'Enter a valid email address';
    }
    if (grievanceLine(g) && !phone && !email) {
      return 'Add a phone number or email for the grievance contact';
    }
    return null;
  }

  /** Short state of the English message, shown above its editor. */
  statusText(entry: ConsentNoticeEntry | null): string {
    if (!entry || (!entry.draft && !entry.published)) {
      return 'Not set';
    }
    if (entry.draft && entry.published) {
      return `Published v${entry.published.version}, unpublished changes`;
    }
    return entry.published ? `Published v${entry.published.version}` : 'Draft';
  }

  togglePreview() {
    this.showPreview = !this.showPreview;
  }

  get previewParagraphs(): string[] {
    return this.content.body
      .split(/\n+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
  }

  get previewSections(): { label: string; text: string }[] {
    return this.sections
      .map((s) => ({ label: s.label, text: this.content[s.key].trim() }))
      .concat({ label: 'Grievance contact', text: grievanceLine(this.content.grievance) })
      .filter((s) => s.text.length > 0);
  }

  // ---------------------------------------------------------------- other languages

  /** English reference text shown above a field of another language. */
  englishOf(key: keyof ConsentNoticeContent | null): string {
    if (!key) {
      return '';
    }
    const saved = this.englishSaved;
    if (!saved) {
      return '';
    }
    if (key === 'grievanceInfo') {
      return grievanceLine(saved.grievance || emptyGrievance()) || saved.grievanceInfo || '';
    }
    const value = saved[key];
    return typeof value === 'string' ? value : '';
  }

  /** A guardian message is required when the English draft has one. */
  get guardianRequired(): boolean {
    return !!this.englishSaved?.representativeDeclaration?.trim();
  }

  get textDirty(): boolean {
    return !this.isSource && LANGUAGE_TEXT_KEYS.some((k) => this.text[k] !== this.savedText[k]);
  }

  /** Field errors of another language; Save stays off while there are any. */
  get textErrors(): Partial<Record<keyof LanguageText, string>> {
    const errors: Partial<Record<keyof LanguageText, string>> = {};
    if (this.isSource) {
      return errors;
    }
    const t = this.text;
    if (!t.body.trim()) {
      errors.body = `Enter the consent message in ${this.currentLanguageName}.`;
    } else if (t.body.length > TRANSLATION_BODY_MAX_LENGTH) {
      errors.body = `At most ${TRANSLATION_BODY_MAX_LENGTH} characters.`;
    }
    // The patient declaration may come later: the language saves without it, and publishing asks for it.
    if (this.guardianRequired && !t.representativeDeclaration.trim()) {
      errors.representativeDeclaration =
        'Enter the guardian message: the English message has one.';
    }
    TRANSLATION_DETAILS.forEach((d) => {
      if (t[d.key].length > TRANSLATION_FIELD_MAX_LENGTH) {
        errors[d.key] = `At most ${TRANSLATION_FIELD_MAX_LENGTH} characters.`;
      }
    });
    return errors;
  }

  get hasTextErrors(): boolean {
    return Object.keys(this.textErrors).length > 0;
  }

  /** The published version has this language, but the current draft does not. */
  get canCopyPublished(): boolean {
    if (this.isSource || this.busy) {
      return false;
    }
    const row = this.rowOf(this.languageCode);
    const empty = LANGUAGE_TEXT_KEYS.every((k) => !this.text[k].trim());
    return !!row.published?.hasMessage && empty;
  }

  /** Fills the form with the published text, to review and save into the new draft. */
  copyPublished() {
    const code = this.languageCode;
    this.busy = true;
    this.noticeService.getMessage(this.projectId, this.context, code, 'PUBLISHED').subscribe(
      (res: any) => {
        this.busy = false;
        if (code !== this.languageCode) {
          return;
        }
        if (res && res.statusCode === 200 && res.data) {
          this.text = languageTextOf(res.data);
        } else {
          this.confirmationService.alert(errorOf(res, null, 'Could not load the published text'), 'error');
        }
      },
      (err: any) => {
        this.busy = false;
        this.confirmationService.alert(errorOf(null, err, 'Could not load the published text'), 'error');
      },
    );
  }

  /** Puts back the last saved text and recordings of the open language. */
  discard() {
    if (this.isSource) {
      this.fill();
    } else {
      this.text = { ...this.savedText };
    }
    this.audioChanges = noChanges();
  }

  // ---------------------------------------------------------------- recordings

  savedRef(type: NoticeAudioType): string | null {
    return audioRefOf(this.message, type);
  }

  savedUrl(type: NoticeAudioType): string | null {
    return noticeAudioUrl(this.savedRef(type));
  }

  /** The published recording, only while there is no draft (a draft has its own recordings). */
  publishedRef(type: NoticeAudioType): string | null {
    return this.hasDraft ? null : audioRefOf(this.publishedMessage, type);
  }

  publishedUrl(type: NoticeAudioType): string | null {
    return noticeAudioUrl(this.publishedRef(type));
  }

  changeOf(type: NoticeAudioType): AudioChange {
    return this.audioChanges[type];
  }

  onAudioChange(type: NoticeAudioType, change: AudioChange) {
    this.audioChanges = { ...this.audioChanges, [type]: change };
  }

  get audioDirty(): boolean {
    return NOTICE_AUDIO_TYPES.some((t) => this.audioChanges[t] !== null);
  }

  private get pendingAudio(): PendingAudio[] {
    return NOTICE_AUDIO_TYPES.map((t) => this.audioChanges[t]).filter(
      (c): c is PendingAudio => !!c && c !== 'REMOVE',
    );
  }

  get audioTooLarge(): boolean {
    return this.pendingAudio.reduce((sum, p) => sum + p.sizeBytes, 0) > SAVE_MAX_BYTES;
  }

  /** Why a recording cannot be changed now, or null. */
  audioBlockedReason(type: NoticeAudioType): string | null {
    if (this.isSource && !this.hasDraft) {
      // Save draft first saves this English text as a new draft, then the recordings into it.
      if (this.bodyMissing) {
        return 'Enter the consent message first.';
      }
    } else if (!this.canEditLanguage) {
      return 'Save the English message first.';
    }
    if (this.messageLoading) {
      return 'Loading…';
    }
    if (this.messageFailed) {
      return 'The saved recordings could not be loaded.';
    }
    if (type === 'DECLARATION') {
      const declaration = this.isSource ? this.content.declaration : this.text.declaration;
      if (!declaration?.trim()) {
        return 'Enter the patient declaration before adding its recording.';
      }
    }
    if (type === 'GUARDIAN') {
      const guardian = this.isSource
        ? this.content.representativeDeclaration
        : this.text.representativeDeclaration;
      if (!guardian?.trim()) {
        return this.isSource
          ? 'Enter a guardian / representative declaration before adding its recording.'
          : 'Enter the guardian message before adding its recording.';
      }
    }
    return null;
  }

  /** The text a recording reads was edited since it was saved. */
  audioTextEdited(type: NoticeAudioType): boolean {
    if (this.isSource) {
      const saved = this.englishEntry?.draft;
      const key = type === 'MESSAGE' ? 'body' : type === 'DECLARATION' ? 'declaration' : 'representativeDeclaration';
      return !!saved && this.content[key] !== (saved[key] || '');
    }
    const key = type === 'MESSAGE' ? 'body' : type === 'DECLARATION' ? 'declaration' : 'representativeDeclaration';
    return this.text[key] !== this.savedText[key];
  }

  // ---------------------------------------------------------------- saving

  /** The open language has changes that are not saved. */
  get unsaved(): boolean {
    return (this.isSource ? this.dirty : this.textDirty) || this.audioDirty;
  }

  get canSave(): boolean {
    if (this.busy || !this.unsaved || this.audioTooLarge) {
      return false;
    }
    if (this.isSource) {
      // With no draft, saving makes one from this text first, so the text must be valid.
      const savesText = this.dirty || !this.hasDraft;
      return !(savesText && (this.bodyMissing || !!this.grievanceError));
    }
    return this.canEditLanguage && !this.messageFailed && !this.messageLoading && !this.hasTextErrors;
  }

  save() {
    if (!this.canSave) {
      return;
    }
    if (this.isSource) {
      this.saveEnglish();
    } else if (this.hasDraft) {
      this.sendLanguage(this.text);
    } else {
      // Only the English message is published: start a draft from it, unchanged, then save this language.
      const text = { ...this.text };
      this.saveEnglishDraft(this.publishedEnglishRequest(), () => this.sendLanguage(text));
    }
  }

  /** English: the text with saveDraft (it makes the draft), then any recording changes. */
  private saveEnglish() {
    if (!this.dirty && this.hasDraft) {
      this.sendLanguage(undefined);
      return;
    }
    this.saveEnglishDraft(this.englishRequest(this.content), () => {
      this.dirty = false;
      if (this.audioDirty) {
        this.sendLanguage(undefined);
      } else {
        this.confirmationService.alert('Draft saved', 'success');
        this.refreshStatus();
      }
    });
  }

  private englishRequest(content: ConsentNoticeContent) {
    return {
      ...content,
      grievanceInfo: grievanceLine(content.grievance) || content.grievanceInfo,
      projectId: this.projectId,
      serviceProviderId: this.serviceProviderId,
      context: this.context,
      languageCode: SOURCE_LANGUAGE,
      savedBy: this.userName,
    };
  }

  /** The published English message as it is, to start a new draft from it. */
  private publishedEnglishRequest() {
    return this.englishRequest(contentOf(this.englishEntry?.published ?? null));
  }

  /** saveDraft: makes or updates the English draft, then runs {@code next}. */
  private saveEnglishDraft(request: any, next: () => void) {
    this.busy = true;
    this.consentConfigService
      .saveNoticeDraft(request)
      .subscribe(
        (res: any) => {
          this.busy = false;
          if (res && res.statusCode === 200 && res.data) {
            this.replace(this.toEntry(res.data));
            next();
          } else {
            this.confirmationService.alert(errorOf(res, null, 'Could not save the draft'), 'error');
          }
        },
        (err: any) => {
          this.busy = false;
          this.confirmationService.alert(errorOf(null, err, 'Could not save the draft'), 'error');
        },
      );
  }

  /** saveLanguage: the text (not for English) and the recording changes, all or nothing. */
  private sendLanguage(text: LanguageText | undefined) {
    const code = this.languageCode;
    const audio: Partial<Record<NoticeAudioType, AudioFile>> = {};
    const removeAudio: NoticeAudioType[] = [];
    NOTICE_AUDIO_TYPES.forEach((t) => {
      const change = this.audioChanges[t];
      if (change === 'REMOVE') {
        removeAudio.push(t);
      } else if (change) {
        audio[t] = { blob: change.blob, fileName: change.fileName };
      }
    });
    this.busy = true;
    this.noticeService
      .saveLanguage({
        projectId: this.projectId,
        context: this.context,
        languageCode: code,
        createdBy: this.userName,
        text: text ? { ...text } : undefined,
        audio,
        removeAudio,
      })
      .subscribe(
        (res: any) => {
          this.busy = false;
          if (res && res.statusCode === 200 && res.data) {
            if (code === this.languageCode) {
              this.message = res.data;
              this.audioChanges = noChanges();
              if (!this.isSource) {
                this.setText(languageTextOf(res.data));
              }
            }
            this.confirmationService.alert(
              code === SOURCE_LANGUAGE ? 'Draft saved' : `${this.nameOf(code)} saved in the draft`,
              'success',
            );
            this.refreshStatus();
          } else {
            this.confirmationService.alert(errorOf(res, null, 'Could not save'), 'error');
          }
        },
        (err: any) => {
          this.busy = false;
          this.confirmationService.alert(errorOf(null, err, 'Could not save'), 'error');
        },
      );
  }

  // ---------------------------------------------------------------- publish

  /** Publish sends what is saved, so nothing may be unsaved and every saved language complete. */
  get canPublish(): boolean {
    return (
      !this.busy &&
      !this.unsaved &&
      !!this.englishEntry?.draft &&
      !this.declarationMissing &&
      !this.grievanceError &&
      this.incompleteLanguages.length === 0
    );
  }

  get publishHint(): string {
    if (this.busy) {
      return '';
    }
    if (this.unsaved) {
      return `Save ${this.currentLanguageName} before publishing`;
    }
    if (!this.englishEntry?.draft) {
      return this.englishEntry?.published
        ? 'Change the English message and save it to start a new version'
        : 'Save the English message before publishing';
    }
    if (this.declarationMissing) {
      return 'Enter the English patient declaration and save it';
    }
    if (this.grievanceError) {
      return 'Fix the grievance contact and save it';
    }
    const incomplete = this.incompleteLanguages.map((c) => this.nameOf(c));
    return incomplete.length
      ? `Enter the message and the patient declaration in ${listOf(incomplete)}`
      : '';
  }

  publish() {
    if (!this.canPublish) {
      return;
    }
    const going = listOf(this.languagesInDraft.map((c) => this.nameOf(c)));
    const left = this.languagesNotInDraft.map((c) => this.nameOf(c));
    const base = this.requireReconsent
      ? `Publish ${going} together? Field staff will show them from the next consent, and patients who already consented will be asked again on their next visit.`
      : `Publish ${going} together? Field staff will show them from the next consent.`;
    const missing = left.length
      ? ` ${listOf(left)} ${left.length > 1 ? 'have' : 'has'} no message in this draft and will not be shown.`
      : '';
    this.confirmationService
      .confirm('Confirm', `${base}${missing}`, 'Publish', 'Cancel')
      .subscribe((ok) => {
        if (ok) {
          this.sendPublish();
        }
      });
  }

  private sendPublish() {
    this.busy = true;
    this.consentConfigService
      .publishNotice({
        projectId: this.projectId,
        serviceProviderId: this.serviceProviderId,
        context: this.context,
        languageCode: SOURCE_LANGUAGE,
        requireReconsent: this.requireReconsent,
        publishedBy: this.userName,
        // Every language saved in the draft goes live with English; nothing is machine translated.
        translateTo: [],
      })
      .subscribe(
        (res: any) => {
          this.busy = false;
          if (res && res.statusCode === 200 && res.data) {
            const entry = this.toEntry(res.data, 'published');
            this.confirmationService.alert(
              entry.published?.version
                ? `Published, version ${entry.published.version}`
                : 'Published',
              'success',
            );
            this.load();
          } else {
            this.confirmationService.alert(errorOf(res, null, 'Could not publish'), 'error');
          }
        },
        (err: any) => {
          this.busy = false;
          this.confirmationService.alert(errorOf(null, err, 'Could not publish'), 'error');
        },
      );
  }

  /**
   * The English entry a save or publish returned. Accepts a full entry ({ draft, published }) or
   * just the saved draft or published message, keeping the other half from what is loaded.
   */
  private toEntry(data: any, saved: 'draft' | 'published' = 'draft'): ConsentNoticeEntry {
    const existing = this.englishEntry;
    const base: ConsentNoticeEntry = {
      projectId: this.projectId,
      context: this.context,
      languageCode: SOURCE_LANGUAGE,
      draft: existing?.draft ?? null,
      published: existing?.published ?? null,
    };
    if (data && ('draft' in data || 'published' in data)) {
      return { ...base, ...data, context: data.context || this.context, languageCode: SOURCE_LANGUAGE };
    }
    return saved === 'draft' ? { ...base, draft: data } : { ...base, draft: null, published: data };
  }

  private replace(entry: ConsentNoticeEntry) {
    this.entries = this.entries
      .filter((e) => !(e.context === entry.context && e.languageCode === entry.languageCode))
      .concat(entry);
  }
}
