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
import { of, throwError } from 'rxjs';
import { MaterialModule } from 'src/app/core/material.module';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import {
  ConsentMessageAudioComponent,
  PendingAudio,
} from '../consent-message-audio/consent-message-audio.component';
import {
  ConsentConfigurationService,
  ConsentNoticeEntry,
} from '../services/consent-configuration.service';
import {
  ConsentNoticeService,
  LanguageFlags,
  NoticeMessage,
  NoticeMessagesStatus,
} from '../services/consent-notice.service';
import {
  ConsentMessageComponent,
  grievanceLine,
  isValidPhone,
  listOf,
  PHONE_ERROR,
} from './consent-message.component';

const text = {
  body: 'We ask for your consent.\n\nYou can withdraw it at any visit.',
  dataItems: 'Name, phone',
  retention: '',
  recipients: '',
  withdrawalInfo: '',
  grievanceInfo: '',
  declaration: 'I agree to the use of my data.',
  representativeDeclaration: '',
  grievance: {
    officerName: '',
    phone: '',
    email: '',
    address: '',
    officeHours: '',
  },
};

function published(): ConsentNoticeEntry {
  return {
    projectId: 12,
    context: 'REGISTRATION',
    languageCode: 'en',
    draft: null,
    published: {
      ...text,
      noticeVersionId: 101,
      version: 1,
      publishedBy: 'padmin1',
      publishedAt: '2026-10-29T10:00:00+05:30',
    },
  };
}

function drafted(): ConsentNoticeEntry {
  return {
    ...published(),
    draft: {
      ...text,
      body: 'New text',
      savedBy: 'padmin1',
      savedAt: '2026-10-29T11:00:00+05:30',
    },
  };
}

function flags(extra: Partial<LanguageFlags> = {}): LanguageFlags {
  return {
    hasMessage: true,
    hasDeclaration: true,
    hasGuardianMessage: false,
    hasMessageAudio: false,
    hasDeclarationAudio: false,
    hasGuardianAudio: false,
    machineTranslated: false,
    ...extra,
  };
}

function status(
  languages: NoticeMessagesStatus['languages'] = [],
  draft = true,
): NoticeMessagesStatus {
  return {
    projectId: 12,
    context: 'REGISTRATION',
    draft: draft ? { noticeVersionId: '11', versionNo: 2 } : null,
    published: { noticeVersionId: '9', versionNo: 1 },
    languages,
  };
}

function hiMessage(extra: Partial<NoticeMessage> = {}): NoticeMessage {
  return {
    projectId: 12,
    context: 'REGISTRATION',
    version: 'DRAFT',
    noticeVersionId: '11',
    versionNo: 2,
    languageCode: 'hi',
    languageName: 'Hindi',
    body: 'हम आपकी सहमति चाहते हैं।',
    declaration: 'मैं सहमत हूँ।',
    audioRef: '11/hi-message-3f2a.mp3',
    declarationAudioRef: null,
    representativeDeclarationAudioRef: null,
    machineTranslated: false,
    ...extra,
  };
}

function clip(size = 2048): PendingAudio {
  return {
    blob: new Blob(['x']),
    fileName: 'hi-message.mp3',
    contentType: 'audio/mpeg',
    sizeBytes: size,
    durationSeconds: 30,
    source: 'UPLOAD',
    url: 'blob:x',
  };
}

describe('ConsentMessageComponent', () => {
  let fixture: ComponentFixture<ConsentMessageComponent>;
  let component: ConsentMessageComponent;
  let service: jasmine.SpyObj<ConsentConfigurationService>;
  let notices: jasmine.SpyObj<ConsentNoticeService>;
  let dialogs: jasmine.SpyObj<ConfirmationDialogsService>;

  function create(
    entries: ConsentNoticeEntry[] = [published()],
    grid: NoticeMessagesStatus | null = null,
    languages: string[] = [],
  ) {
    service.fetchNotices.and.returnValue(of({ statusCode: 200, data: entries }));
    const hasDraft = entries.some((e) => e.languageCode === 'en' && !!e.draft);
    notices.getMessages.and.returnValue(
      of({ statusCode: 200, data: grid || status([], hasDraft) }),
    );
    fixture = TestBed.createComponent(ConsentMessageComponent);
    component = fixture.componentInstance;
    component.serviceProviderId = 1;
    component.userName = 'padmin1';
    component.projectId = 12;
    component.languages = languages;
    component.ngOnChanges({ projectId: {} as never });
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function open(code: string) {
    component.selectLanguage(code);
    fixture.detectChanges();
  }

  beforeEach(() => {
    service = jasmine.createSpyObj('ConsentConfigurationService', [
      'fetchNotices',
      'saveNoticeDraft',
      'publishNotice',
    ]);
    notices = jasmine.createSpyObj('ConsentNoticeService', [
      'getLanguages',
      'getMessages',
      'getMessage',
      'saveLanguage',
    ]);
    notices.getLanguages.and.returnValue(
      of({
        statusCode: 200,
        data: [
          { languageCode: 'en', languageName: 'English', nativeName: 'English', textDirection: 'LTR', mandatory: true },
          { languageCode: 'hi', languageName: 'Hindi', nativeName: 'हिन्दी', textDirection: 'LTR', mandatory: true },
          { languageCode: 'ur', languageName: 'Urdu', nativeName: 'اردو', textDirection: 'RTL', mandatory: false },
        ],
      }),
    );
    notices.getMessage.and.returnValue(of({ statusCode: 200, data: hiMessage() }));
    dialogs = jasmine.createSpyObj('ConfirmationDialogsService', ['alert', 'confirm']);
    TestBed.configureTestingModule({
      declarations: [ConsentMessageComponent, ConsentMessageAudioComponent],
      imports: [MaterialModule, FormsModule, NoopAnimationsModule],
      providers: [
        { provide: ConsentConfigurationService, useValue: service },
        { provide: ConsentNoticeService, useValue: notices },
        { provide: ConfirmationDialogsService, useValue: dialogs },
      ],
    });
  });

  describe('loading', () => {
    it("loads the English messages, the status grid and the languages", () => {
      create();
      expect(service.fetchNotices).toHaveBeenCalledWith(12, 1);
      expect(notices.getMessages).toHaveBeenCalledWith(12, 'REGISTRATION');
      expect(notices.getLanguages).toHaveBeenCalled();
      expect(component.languageCode).toBe('en');
      expect(component.content.body).toBe(text.body);
      expect(component.statusText(component.englishEntry)).toBe('Published v1');
    });

    it('prefers the saved English draft over the published text', () => {
      create([drafted()]);
      expect(component.content.body).toBe('New text');
      expect(component.statusText(component.englishEntry)).toBe(
        'Published v1, unpublished changes',
      );
    });

    it('explains which message field staff see until one is published', () => {
      create([]);
      expect(component.statusText(component.englishEntry)).toBe('Not set');
      expect(el().textContent).toContain('field staff see the central consent message');
    });

    it('shows a retry when the messages or the grid cannot be loaded', () => {
      service.fetchNotices.and.returnValue(throwError(() => ({})));
      fixture = TestBed.createComponent(ConsentMessageComponent);
      component = fixture.componentInstance;
      component.projectId = 12;
      component.load();
      fixture.detectChanges();
      expect(component.loadFailed).toBeTrue();
      expect(el().querySelector('.consent-message-retry')).not.toBeNull();
      service.fetchNotices.and.returnValue(of({ statusCode: 5000 }));
      component.load();
      expect(component.loadFailed).toBeTrue();

      create();
      notices.getMessages.and.returnValue(throwError(() => ({})));
      component.refreshStatus();
      fixture.detectChanges();
      expect(component.statusFailed).toBeTrue();
      expect(el().querySelector('.consent-message-status-retry')).not.toBeNull();
    });

    it('loads the English draft for its recordings', () => {
      create([drafted()]);
      expect(notices.getMessage).toHaveBeenCalledWith(12, 'REGISTRATION', 'en', 'DRAFT');
    });

    it('does not ask for a draft that does not exist, and shows the published recordings', () => {
      create([published()], status([], false));
      expect(notices.getMessage).not.toHaveBeenCalledWith(12, 'REGISTRATION', 'en', 'DRAFT');
      expect(notices.getMessage).toHaveBeenCalledWith(12, 'REGISTRATION', 'en', 'PUBLISHED');
      expect(component.publishedRef('MESSAGE')).toBe('11/hi-message-3f2a.mp3');
      expect(component.savedRef('MESSAGE')).toBeNull();
      fixture.detectChanges();
      const shown = el().querySelector('.consent-message-notice .cma-published')!;
      expect(shown.textContent).toContain('Published');
      expect(shown.textContent).toContain('hi-message-3f2a.mp3');
    });

    it('shows no published recordings once a draft exists', () => {
      create([drafted()]);
      expect(notices.getMessage).not.toHaveBeenCalledWith(12, 'REGISTRATION', 'en', 'PUBLISHED');
      expect(component.publishedRef('MESSAGE')).toBeNull();
    });
  });

  describe('language cards', () => {
    it('has a card for each project language with where it stands', () => {
      create(
        [drafted()],
        status([
          { languageCode: 'hi', languageName: 'Hindi', draft: flags({ hasMessageAudio: true, hasDeclarationAudio: true }), published: null },
          { languageCode: 'kn', languageName: 'Kannada', draft: null, published: flags() },
          { languageCode: 'ta', languageName: 'Tamil', draft: flags({ hasDeclaration: false }), published: null },
          { languageCode: 'te', languageName: 'Telugu', draft: flags(), published: null },
        ]),
        ['kn', 'ta', 'te', 'ml'],
      );
      const cards = el().querySelectorAll('.consent-message-lang');
      expect(cards.length).toBe(6);
      expect(component.languageStatus('en').label).toBe('Unpublished changes');
      expect(component.languageStatus('hi').label).toBe('Saved, 2 recordings');
      expect(component.languageStatus('kn').label).toBe('Not in this draft');
      expect(component.languageStatus('ta').label).toBe('Incomplete');
      expect(component.languageStatus('te').label).toBe('Saved, no audio');
      expect(component.languageStatus('ml').label).toBe('Not added');
      expect(component.audioSummary).toBe('Audio saved for 1 of 5 languages');
      expect(component.versionLine).toBe('Draft v2 · Published v1');
    });

    it('labels English by its draft and published state', () => {
      create([]);
      expect(component.languageStatus('en').label).toBe('Not published');
      create();
      expect(component.languageStatus('en').label).toBe('Published');
    });

    it('works out English from its saved message when the server leaves it out', () => {
      const entry = drafted();
      entry.draft!.representativeDeclaration = 'Guardian agrees';
      create([entry]);
      expect(component.rowOf('en').draft).toEqual(
        jasmine.objectContaining({ hasMessage: true, hasDeclaration: true, hasGuardianMessage: true }),
      );
    });

    it('lists the languages missing from the draft or incomplete', () => {
      create(
        [drafted()],
        status([
          { languageCode: 'hi', languageName: 'Hindi', draft: flags({ machineTranslated: true }), published: null },
          { languageCode: 'ta', languageName: 'Tamil', draft: flags({ hasDeclaration: false }), published: null },
        ]),
        ['kn', 'ta'],
      );
      expect(component.languagesNotInDraft).toEqual(['kn']);
      expect(component.incompleteLanguages).toEqual(['ta']);
      expect(component.languagesInDraft).toEqual(['en', 'hi', 'ta']);
    });

    it('opens a language from its card', () => {
      create([drafted()]);
      const cards = el().querySelectorAll<HTMLButtonElement>('.consent-message-lang');
      cards[1].click();
      expect(component.languageCode).toBe('hi');
      expect(notices.getMessage).toHaveBeenCalledWith(12, 'REGISTRATION', 'hi', 'DRAFT');
    });
  });

  describe('another language', () => {
    beforeEach(() => {
      create([drafted()], status([{ languageCode: 'hi', languageName: 'Hindi', draft: flags(), published: null }]));
      open('hi');
    });

    it('lays out its boxes like English, with a recording in each', () => {
      const notice = el().querySelector('.consent-message-notice')!;
      const declarations = el().querySelector('.consent-message-declaration')!;
      expect(notice.querySelectorAll('.consent-message-notice-fields textarea').length).toBe(component.details.length);
      expect(notice.querySelectorAll('app-consent-message-audio').length).toBe(1);
      expect(declarations.querySelectorAll('app-consent-message-audio').length).toBe(2);
      expect(el().querySelector('.consent-message-save')!.textContent).toContain('Save Hindi');
    });

    it('shows its saved text in editable fields, with the English beside it', () => {
      expect(component.isSource).toBeFalse();
      expect(component.text.body).toBe('हम आपकी सहमति चाहते हैं।');
      const body = el().querySelector('textarea[name="consent-language-body"]') as HTMLTextAreaElement;
      expect(body.getAttribute('lang')).toBe('hi');
      expect(body.getAttribute('dir')).toBe('ltr');
      expect(el().querySelector('.consent-message-english')!.textContent).toContain('New text');
      expect(component.savedRef('MESSAGE')).toBe('11/hi-message-3f2a.mp3');
      expect(el().querySelectorAll('app-consent-message-audio').length).toBe(3);
      expect(el().textContent).toContain('Save Hindi');
      expect(el().querySelector('.consent-message-notice')?.getAttribute('lang')).toBe('hi');
    });

    it('saves the text and the recording changes in one call', () => {
      component.text.body = 'नया संदेश';
      component.onAudioChange('DECLARATION', clip());
      component.onAudioChange('MESSAGE', 'REMOVE');
      expect(component.unsaved).toBeTrue();
      expect(component.canSave).toBeTrue();
      const saved = hiMessage({ body: 'नया संदेश', audioRef: null, declarationAudioRef: '11/hi-declaration.mp3' });
      notices.saveLanguage.and.returnValue(of({ statusCode: 200, data: saved }));
      component.save();
      const req = notices.saveLanguage.calls.mostRecent().args[0];
      expect(req).toEqual(
        jasmine.objectContaining({ projectId: 12, context: 'REGISTRATION', languageCode: 'hi', createdBy: 'padmin1' }),
      );
      expect(req.text!.body).toBe('नया संदेश');
      expect(req.text!.declaration).toBe('मैं सहमत हूँ।');
      expect(req.audio!.DECLARATION!.fileName).toBe('hi-message.mp3');
      expect(req.removeAudio).toEqual(['MESSAGE']);
      expect(component.unsaved).toBeFalse();
      expect(component.savedRef('DECLARATION')).toBe('11/hi-declaration.mp3');
      expect(dialogs.alert).toHaveBeenCalledWith('Hindi saved in the draft', 'success');
      expect(notices.getMessages).toHaveBeenCalledTimes(2);
    });

    it('needs the message; the declaration can come later', () => {
      component.text.body = ' ';
      component.text.declaration = '';
      fixture.detectChanges();
      expect(component.textErrors.body).toContain('Enter the consent message in Hindi');
      expect(component.canSave).toBeFalse();
      component.text.body = 'हम आपकी सहमति चाहते हैं।';
      component.onAudioChange('MESSAGE', clip());
      fixture.detectChanges();
      expect(component.textErrors.declaration).toBeUndefined();
      expect(component.canSave).toBeTrue();
      expect(el().querySelector('.consent-message-no-declaration')!.textContent).toContain(
        'add the patient declaration before publishing',
      );
      expect(component.audioBlockedReason('MESSAGE')).toBeNull();
      expect(component.audioBlockedReason('DECLARATION')).toBe(
        'Enter the patient declaration before adding its recording.',
      );
      notices.saveLanguage.and.returnValue(of({ statusCode: 200, data: hiMessage({ declaration: '' }) }));
      component.save();
      const req = notices.saveLanguage.calls.mostRecent().args[0];
      expect(req.text!.declaration).toBe('');
      expect(req.audio!.MESSAGE).toBeDefined();
    });

    it('needs a guardian message when the English draft has one', () => {
      component.englishEntry!.draft!.representativeDeclaration = 'Guardian agrees';
      component.text.body = 'x';
      expect(component.guardianRequired).toBeTrue();
      expect(component.textErrors.representativeDeclaration).toContain('guardian message');
      component.text.representativeDeclaration = 'अभिभावक सहमत';
      expect(component.canSave).toBeTrue();
    });

    it('limits the length of each field', () => {
      component.text.body = 'x'.repeat(20001);
      component.text.helplineScript = 'x'.repeat(4001);
      expect(component.textErrors.body).toContain('20000');
      expect(component.textErrors.helplineScript).toContain('4000');
    });

    it('allows a guardian recording only with a guardian message', () => {
      expect(component.audioBlockedReason('GUARDIAN')).toContain('guardian message');
      component.text.representativeDeclaration = 'अभिभावक';
      expect(component.audioBlockedReason('GUARDIAN')).toBeNull();
      expect(component.audioBlockedReason('MESSAGE')).toBeNull();
    });

    it('warns a recording when the text it reads was edited', () => {
      expect(component.audioTextEdited('MESSAGE')).toBeFalse();
      component.text.body = 'बदला';
      expect(component.audioTextEdited('MESSAGE')).toBeTrue();
      expect(component.audioTextEdited('DECLARATION')).toBeFalse();
    });

    it('refuses recordings over 20 MB in one save', () => {
      component.onAudioChange('MESSAGE', clip(11 * 1024 * 1024));
      component.onAudioChange('DECLARATION', clip(10 * 1024 * 1024));
      fixture.detectChanges();
      expect(component.audioTooLarge).toBeTrue();
      expect(component.canSave).toBeFalse();
      expect(el().textContent).toContain('more than 20 MB');
    });

    it('shows the server reason and keeps the edits when saving fails', () => {
      component.text.body = 'नया';
      notices.saveLanguage.and.returnValue(
        of({ statusCode: 5000, errorMessage: 'declaration (patient declaration) is required' }),
      );
      component.save();
      expect(dialogs.alert).toHaveBeenCalledWith('declaration (patient declaration) is required', 'error');
      expect(component.text.body).toBe('नया');
      notices.saveLanguage.and.returnValue(throwError(() => ({ error: { errorMessage: 'Save the English message first' } })));
      component.save();
      expect(dialogs.alert).toHaveBeenCalledWith('Save the English message first', 'error');
      expect(component.busy).toBeFalse();
    });

    it('discards edits and recording changes', () => {
      component.text.body = 'बदला';
      component.onAudioChange('MESSAGE', 'REMOVE');
      component.discard();
      expect(component.text.body).toBe('हम आपकी सहमति चाहते हैं।');
      expect(component.audioDirty).toBeFalse();
    });

    it('asks before leaving unsaved changes', () => {
      component.text.body = 'बदला';
      dialogs.confirm.and.returnValue(of(false));
      component.selectLanguage('en');
      expect(component.languageCode).toBe('hi');
      expect(dialogs.confirm.calls.mostRecent().args[1]).toContain('Hindi');
      dialogs.confirm.and.returnValue(of(true));
      component.selectLanguage('en');
      expect(component.languageCode).toBe('en');
    });

    it('goes back to English when the open language is turned off', () => {
      component.languages = ['kn'];
      component.languages = [];
      component.ngOnChanges({ languages: {} as never });
      expect(component.languageCode).toBe('hi');
      create([drafted()], null, ['kn']);
      open('kn');
      component.languages = [];
      component.ngOnChanges({ languages: {} as never });
      expect(component.languageCode).toBe('en');
    });
  });

  describe('another language, special cases', () => {
    it('asks for the English message first when nothing is saved or published', () => {
      create([], status([], false));
      open('hi');
      expect(component.canEditLanguage).toBeFalse();
      expect(el().textContent).toContain('Save the English message first');
      expect(component.audioBlockedReason('MESSAGE')).toBe('Save the English message first.');
      component.text.body = 'संदेश';
      expect(component.canSave).toBeFalse();
      expect(notices.getMessage).not.toHaveBeenCalledWith(12, 'REGISTRATION', 'hi', 'DRAFT');
    });

    it('edits a language when only English is published: Save starts the draft from it', () => {
      create([published()], status([], false));
      open('hi');
      expect(component.canEditLanguage).toBeTrue();
      expect(el().querySelector('.consent-message-starts-draft')).not.toBeNull();
      expect(el().textContent).not.toContain('Save the English message first');
      expect(notices.getMessage).not.toHaveBeenCalledWith(12, 'REGISTRATION', 'hi', 'PUBLISHED');
      expect(component.audioBlockedReason('MESSAGE')).toBeNull();
      component.text.body = 'हम आपकी सहमति मांगते हैं।';
      component.onAudioChange('MESSAGE', clip());
      expect(component.canSave).toBeTrue();
      service.saveNoticeDraft.and.returnValue(of({ statusCode: 200, data: drafted() }));
      notices.saveLanguage.and.returnValue(of({ statusCode: 200, data: hiMessage() }));
      component.save();
      expect(service.saveNoticeDraft).toHaveBeenCalledWith(
        jasmine.objectContaining({ languageCode: 'en', body: text.body, declaration: text.declaration, savedBy: 'padmin1' }),
      );
      const req = notices.saveLanguage.calls.mostRecent().args[0];
      expect(req.languageCode).toBe('hi');
      expect(req.text!.body).toBe('हम आपकी सहमति मांगते हैं।');
      expect(req.audio!.MESSAGE).toBeDefined();
      expect(component.hasDraft).toBeTrue();
      expect(dialogs.alert).toHaveBeenCalledWith('Hindi saved in the draft', 'success');
    });

    it('does not save the language when the draft cannot be started', () => {
      create([published()], status([], false));
      open('hi');
      component.text.body = 'संदेश';
      service.saveNoticeDraft.and.returnValue(of({ statusCode: 5000, errorMessage: 'Not allowed' }));
      component.save();
      expect(notices.saveLanguage).not.toHaveBeenCalled();
      expect(dialogs.alert).toHaveBeenCalledWith('Not allowed', 'error');
      expect(component.busy).toBeFalse();
    });

    it('starts from the published text of a published language when there is no draft', () => {
      create([published()], status([{ languageCode: 'hi', languageName: 'Hindi', draft: null, published: flags() }], false));
      notices.getMessage.and.returnValue(of({ statusCode: 200, data: hiMessage({ version: 'PUBLISHED', body: 'पुराना' }) }));
      open('hi');
      expect(notices.getMessage).toHaveBeenCalledWith(12, 'REGISTRATION', 'hi', 'PUBLISHED');
      expect(component.text.body).toBe('पुराना');
      expect(component.textDirty).toBeFalse();
      expect(component.canCopyPublished).toBeFalse();
    });

    it('stops editing when the published text of the language cannot be loaded', () => {
      create([published()], status([{ languageCode: 'hi', languageName: 'Hindi', draft: null, published: flags() }], false));
      notices.getMessage.and.returnValue(throwError(() => ({})));
      open('hi');
      expect(component.messageFailed).toBeTrue();
      component.text.body = 'संदेश';
      expect(component.canSave).toBeFalse();
    });

    it('offers a retry when the draft of the language cannot be loaded', () => {
      create([drafted()]);
      notices.getMessage.and.returnValue(throwError(() => ({})));
      open('hi');
      expect(component.messageFailed).toBeTrue();
      expect(component.audioBlockedReason('MESSAGE')).toContain('could not be loaded');
      expect(el().querySelector('.consent-message-message-retry')).not.toBeNull();
      notices.getMessage.and.returnValue(of({ statusCode: 5000 }));
      component.loadMessage();
      expect(component.messageFailed).toBeTrue();
    });

    it('starts a new draft from the published text', () => {
      create([drafted()], status([{ languageCode: 'hi', languageName: 'Hindi', draft: null, published: flags() }]));
      notices.getMessage.and.callFake((_p, _c, _l, version) =>
        of({
          statusCode: 200,
          data: version === 'DRAFT' ? hiMessage({ body: '', declaration: '', audioRef: null }) : hiMessage({ version: 'PUBLISHED', body: 'पुराना' }),
        }),
      );
      open('hi');
      expect(component.canCopyPublished).toBeTrue();
      (el().querySelector('.consent-message-copy-published') as HTMLButtonElement).click();
      expect(notices.getMessage).toHaveBeenCalledWith(12, 'REGISTRATION', 'hi', 'PUBLISHED');
      expect(component.text.body).toBe('पुराना');
      expect(component.textDirty).toBeTrue();
      expect(component.canCopyPublished).toBeFalse();
      notices.getMessage.and.returnValue(of({ statusCode: 5000, errorMessage: 'No published version' }));
      component.text.body = '';
      component.text.declaration = '';
      component.copyPublished();
      expect(dialogs.alert).toHaveBeenCalledWith('No published version', 'error');
    });

    it('writes right-to-left languages right to left', () => {
      create([drafted()], null, ['ur']);
      notices.getMessage.and.returnValue(of({ statusCode: 200, data: hiMessage({ languageCode: 'ur' }) }));
      open('ur');
      const body = el().querySelector('textarea[name="consent-language-body"]') as HTMLTextAreaElement;
      expect(body.getAttribute('dir')).toBe('rtl');
      expect(component.isRtl('sd')).toBeTrue();
      expect(component.isRtl('hi')).toBeFalse();
    });

    it('says when the language was machine translated', () => {
      create([drafted()]);
      notices.getMessage.and.returnValue(of({ statusCode: 200, data: hiMessage({ machineTranslated: true }) }));
      open('hi');
      expect(el().textContent).toContain('Machine translated. Check the wording');
    });
  });

  describe('English', () => {
    it('shows every notice field in a box that grows to fit its text', () => {
      create([drafted()]);
      const boxes = el().querySelectorAll('.consent-message textarea');
      expect(boxes.length).toBeGreaterThan(0);
      boxes.forEach((t) => expect(t.hasAttribute('cdkTextareaAutosize')).withContext(t.getAttribute('name') || '').toBeTrue());
      const grievance = el().querySelectorAll('.consent-message-grievance-fields input');
      expect(Array.from(grievance).map((i) => i.getAttribute('name'))).toEqual([
        'consent-message-grievance-phone',
        'consent-message-grievance-email',
      ]);
    });

    it('keeps the notice details and each recording inside their own box', () => {
      create([drafted()]);
      const notice = el().querySelector('.consent-message-notice')!;
      const declarations = el().querySelector('.consent-message-declaration')!;
      expect(notice.querySelectorAll('.consent-message-notice-fields textarea').length).toBe(component.sections.length);
      expect(notice.querySelectorAll('app-consent-message-audio').length).toBe(1);
      expect(declarations.querySelectorAll('app-consent-message-audio').length).toBe(2);
      expect(el().querySelector('mat-expansion-panel')).toBeNull();
    });

    it('saves new text with saveDraft only when it is new and not empty', () => {
      create();
      expect(component.canSave).toBeFalse();
      component.content.body = '  ';
      component.markDirty();
      expect(component.canSave).toBeFalse();
      component.content.body = 'Updated';
      service.saveNoticeDraft.and.returnValue(of({ statusCode: 200, data: drafted() }));
      component.save();
      expect(service.saveNoticeDraft).toHaveBeenCalledWith(
        jasmine.objectContaining({ projectId: 12, serviceProviderId: 1, context: 'REGISTRATION', languageCode: 'en', body: 'Updated', savedBy: 'padmin1' }),
      );
      expect(notices.saveLanguage).not.toHaveBeenCalled();
      expect(component.dirty).toBeFalse();
      expect(dialogs.alert).toHaveBeenCalledWith('Draft saved', 'success');
    });

    it('saves the text, then its recordings with saveLanguage', () => {
      create([drafted()]);
      component.content.body = 'Updated';
      component.markDirty();
      component.onAudioChange('MESSAGE', clip());
      service.saveNoticeDraft.and.returnValue(of({ statusCode: 200, data: drafted() }));
      notices.saveLanguage.and.returnValue(of({ statusCode: 200, data: hiMessage({ languageCode: 'en' }) }));
      component.save();
      const req = notices.saveLanguage.calls.mostRecent().args[0];
      expect(req.languageCode).toBe('en');
      expect(req.text).toBeUndefined();
      expect(req.audio!.MESSAGE).toBeDefined();
      expect(component.audioDirty).toBeFalse();
    });

    it('saves only recordings when the text is unchanged', () => {
      create([drafted()]);
      component.onAudioChange('DECLARATION', 'REMOVE');
      notices.saveLanguage.and.returnValue(of({ statusCode: 200, data: hiMessage({ languageCode: 'en' }) }));
      component.save();
      expect(service.saveNoticeDraft).not.toHaveBeenCalled();
      expect(notices.saveLanguage.calls.mostRecent().args[0].removeAudio).toEqual(['DECLARATION']);
    });

    it('adds recordings to a published message: Save draft starts a new draft, then saves them', () => {
      create([published()], status([], false));
      expect(component.hasDraft).toBeFalse();
      expect(el().textContent).toContain('This is the published message');
      expect(component.audioBlockedReason('MESSAGE')).toBeNull();
      expect(component.canSave).toBeFalse();
      component.onAudioChange('MESSAGE', clip());
      expect(component.canSave).toBeTrue();
      service.saveNoticeDraft.and.returnValue(of({ statusCode: 200, data: drafted() }));
      notices.saveLanguage.and.returnValue(of({ statusCode: 200, data: hiMessage({ languageCode: 'en' }) }));
      component.save();
      expect(service.saveNoticeDraft).toHaveBeenCalledWith(
        jasmine.objectContaining({ languageCode: 'en', body: component.content.body }),
      );
      const req = notices.saveLanguage.calls.mostRecent().args[0];
      expect(req.languageCode).toBe('en');
      expect(req.audio!.MESSAGE).toBeDefined();
      expect(component.audioDirty).toBeFalse();
    });

    it('asks for the message before a recording when there is no text', () => {
      create([], status([], false));
      expect(component.audioBlockedReason('MESSAGE')).toBe('Enter the consent message first.');
    });

    it('allows recordings once the English draft exists, and a guardian one with its text', () => {
      create([drafted()]);
      expect(component.audioBlockedReason('MESSAGE')).toBeNull();
      expect(component.audioBlockedReason('GUARDIAN')).toContain('guardian / representative declaration');
      expect(component.audioTextEdited('MESSAGE')).toBeFalse();
      component.content.body = 'Changed';
      expect(component.audioTextEdited('MESSAGE')).toBeTrue();
    });

    it('keeps the typed text when saving fails', () => {
      create();
      component.content.body = 'Typed';
      component.markDirty();
      service.saveNoticeDraft.and.returnValue(throwError(() => ({ error: { errorMessage: 'Nope' } })));
      component.save();
      expect(dialogs.alert).toHaveBeenCalledWith('Nope', 'error');
      expect(component.content.body).toBe('Typed');
      expect(component.dirty).toBeTrue();
      service.saveNoticeDraft.and.returnValue(of({ statusCode: 5000 }));
      component.save();
      expect(dialogs.alert).toHaveBeenCalledWith('Could not save the draft', 'error');
    });

    it('discards English edits', () => {
      create();
      component.content.body = 'Typed';
      component.markDirty();
      component.discard();
      expect(component.content.body).toBe(text.body);
      expect(component.dirty).toBeFalse();
    });
  });

  describe('publish', () => {
    it('publishes every saved language together, with translateTo empty', () => {
      create(
        [drafted()],
        status([{ languageCode: 'hi', languageName: 'Hindi', draft: flags(), published: null }]),
        ['kn'],
      );
      component.requireReconsent = true;
      dialogs.confirm.and.returnValue(of(true));
      service.publishNotice.and.returnValue(
        of({ statusCode: 200, data: { ...published(), published: { ...published().published!, version: 2 } } }),
      );
      component.publish();
      const message = dialogs.confirm.calls.mostRecent().args[1];
      expect(message).toContain('Publish English and Hindi together?');
      expect(message).toContain('asked again');
      expect(message).toContain('Kannada has no message in this draft');
      expect(service.publishNotice).toHaveBeenCalledWith({
        projectId: 12,
        serviceProviderId: 1,
        context: 'REGISTRATION',
        languageCode: 'en',
        requireReconsent: true,
        publishedBy: 'padmin1',
        translateTo: [],
      });
      expect(dialogs.alert).toHaveBeenCalledWith('Published, version 2', 'success');
      expect(service.fetchNotices).toHaveBeenCalledTimes(2);
    });

    it('does not publish when the admin cancels', () => {
      create([drafted()]);
      dialogs.confirm.and.returnValue(of(false));
      component.publish();
      expect(service.publishNotice).not.toHaveBeenCalled();
    });

    it('waits for unsaved changes and incomplete languages', () => {
      create(
        [drafted()],
        status([{ languageCode: 'hi', languageName: 'Hindi', draft: flags({ hasDeclaration: false }), published: null }]),
      );
      expect(component.canPublish).toBeFalse();
      expect(component.publishHint).toBe('Enter the message and the patient declaration in Hindi');
      component.status = status([]);
      expect(component.canPublish).toBeTrue();
      component.onAudioChange('MESSAGE', 'REMOVE');
      expect(component.canPublish).toBeFalse();
      expect(component.publishHint).toBe('Save English before publishing');
      component.publish();
      expect(dialogs.confirm).not.toHaveBeenCalled();
    });

    it('reports publish errors', () => {
      create([drafted()]);
      dialogs.confirm.and.returnValue(of(true));
      service.publishNotice.and.returnValue(of({ statusCode: 5000, errorMessage: 'Enter the message and the patient declaration in Tamil' }));
      component.publish();
      expect(dialogs.alert).toHaveBeenCalledWith('Enter the message and the patient declaration in Tamil', 'error');
      service.publishNotice.and.returnValue(throwError(() => null));
      component.publish();
      expect(dialogs.alert).toHaveBeenCalledWith('Could not publish', 'error');
      expect(component.busy).toBeFalse();
    });

    it('joins names into a sentence', () => {
      expect(listOf([])).toBe('');
      expect(listOf(['Hindi'])).toBe('Hindi');
      expect(listOf(['English', 'Hindi', 'Tamil'])).toBe('English, Hindi and Tamil');
    });
  });

  describe('declaration and grievance contact (DPDP)', () => {
    it('shows the saved declaration and grievance fields', () => {
      const own = published();
      own.published!.grievance = {
        officerName: 'Officer',
        phone: '1800-000-0000',
        email: '',
        address: '',
        officeHours: '',
      };
      create([own]);
      expect(component.content.declaration).toBe(text.declaration);
      expect(component.content.grievance.phone).toBe('1800-000-0000');
      expect(
        el().querySelector('textarea[name="consent-message-declaration"]'),
      ).not.toBeNull();
      expect(
        el().querySelectorAll('.consent-message-grievance input, .consent-message-grievance textarea').length,
      ).toBe(5);
    });

    it('fills missing fields from an older saved message with empty text', () => {
      const old = published() as any;
      delete old.published.declaration;
      delete old.published.grievance;
      create([old]);
      expect(component.content.declaration).toBe('');
      expect(component.content.grievance).toEqual({
        officerName: '',
        phone: '',
        email: '',
        address: '',
        officeHours: '',
      });
    });

    it('blocks publishing without a declaration and says why', () => {
      const entry = drafted();
      entry.draft!.declaration = ' ';
      create([entry]);
      expect(component.declarationMissing).toBeTrue();
      expect(component.canPublish).toBeFalse();
      expect(component.publishHint).toBe(
        'Enter the English patient declaration and save it',
      );
      fixture.detectChanges();
      expect(
        el().querySelector('.consent-message-publish-hint')?.textContent,
      ).toContain('Enter the English patient declaration');
      component.markDirty();
      expect(component.publishHint).toBe('Save English before publishing');
      component.discard();
      component.content.declaration = 'I agree';
      expect(component.publishHint).toBe('');
    });

    it('asks for a draft first when there is none', () => {
      create([]);
      expect(component.publishHint).toBe('Save the English message before publishing');
      create();
      expect(component.publishHint).toBe(
        'Change the English message and save it to start a new version',
      );
    });

    it('enables Publish after saving, whatever shape the saved draft comes back in', () => {
      const draft = {
        ...text,
        body: 'Updated message',
        savedBy: 'padmin1',
        savedAt: null,
      };
      // Just the draft, no entry wrapper.
      create([]);
      component.content = { ...text, body: 'Updated message' } as never;
      component.markDirty();
      service.saveNoticeDraft.and.returnValue(
        of({ statusCode: 200, data: draft }),
      );
      component.save();
      expect(component.englishEntry?.draft?.body).toBe('Updated message');
      expect(component.canPublish).toBeTrue();
      // An entry without context or languageCode.
      create([]);
      component.content = { ...text, body: 'Updated message' } as never;
      component.markDirty();
      service.saveNoticeDraft.and.returnValue(
        of({ statusCode: 200, data: { draft, published: null } }),
      );
      component.save();
      expect(component.englishEntry?.context).toBe('REGISTRATION');
      expect(component.englishEntry?.languageCode).toBe('en');
      expect(component.canPublish).toBeTrue();
    });

    it('needs a valid phone or email once a grievance field is filled', () => {
      create();
      component.content.body = 'Text';
      component.markDirty();
      const g = component.content.grievance;
      g.officerName = 'Officer';
      expect(component.grievanceError).toContain('phone number or email');
      expect(component.canSave).toBeFalse();
      g.phone = '12ab';
      expect(component.grievanceError).toBe(PHONE_ERROR);
      g.phone = '1800-000-0000';
      expect(component.grievanceError).toBeNull();
      g.email = 'not-an-email';
      expect(component.grievanceError).toBe('Enter a valid email address');
      g.phone = '';
      g.email = 'g@example.org';
      expect(component.grievanceError).toBeNull();
      expect(component.canSave).toBeTrue();
      fixture.detectChanges();
      g.email = 'bad';
      fixture.detectChanges();
      expect(
        el().querySelector('.consent-message-grievance [role="alert"]')!
          .textContent,
      ).toContain('valid email');
    });

    it('accepts only real phone numbers for the grievance contact', () => {
      [
        '9876543210',
        '98765 43210',
        '09876543210',
        '919876543210',
        '+91 98765 43210',
        '+91-98765-43210',
        '080-12345678',
        '040 2345 6789',
        '+91 80 12345678',
        '1800-000-0000',
        '1800 123 4567',
        '1860-500-1234',
      ].forEach((phone) =>
        expect(isValidPhone(phone)).withContext(phone).toBeTrue(),
      );
      [
        '',
        '--------',
        '++++ ++++',
        '12345678',
        '1234567890',
        '5876543210',
        '98765432101',
        '9876-',
        '98765--43210',
        '9876 54321 0x',
        '+1 202 555 0143',
        '+91 0987654321',
        '1800-00',
        '98+76543210',
      ].forEach((phone) =>
        expect(isValidPhone(phone)).withContext(phone).toBeFalse(),
      );
    });

    it('does not publish a saved draft whose grievance phone is invalid', () => {
      create([drafted()]);
      expect(component.canPublish).toBeTrue();
      // A draft saved before the phone check was added.
      component.content.grievance.phone = '12345';
      expect(component.canPublish).toBeFalse();
      expect(component.publishHint).toBe(
        'Fix the grievance contact and save it',
      );
      component.content.grievance.phone = '1800-000-0000';
      expect(component.canPublish).toBeTrue();
    });

    it('saves the declaration, grievance contact and a one-line grievance text', () => {
      create();
      component.content.declaration = 'I agree';
      component.content.grievance = {
        officerName: 'Officer',
        phone: '1800-000-0000',
        email: '',
        address: 'Hyd',
        officeHours: '',
      };
      component.markDirty();
      service.saveNoticeDraft.and.returnValue(
        of({ statusCode: 200, data: published() }),
      );
      component.save();
      expect(service.saveNoticeDraft).toHaveBeenCalledWith(
        jasmine.objectContaining({
          declaration: 'I agree',
          grievance: jasmine.objectContaining({ phone: '1800-000-0000' }),
          grievanceInfo: 'Officer, 1800-000-0000, Hyd',
        }),
      );
    });

    it('keeps an older grievance text when no contact is entered', () => {
      const old = published();
      old.published!.grievanceInfo = 'Call the DPO';
      create([old]);
      component.content.body = 'Edited';
      component.markDirty();
      service.saveNoticeDraft.and.returnValue(
        of({ statusCode: 200, data: published() }),
      );
      component.save();
      expect(
        service.saveNoticeDraft.calls.mostRecent().args[0].grievanceInfo,
      ).toBe('Call the DPO');
    });

    it('previews the declaration and grievance contact', () => {
      create();
      component.content.grievance.phone = '1800';
      expect(component.previewSections).toContain({
        label: 'Grievance contact',
        text: '1800',
      });
      component.togglePreview();
      fixture.detectChanges();
      expect(
        el().querySelector('.consent-message-preview-declaration')!.textContent,
      ).toContain(text.declaration);
      expect(
        grievanceLine({
          officerName: ' ',
          phone: '1',
          email: 'e',
          address: '',
          officeHours: 'h',
        }),
      ).toBe('1, e, h');
    });
  });

  it('previews paragraphs and filled-in sections as field staff see them', () => {
    create();
    expect(component.previewParagraphs).toEqual([
      'We ask for your consent.',
      'You can withdraw it at any visit.',
    ]);
    expect(component.previewSections).toEqual([
      { label: 'Data collected', text: 'Name, phone' },
    ]);
    component.togglePreview();
    fixture.detectChanges();
    expect(
      el().querySelector('.consent-message-preview-card')!.textContent,
    ).toContain('You can withdraw it at any visit.');
  });

});
