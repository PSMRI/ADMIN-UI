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
import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import * as CryptoJS from 'crypto-js';
import { from, Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import { ConsentContext } from './consent-configuration.service';

// Admin-API consent messages and recordings per language
// ("Consent message configuration: Admin-UI and app API changes", 21 Dec 2026).

/** The three recordings of a language: the message, the patient declaration, the guardian message. */
export type NoticeAudioType = 'MESSAGE' | 'DECLARATION' | 'GUARDIAN';

export const NOTICE_AUDIO_TYPES: NoticeAudioType[] = [
  'MESSAGE',
  'DECLARATION',
  'GUARDIAN',
];

/** Multipart part name of each recording in saveLanguage. */
export const AUDIO_PART: Record<NoticeAudioType, string> = {
  MESSAGE: 'messageAudio',
  DECLARATION: 'declarationAudio',
  GUARDIAN: 'guardianAudio',
};

/** getLanguages: an active language in display order. */
export interface NoticeLanguage {
  languageCode: string;
  languageName: string;
  nativeName: string;
  script?: string;
  textDirection: 'LTR' | 'RTL';
  mandatory: boolean;
  displayRank?: number;
}

/** What a language has in one version (getMessages). */
export interface LanguageFlags {
  hasMessage: boolean;
  hasDeclaration: boolean;
  hasGuardianMessage: boolean;
  hasMessageAudio: boolean;
  hasDeclarationAudio: boolean;
  hasGuardianAudio: boolean;
  machineTranslated: boolean;
}

export interface NoticeVersionRef {
  noticeVersionId: string;
  versionNo: number;
}

/** getMessages: the status grid of one project and context. */
export interface NoticeMessagesStatus {
  projectId: number;
  context: ConsentContext;
  draft: NoticeVersionRef | null;
  published: NoticeVersionRef | null;
  languages: {
    languageCode: string;
    languageName: string;
    draft: LanguageFlags | null;
    published: LanguageFlags | null;
  }[];
}

/** The text of a message in one language (not English, which is saved with saveDraft). */
export interface LanguageText {
  body: string;
  dataItems: string;
  retention: string;
  recipients: string;
  withdrawalInfo: string;
  grievanceInfo: string;
  declaration: string;
  representativeDeclaration: string;
  helplineScript: string;
}

export const LANGUAGE_TEXT_KEYS: (keyof LanguageText)[] = [
  'body',
  'dataItems',
  'retention',
  'recipients',
  'withdrawalInfo',
  'grievanceInfo',
  'declaration',
  'representativeDeclaration',
  'helplineScript',
];

export function emptyLanguageText(): LanguageText {
  const text = {} as LanguageText;
  LANGUAGE_TEXT_KEYS.forEach((k) => (text[k] = ''));
  return text;
}

/** The text of a getMessage answer; missing fields become empty. */
export function languageTextOf(source: Partial<LanguageText> | null | undefined): LanguageText {
  const text = emptyLanguageText();
  LANGUAGE_TEXT_KEYS.forEach((k) => (text[k] = (source && source[k]) || ''));
  return text;
}

export type MessageVersion = 'DRAFT' | 'PUBLISHED';

/** getMessage / saveLanguage answer: one language of one version. */
export interface NoticeMessage extends Partial<LanguageText> {
  projectId: number;
  context: ConsentContext;
  version: MessageVersion;
  noticeVersionId: string | null;
  versionNo: number | null;
  languageCode: string;
  languageName?: string;
  audioRef: string | null;
  declarationAudioRef: string | null;
  representativeDeclarationAudioRef: string | null;
  textHash?: string | null;
  machineTranslated?: boolean;
  modifiedBy?: string | null;
  lastModDate?: string | null;
}

/** The saved recording of each type in a getMessage answer. */
export function audioRefOf(message: NoticeMessage | null, type: NoticeAudioType): string | null {
  if (!message) {
    return null;
  }
  if (type === 'MESSAGE') {
    return message.audioRef || null;
  }
  return type === 'DECLARATION'
    ? message.declarationAudioRef || null
    : message.representativeDeclarationAudioRef || null;
}

/**
 * The playable link of a stored recording ("11/hi-message-3f2a9c0d1e4b.mp3"), as Consent-API builds it for the
 * apps: the configured base, then the reference. Null when either is missing, or the reference is not a plain path.
 */
export function noticeAudioUrl(ref: string | null | undefined, base: string = audioBase()): string | null {
  if (!ref || !base || /^[a-z]+:|^\/\/|\.\./i.test(ref)) {
    return null;
  }
  const path = ref
    .replace(/^\/+/, '')
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${base.replace(/\/+$/, '')}/${path}`;
}

function audioBase(): string {
  return (environment as { consentNoticeAudioBaseUrl?: string }).consentNoticeAudioBaseUrl || '';
}

/** A recording chosen on the screen, to send with saveLanguage. */
export interface AudioFile {
  blob: Blob;
  fileName: string;
}

export interface SaveLanguageRequest {
  projectId: number;
  context: ConsentContext;
  languageCode: string;
  createdBy: string;
  /** The text; left out for English, whose text is saved with saveDraft. */
  text?: LanguageText;
  audio?: Partial<Record<NoticeAudioType, AudioFile>>;
  removeAudio?: NoticeAudioType[];
}

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

function readBytes(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * SHA-256 of a file as 64 hex characters, which the server checks against the upload.
 * crypto.subtle exists only on HTTPS or localhost; plain-HTTP servers use crypto-js.
 */
export async function sha256Hex(blob: Blob): Promise<string> {
  const bytes = await readBytes(blob);
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined;
  if (subtle) {
    return hex(await subtle.digest('SHA-256', bytes));
  }
  const words = CryptoJS.lib.WordArray.create(bytes as any);
  return CryptoJS.SHA256(words).toString(CryptoJS.enc.Hex);
}

/** Builds the saveLanguage form: the message JSON, then each recording with its hash. */
export async function saveLanguageForm(req: SaveLanguageRequest): Promise<FormData> {
  const message: Record<string, unknown> = {
    projectId: req.projectId,
    context: req.context,
    languageCode: req.languageCode,
    createdBy: req.createdBy,
    ...(req.text || {}),
  };
  const form = new FormData();
  form.append('message', JSON.stringify(message));
  for (const type of NOTICE_AUDIO_TYPES) {
    const file = req.audio?.[type];
    if (file) {
      form.append(AUDIO_PART[type], file.blob, file.fileName);
      form.append(`${AUDIO_PART[type]}Sha256`, await sha256Hex(file.blob));
    }
  }
  if (req.removeAudio && req.removeAudio.length > 0) {
    form.append('removeAudio', req.removeAudio.join(','));
  }
  return form;
}

@Injectable({
  providedIn: 'root',
})
export class ConsentNoticeService {
  constructor(private http: HttpClient) {}

  /** The 23 active languages in display order, with native name and text direction. */
  getLanguages(): Observable<any> {
    return this.http.post(environment.getConsentNoticeLanguages, {});
  }

  /** The status grid: draft and published version, and what each language has in them. */
  getMessages(projectId: number, context: ConsentContext): Observable<any> {
    return this.http.post(environment.getConsentNoticeMessages, { projectId, context });
  }

  /** One language's text and recordings in the draft or the published version. */
  getMessage(
    projectId: number,
    context: ConsentContext,
    languageCode: string,
    version: MessageVersion,
  ): Observable<any> {
    return this.http.post(environment.getConsentNoticeMessage, {
      projectId,
      context,
      languageCode,
      version,
    });
  }

  /**
   * Saves a language's text and recordings into the draft in one call; all or nothing. The browser
   * sets the multipart Content-Type with its boundary.
   */
  saveLanguage(req: SaveLanguageRequest): Observable<any> {
    return from(saveLanguageForm(req)).pipe(
      switchMap((form) => this.http.post(environment.saveConsentNoticeLanguage, form)),
    );
  }
}
