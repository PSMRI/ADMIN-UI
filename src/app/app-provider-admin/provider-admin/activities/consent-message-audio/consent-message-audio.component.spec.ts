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
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MaterialModule } from 'src/app/core/material.module';
import {
  AUDIO_MAX_BYTES,
  AUDIO_MAX_SECONDS,
  AudioChange,
  audioTypeOf,
  ConsentMessageAudioComponent,
  durationError,
  formatDuration,
  formatSize,
  PendingAudio,
  SAVE_MAX_BYTES,
} from './consent-message-audio.component';

/** A stand-in for the browser's MediaRecorder. */
class FakeRecorder {
  static last: FakeRecorder;
  static supported = ['audio/webm'];
  static bytes = 100;
  static isTypeSupported(t: string) {
    return FakeRecorder.supported.includes(t);
  }
  state = 'inactive';
  mimeType: string;
  ondataavailable: ((e: any) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(
    public stream: any,
    options?: { mimeType: string },
  ) {
    this.mimeType = options?.mimeType || '';
    FakeRecorder.last = this;
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({
      data: new Blob(['x'.repeat(FakeRecorder.bytes)]),
    });
    this.ondataavailable?.({ data: new Blob([]) });
    this.onstop?.();
  }
}

describe('audio helpers', () => {
  it('formats lengths and sizes', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(null)).toBe('');
    expect(formatDuration(undefined)).toBe('');
    expect(formatDuration(Infinity)).toBe('');
    expect(formatSize(100)).toBe('1 KB');
    expect(formatSize(820 * 1024)).toBe('820 KB');
    expect(formatSize(1.7 * 1024 * 1024)).toBe('1.7 MB');
  });

  it('accepts audio files by extension and keeps a known browser type', () => {
    expect(audioTypeOf({ name: 'a.MP3', type: '' })).toBe('audio/mpeg');
    expect(audioTypeOf({ name: 'a.mp3', type: 'audio/mp3' })).toBe('audio/mp3');
    expect(audioTypeOf({ name: 'a.wav', type: 'audio/x-wav' })).toBe(
      'audio/x-wav',
    );
    expect(audioTypeOf({ name: 'a.m4a', type: 'video/odd' })).toBe('audio/mp4');
    expect(audioTypeOf({ name: 'a.ogg', type: '' })).toBe('audio/ogg');
    expect(audioTypeOf({ name: 'a.webm', type: '' })).toBe('audio/webm');
    expect(audioTypeOf({ name: 'notes.txt', type: 'text/plain' })).toBeNull();
    expect(audioTypeOf({ name: 'noext', type: 'audio/mpeg' })).toBeNull();
  });

  it('checks the length', () => {
    expect(durationError(NaN)).toContain('Could not read');
    expect(durationError(0)).toContain('Could not read');
    expect(durationError(2)).toContain('too short');
    expect(durationError(AUDIO_MAX_SECONDS + 1)).toContain('too long');
    expect(durationError(3)).toBeNull();
    expect(durationError(AUDIO_MAX_SECONDS)).toBeNull();
  });

  it('allows 5 MB a recording and 20 MB a save', () => {
    expect(AUDIO_MAX_BYTES).toBe(5 * 1024 * 1024);
    expect(SAVE_MAX_BYTES).toBe(20 * 1024 * 1024);
  });
});

describe('ConsentMessageAudioComponent', () => {
  let fixture: ComponentFixture<ConsentMessageAudioComponent>;
  let component: ConsentMessageAudioComponent;
  let changes: AudioChange[];
  let realRecorder: any;

  function create(savedRef: string | null = null, change: AudioChange = null) {
    fixture = TestBed.createComponent(ConsentMessageAudioComponent);
    component = fixture.componentInstance;
    component.savedRef = savedRef;
    component.change = change;
    changes = [];
    component.changeChange.subscribe((c) => changes.push(c));
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function choose(file: File | null) {
    const input = { files: file ? [file] : [], value: 'x' } as any;
    component.onFileChosen({ target: input } as any);
    return input;
  }

  function mp3(size = 2048, name = 'message.mp3') {
    const file = new File(['x'], name, { type: 'audio/mpeg' });
    Object.defineProperty(file, 'size', { value: size });
    return file;
  }

  function clip(name = 'hi.mp3'): PendingAudio {
    return {
      blob: new Blob(['x']),
      fileName: name,
      contentType: 'audio/mpeg',
      sizeBytes: 2048,
      durationSeconds: 65,
      source: 'UPLOAD',
      url: 'blob:old',
    };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ConsentMessageAudioComponent],
      imports: [MaterialModule, NoopAnimationsModule],
    });
    spyOn(URL, 'createObjectURL').and.returnValue('blob:clip');
    spyOn(URL, 'revokeObjectURL');
    realRecorder = (window as any).MediaRecorder;
  });

  afterEach(() => {
    (window as any).MediaRecorder = realRecorder;
  });

  describe('showing the recording', () => {
    it('plays the saved recording from its link', () => {
      fixture = TestBed.createComponent(ConsentMessageAudioComponent);
      component = fixture.componentInstance;
      component.savedRef = '11/hi-message.mp3';
      component.savedUrl = 'https://x.org/audio/11/hi-message.mp3';
      fixture.detectChanges();
      const player = el().querySelector('.cma-saved-player') as HTMLAudioElement;
      expect(player.getAttribute('src')).toBe('https://x.org/audio/11/hi-message.mp3');
      expect(el().textContent).not.toContain('consentNoticeAudioBaseUrl');
    });

    it('names the missing setting when a saved recording has no link', () => {
      create('11/hi-message.mp3');
      expect(el().querySelector('.cma-saved-player')).toBeNull();
      expect(el().textContent).toContain('consentNoticeAudioBaseUrl');
    });

    it('keeps a clip taken here playable after it is saved, until the screen closes', () => {
      create(null, clip());
      const saved = clip();
      component.change = null;
      component.savedRef = '11/hi-message.mp3';
      component.ngOnChanges({
        change: new SimpleChange(saved, null, false),
        savedRef: new SimpleChange(null, '11/hi-message.mp3', false),
      });
      fixture.detectChanges();
      expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:old');
      expect(component.savedPlayUrl).toBe('blob:old');
      expect((el().querySelector('.cma-saved-player') as HTMLAudioElement).getAttribute('src')).toBe('blob:old');
      // Another saved recording (e.g. another language): the clip is not shown for it.
      component.savedRef = '11/kn-message.mp3';
      expect(component.savedPlayUrl).toBeNull();
      component.ngOnDestroy();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:old');
    });

    it('shows the published recording when there is no draft one', () => {
      fixture = TestBed.createComponent(ConsentMessageAudioComponent);
      component = fixture.componentInstance;
      component.publishedRef = '9/en-message.mp3';
      component.publishedUrl = 'https://x.org/audio/9/en-message.mp3';
      fixture.detectChanges();
      const published = el().querySelector('.cma-published')!;
      expect(published.textContent).toContain('Published');
      expect(published.textContent).toContain('en-message.mp3');
      expect(published.textContent).toContain('A new draft starts without it');
      expect(published.querySelector('audio')!.getAttribute('src')).toBe('https://x.org/audio/9/en-message.mp3');
      expect(published.querySelector('.cma-remove')).toBeNull();
      component.savedRef = '11/en-message.mp3';
      fixture.detectChanges();
      expect(el().querySelector('.cma-published')).toBeNull();
    });

    it('offers upload and record when nothing is saved', () => {
      create();
      expect(el().querySelector('.cma-current')).toBeNull();
      expect(el().textContent).toContain('Upload consent message audio');
      expect(el().textContent).toContain('Record consent message audio');
    });

    it('names each recording type', () => {
      create();
      component.type = 'DECLARATION';
      fixture.detectChanges();
      expect(el().textContent).toContain('Upload patient declaration audio');
      component.type = 'GUARDIAN';
      fixture.detectChanges();
      expect(el().textContent).toContain('Record guardian message audio');
    });

    it('shows the saved recording by its file name', () => {
      create('11/hi-message-3f2a9c0d1e4b.mp3');
      expect(component.savedName).toBe('hi-message-3f2a9c0d1e4b.mp3');
      expect(el().textContent).toContain('Saved in the draft');
      expect(el().textContent).toContain('hi-message-3f2a9c0d1e4b.mp3');
    });

    it('marks the saved recording for removal, and undoes it', () => {
      create('11/hi-message.mp3');
      (el().querySelector('.cma-remove') as HTMLButtonElement).click();
      expect(changes.pop()).toBe('REMOVE');
      fixture.detectChanges();
      expect(el().textContent).toContain('Removed when you save');
      (el().querySelector('.cma-undo') as HTMLButtonElement).click();
      expect(changes.pop()).toBeNull();
    });

    it('does not remove when nothing is saved or it is locked', () => {
      create();
      component.remove();
      create('11/a.mp3');
      component.blockedReason = 'off';
      component.remove();
      expect(changes).toEqual([]);
    });

    it('plays a new clip and says it replaces the saved one', () => {
      create('11/hi-message.mp3', clip());
      expect(el().querySelector('.cma-current')).toBeNull();
      expect(el().textContent).toContain('Replaces the saved recording when you save');
      expect((el().querySelector('audio') as HTMLAudioElement).getAttribute('src')).toBe('blob:old');
      (el().querySelector('.cma-discard') as HTMLButtonElement).click();
      expect(changes.pop()).toBeNull();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:old');
    });

    it('says a clip is added when nothing was saved', () => {
      create(null, clip());
      expect(el().textContent).toContain('Added when you save');
    });

    it('warns when the text changed after the recording was saved', () => {
      create('11/a.mp3');
      component.textEdited = true;
      fixture.detectChanges();
      expect(el().textContent).toContain('Record or upload this again');
    });

    it('shows why it is off and turns the buttons off', () => {
      create('11/a.mp3');
      component.blockedReason = 'Save the English message first.';
      fixture.detectChanges();
      expect(el().textContent).toContain('Save the English message first.');
      expect((el().querySelector('.cma-choose') as HTMLButtonElement).disabled).toBeTrue();
      expect((el().querySelector('.cma-remove') as HTMLButtonElement).disabled).toBeTrue();
    });

    it('frees the link of a clip the parent dropped', () => {
      create(null, clip());
      component.change = null;
      component.ngOnChanges({ change: new SimpleChange(clip(), null, false) });
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:old');
    });
  });

  describe('choosing a file', () => {
    beforeEach(() => create());

    it('hands a valid file to the message screen', async () => {
      spyOn(component, 'readDuration').and.resolveTo(94.4);
      const input = choose(mp3());
      expect(input.value).toBe('');
      expect(component.checking).toBeTrue();
      await fixture.whenStable();
      expect(component.checking).toBeFalse();
      expect(changes.pop()).toEqual(
        jasmine.objectContaining({
          fileName: 'message.mp3',
          contentType: 'audio/mpeg',
          sizeBytes: 2048,
          durationSeconds: 94,
          source: 'UPLOAD',
          url: 'blob:clip',
        }),
      );
    });

    it('ignores an empty choice or a locked screen', () => {
      choose(null);
      component.blockedReason = 'off';
      choose(mp3());
      expect(URL.createObjectURL).not.toHaveBeenCalled();
      expect(component.error).toBeNull();
    });

    it('refuses other file types, files over 5 MB and empty files', () => {
      choose(new File(['x'], 'notes.txt', { type: 'text/plain' }));
      expect(component.error).toContain('MP3, WAV, M4A');
      choose(mp3(AUDIO_MAX_BYTES + 1));
      expect(component.error).toContain('too large');
      choose(mp3(0));
      expect(component.error).toBe('The file is empty.');
      expect(changes).toEqual([]);
    });

    it('refuses a clip that is too short', async () => {
      spyOn(component, 'readDuration').and.resolveTo(1);
      choose(mp3());
      await fixture.whenStable();
      expect(component.error).toContain('too short');
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip');
      expect(changes).toEqual([]);
    });

    it('refuses a file that cannot be played', async () => {
      spyOn(component, 'readDuration').and.rejectWith(new Error('bad'));
      choose(mp3());
      await fixture.whenStable();
      expect(component.checking).toBeFalse();
      expect(component.error).toContain('Could not play this file');
    });

    it('replaces the new clip and frees the old link', async () => {
      spyOn(component, 'readDuration').and.resolveTo(10);
      choose(mp3());
      await fixture.whenStable();
      choose(mp3(4096, 'second.mp3'));
      await fixture.whenStable();
      expect(component.pending!.fileName).toBe('second.mp3');
      expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    });

    it('reads the length from the audio metadata', async () => {
      const fake: any = {};
      spyOn(window as any, 'Audio').and.returnValue(fake);
      const read = component.readDuration('blob:a');
      expect(fake.src).toBe('blob:a');
      expect(fake.preload).toBe('metadata');
      fake.duration = 12;
      fake.onloadedmetadata();
      await expectAsync(read).toBeResolvedTo(12);
      const failed = component.readDuration('blob:b');
      fake.onerror();
      await expectAsync(failed).toBeRejected();
    });
  });

  describe('recording', () => {
    let track: jasmine.SpyObj<MediaStreamTrack>;

    beforeEach(() => {
      (window as any).MediaRecorder = FakeRecorder;
      FakeRecorder.supported = ['audio/webm'];
      FakeRecorder.bytes = 100;
      track = jasmine.createSpyObj('MediaStreamTrack', ['stop']);
      spyOn(navigator.mediaDevices, 'getUserMedia').and.resolveTo({
        getTracks: () => [track],
      } as any);
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date(2026, 11, 17, 10, 0, 0));
      create();
    });

    afterEach(() => jasmine.clock().uninstall());

    it('knows when the browser can record', () => {
      expect(component.canRecord).toBeTrue();
      (window as any).MediaRecorder = undefined;
      expect(component.recordingSupported()).toBeFalse();
    });

    it('records, times and keeps the clip', async () => {
      await component.startRecording();
      expect(FakeRecorder.last.mimeType).toBe('audio/webm');
      expect(FakeRecorder.last.state).toBe('recording');
      expect(component.recording).toBeTrue();
      jasmine.clock().tick(12000);
      expect(component.elapsed).toBe(12);
      fixture.detectChanges();
      expect(el().textContent).toContain('Recording 0:12');
      (el().querySelector('.cma-stop') as HTMLButtonElement).click();
      expect(component.recording).toBeFalse();
      expect(track.stop).toHaveBeenCalled();
      expect(component.pending).toEqual(
        jasmine.objectContaining({
          fileName: 'message-recording.webm',
          contentType: 'audio/webm',
          sizeBytes: 100,
          durationSeconds: 12,
          source: 'RECORDING',
        }),
      );
    });

    it('records Safari MP4 and other formats with the right name', async () => {
      FakeRecorder.supported = ['audio/mp4'];
      await component.startRecording();
      jasmine.clock().tick(5000);
      component.stopRecording();
      expect(component.pending!.fileName).toBe('message-recording.m4a');
      FakeRecorder.supported = ['audio/ogg;codecs=opus'];
      await component.startRecording();
      jasmine.clock().tick(5000);
      component.stopRecording();
      expect(component.pending!.fileName).toBe('message-recording.ogg');
      FakeRecorder.supported = [];
      await component.startRecording();
      expect(FakeRecorder.last.mimeType).toBe('');
      jasmine.clock().tick(5000);
      component.stopRecording();
      expect(component.pending!.contentType).toBe('audio/webm');
    });

    it('stops by itself at the longest length', async () => {
      await component.startRecording();
      jasmine.clock().tick(AUDIO_MAX_SECONDS * 1000);
      expect(component.recording).toBeFalse();
      expect(component.pending!.durationSeconds).toBe(AUDIO_MAX_SECONDS);
    });

    it('drops a recording that is too short, empty or too large', async () => {
      await component.startRecording();
      jasmine.clock().tick(1000);
      component.stopRecording();
      expect(component.error).toContain('too short');
      FakeRecorder.bytes = 0;
      await component.startRecording();
      jasmine.clock().tick(5000);
      component.stopRecording();
      expect(component.error).toContain('Nothing was recorded');
      FakeRecorder.bytes = AUDIO_MAX_BYTES + 1;
      await component.startRecording();
      jasmine.clock().tick(5000);
      component.stopRecording();
      expect(component.error).toContain('recording is too large');
      expect(component.error).toContain('5.0 MB');
      expect(component.pending).toBeNull();
    });

    it('explains when the microphone cannot be used', async () => {
      (navigator.mediaDevices.getUserMedia as jasmine.Spy).and.rejectWith(
        new Error('denied'),
      );
      await component.startRecording();
      expect(component.recording).toBeFalse();
      expect(component.error).toContain('Could not use the microphone');
    });

    it('does not start while locked, recording or unsupported', async () => {
      component.blockedReason = 'off';
      await component.startRecording();
      component.blockedReason = null;
      spyOn(component, 'recordingSupported').and.returnValue(false);
      await component.startRecording();
      expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
      fixture.detectChanges();
      expect(el().textContent).toContain('Recording needs HTTPS');
    });

    it('starts only once and ignores Stop when nothing records', async () => {
      component.stopRecording();
      await component.startRecording();
      await component.startRecording();
      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
      component.stopRecording();
      component.stopRecording();
      expect(component.recording).toBeFalse();
    });

    it('stops recording when it is switched to another recording', async () => {
      await component.startRecording();
      const recorder = FakeRecorder.last;
      component.type = 'GUARDIAN';
      component.ngOnChanges({ type: new SimpleChange('MESSAGE', 'GUARDIAN', false) });
      expect(recorder.state).toBe('inactive');
      expect(track.stop).toHaveBeenCalled();
      expect(component.recording).toBeFalse();
      expect(component.pending).toBeNull();
    });

    it('releases the microphone when destroyed', async () => {
      await component.startRecording();
      FakeRecorder.last.state = 'inactive';
      fixture.destroy();
      expect(track.stop).toHaveBeenCalled();
    });

    it('opens the file chooser and record from the buttons', async () => {
      const input = el().querySelector('.cma-file-input') as HTMLInputElement;
      spyOn(input, 'click');
      (el().querySelector('.cma-choose') as HTMLButtonElement).click();
      expect(input.click).toHaveBeenCalled();
      spyOn(component, 'startRecording').and.resolveTo();
      (el().querySelector('.cma-record') as HTMLButtonElement).click();
      expect(component.startRecording).toHaveBeenCalled();
      input.dispatchEvent(new Event('change'));
    });
  });
});
