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
import { fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { environment } from 'src/environments/environment';
import {
  audioRefOf,
  ConsentNoticeService,
  languageTextOf,
  NoticeMessage,
  saveLanguageForm,
  sha256Hex,
  noticeAudioUrl,
} from './consent-notice.service';

// SHA-256 of the three bytes "abc".
const ABC_SHA256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

describe('consent notice helpers', () => {
  it('hashes a file as 64 hex characters', async () => {
    expect(await sha256Hex(new Blob(['abc']))).toBe(ABC_SHA256);
  });

  it('hashes with crypto-js where crypto.subtle is missing (plain HTTP)', async () => {
    // Hide the prototype getter on this instance, then remove the override.
    Object.defineProperty(crypto, 'subtle', { value: undefined, configurable: true });
    try {
      expect(await sha256Hex(new Blob(['abc']))).toBe(ABC_SHA256);
    } finally {
      delete (crypto as any).subtle;
    }
    expect(crypto.subtle).toBeDefined();
  });

  it('builds the saveLanguage form: message JSON, each recording with its hash, removals', async () => {
    const form = await saveLanguageForm({
      projectId: 3,
      context: 'REGISTRATION',
      languageCode: 'hi',
      createdBy: 'padmin',
      text: { ...languageTextOf(null), body: 'संदेश', declaration: 'घोषणा' },
      audio: { DECLARATION: { blob: new Blob(['abc'], { type: 'audio/ogg' }), fileName: 'd.ogg' } },
      removeAudio: ['GUARDIAN'],
    });
    const message = JSON.parse(form.get('message') as string);
    expect(message).toEqual(
      jasmine.objectContaining({
        projectId: 3,
        context: 'REGISTRATION',
        languageCode: 'hi',
        createdBy: 'padmin',
        body: 'संदेश',
        declaration: 'घोषणा',
        helplineScript: '',
      }),
    );
    expect((form.get('declarationAudio') as File).name).toBe('d.ogg');
    expect(form.get('declarationAudioSha256')).toBe(ABC_SHA256);
    expect(form.has('messageAudio')).toBeFalse();
    expect(form.has('guardianAudio')).toBeFalse();
    expect(form.get('removeAudio')).toBe('GUARDIAN');
  });

  it('sends only the identifying fields and recordings for English', async () => {
    const form = await saveLanguageForm({
      projectId: 3,
      context: 'REGISTRATION',
      languageCode: 'en',
      createdBy: 'padmin',
      audio: { MESSAGE: { blob: new Blob(['abc']), fileName: 'm.mp3' } },
    });
    expect(JSON.parse(form.get('message') as string)).toEqual({
      projectId: 3,
      context: 'REGISTRATION',
      languageCode: 'en',
      createdBy: 'padmin',
    });
    expect(form.get('messageAudioSha256')).toBe(ABC_SHA256);
    expect(form.has('removeAudio')).toBeFalse();
  });

  it('reads the saved recording of each type', () => {
    const m = {
      audioRef: '11/hi-message.mp3',
      declarationAudioRef: null,
      representativeDeclarationAudioRef: '11/hi-guardian.mp3',
    } as NoticeMessage;
    expect(audioRefOf(m, 'MESSAGE')).toBe('11/hi-message.mp3');
    expect(audioRefOf(m, 'DECLARATION')).toBeNull();
    expect(audioRefOf(m, 'GUARDIAN')).toBe('11/hi-guardian.mp3');
    expect(audioRefOf(null, 'MESSAGE')).toBeNull();
  });

  it('fills missing text fields with empty strings', () => {
    expect(languageTextOf({ body: 'x' })).toEqual({
      body: 'x',
      dataItems: '',
      retention: '',
      recipients: '',
      withdrawalInfo: '',
      grievanceInfo: '',
      declaration: '',
      representativeDeclaration: '',
      helplineScript: '',
    });
  });
});

describe('ConsentNoticeService', () => {
  let service: ConsentNoticeService;
  let http: HttpTestingController;
  const ok = { data: {}, statusCode: 200, errorMessage: 'Success' };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(ConsentNoticeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function expectPost(url: string, body: any) {
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush(ok);
  }

  it('loads the languages', () => {
    service.getLanguages().subscribe();
    expectPost(environment.getConsentNoticeLanguages, {});
  });

  it('loads the status grid of a project and context', () => {
    service.getMessages(3, 'REGISTRATION').subscribe();
    expectPost(environment.getConsentNoticeMessages, { projectId: 3, context: 'REGISTRATION' });
  });

  it('loads one language of the draft or the published version', () => {
    service.getMessage(3, 'REGISTRATION', 'hi', 'DRAFT').subscribe();
    expectPost(environment.getConsentNoticeMessage, {
      projectId: 3,
      context: 'REGISTRATION',
      languageCode: 'hi',
      version: 'DRAFT',
    });
  });

  it('saves a language as multipart form data without setting the Content-Type', fakeAsync(() => {
    let answer: any;
    service
      .saveLanguage({ projectId: 3, context: 'REGISTRATION', languageCode: 'hi', createdBy: 'padmin' })
      .subscribe((r) => (answer = r));
    flushMicrotasks();
    const req = http.expectOne(environment.saveConsentNoticeLanguage);
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBeTrue();
    expect(req.request.headers.has('Content-Type')).toBeFalse();
    req.flush(ok);
    expect(answer).toEqual(ok);
  }));

  describe('noticeAudioUrl', () => {
    it('joins the recording address and the stored reference, as Consent-API does', () => {
      expect(noticeAudioUrl('11/hi-message-3f2a.mp3', 'https://x.org/consent-audio/')).toBe(
        'https://x.org/consent-audio/11/hi-message-3f2a.mp3',
      );
      expect(noticeAudioUrl('/11/a b.mp3', 'https://x.org/audio')).toBe('https://x.org/audio/11/a%20b.mp3');
    });

    it('gives no link without an address or reference, or for a reference that is not a plain path', () => {
      expect(noticeAudioUrl('11/a.mp3', '')).toBeNull();
      expect(noticeAudioUrl(null, 'https://x.org')).toBeNull();
      expect(noticeAudioUrl('https://evil.org/a.mp3', 'https://x.org')).toBeNull();
      expect(noticeAudioUrl('//evil.org/a.mp3', 'https://x.org')).toBeNull();
      expect(noticeAudioUrl('11/../secret', 'https://x.org')).toBeNull();
      expect(noticeAudioUrl('11/a.mp3')).toBeNull();
    });
  });
});
