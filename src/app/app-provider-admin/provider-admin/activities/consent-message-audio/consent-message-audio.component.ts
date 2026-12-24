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
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
} from '@angular/core';
import { NoticeAudioType } from '../services/consent-notice.service';

/** Limits on the audio of a consent message (spec 014, contracts/notice-audio-api.md). */
/** Per recording; the whole save may carry at most 20 MB. */
export const AUDIO_MAX_BYTES = 5 * 1024 * 1024;
export const SAVE_MAX_BYTES = 20 * 1024 * 1024;
export const AUDIO_MIN_SECONDS = 3;
export const AUDIO_MAX_SECONDS = 15 * 60;

/** File types the server accepts, by extension. */
export const AUDIO_TYPES: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
};

/** What the file chooser offers. */
export const AUDIO_ACCEPT =
  '.mp3,.wav,.m4a,.webm,.ogg,audio/mpeg,audio/wav,audio/mp4,audio/webm,audio/ogg';

/** Browser recording formats, best first; Safari only has MP4. */
export const RECORDING_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

const KNOWN_TYPES = [
  ...Object.values(AUDIO_TYPES),
  'audio/mp3',
  'audio/x-wav',
  'audio/wave',
  'audio/x-m4a',
];

/** A clip chosen or recorded on this screen, not uploaded yet. */
export interface PendingAudio {
  blob: Blob;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  durationSeconds: number;
  source: 'UPLOAD' | 'RECORDING';
  url: string;
}

/** "1:05" for 65 seconds. */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) {
    return '';
  }
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "820 KB" or "1.7 MB". */
export function formatSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Name on the buttons and file name stem of each recording. */
export const AUDIO_LABELS: Record<NoticeAudioType, { name: string; file: string }> = {
  MESSAGE: { name: 'consent message', file: 'message' },
  DECLARATION: { name: 'patient declaration', file: 'declaration' },
  GUARDIAN: { name: 'guardian message', file: 'guardian' },
};

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

/** The content type to send for a chosen file, or null when it is not an accepted audio file. */
export function audioTypeOf(file: {
  name: string;
  type: string;
}): string | null {
  const byExtension = AUDIO_TYPES[extensionOf(file.name)];
  if (byExtension) {
    return file.type && KNOWN_TYPES.includes(file.type)
      ? file.type
      : byExtension;
  }
  return null;
}

function extensionFor(contentType: string): string {
  if (contentType.startsWith('audio/ogg')) {
    return 'ogg';
  }
  return contentType.startsWith('audio/mp4') ? 'm4a' : 'webm';
}

/** Why a clip of this length cannot be used, or null. */
export function durationError(seconds: number): string | null {
  if (!isFinite(seconds) || seconds <= 0) {
    return 'Could not read the length of the audio. Try another file.';
  }
  if (seconds < AUDIO_MIN_SECONDS) {
    return `The audio is too short. It must be at least ${AUDIO_MIN_SECONDS} seconds.`;
  }
  if (seconds > AUDIO_MAX_SECONDS) {
    return `The audio is too long. It can be at most ${AUDIO_MAX_SECONDS / 60} minutes.`;
  }
  return null;
}

/** What Save will do to a recording: send a new clip, remove the saved one, or nothing (null). */
export type AudioChange = PendingAudio | 'REMOVE' | null;

let nextId = 0;

/**
 * One recording of a language (the message, the patient declaration or the guardian message): the
 * admin uploads a file or records the text being read. Nothing is sent from here; the change is
 * handed to the message screen and saved with the language's text in one call.
 */
/** "hi-message-3f2a9c0d1e4b.mp3" from "11/hi-message-3f2a9c0d1e4b.mp3". */
function fileNameOf(ref: string | null): string {
  const value = ref || '';
  return value.slice(value.lastIndexOf('/') + 1);
}

@Component({
  selector: 'app-consent-message-audio',
  templateUrl: './consent-message-audio.component.html',
  styleUrls: ['./consent-message-audio.component.css'],
})
export class ConsentMessageAudioComponent implements OnChanges, OnDestroy {
  /** Which recording this is. */
  @Input() type: NoticeAudioType = 'MESSAGE';
  /** The recording saved in the draft (its file reference), or null. */
  @Input() savedRef: string | null = null;
  /** Where the saved recording can be played, or null when no recording address is configured. */
  @Input() savedUrl: string | null = null;
  /** The published recording, shown when there is no draft; its file reference and playable link. */
  @Input() publishedRef: string | null = null;
  @Input() publishedUrl: string | null = null;
  /** The change Save will make; two-way bound with the message screen. */
  @Input() change: AudioChange = null;
  @Output() changeChange = new EventEmitter<AudioChange>();
  /** Why the recording cannot be changed now, or null. */
  @Input() blockedReason: string | null = null;
  /** The text this recording reads was edited since it was saved. */
  @Input() textEdited = false;
  /** A save is running. */
  @Input() busy = false;

  readonly accept = AUDIO_ACCEPT;
  readonly maxSizeLabel = formatSize(AUDIO_MAX_BYTES);
  readonly maxMinutes = AUDIO_MAX_SECONDS / 60;
  readonly formatDuration = formatDuration;
  readonly formatSize = formatSize;
  readonly rulesId = `cma-rules-${++nextId}`;

  error: string | null = null;
  checking = false;
  recording = false;
  elapsed = 0;

  /** A clip taken here and then saved: still playable from memory until the screen closes. */
  private local: { ref: string; url: string } | null = null;
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  ngOnChanges(changes: SimpleChanges) {
    const previous = changes['change']?.previousValue;
    if (previous && previous !== 'REMOVE' && previous !== this.change) {
      const ref = changes['savedRef'];
      const justSaved =
        this.change === null && !!ref && !!this.savedRef && ref.currentValue !== ref.previousValue;
      if (justSaved) {
        // Saved: keep the clip to play until the screen closes.
        this.dropLocal();
        this.local = { ref: this.savedRef as string, url: (previous as PendingAudio).url };
      } else {
        URL.revokeObjectURL((previous as PendingAudio).url);
      }
    }
    if (changes['type'] && !changes['type'].firstChange) {
      this.endRecording();
      this.error = null;
    }
  }

  ngOnDestroy() {
    this.endRecording();
    this.dropLocal();
    if (this.pending) {
      URL.revokeObjectURL(this.pending.url);
    }
  }

  /** "patient declaration": what the buttons name. */
  get name(): string {
    return AUDIO_LABELS[this.type].name;
  }

  /** The new clip Save will send, or null. */
  get pending(): PendingAudio | null {
    return this.change && this.change !== 'REMOVE' ? this.change : null;
  }

  get removing(): boolean {
    return this.change === 'REMOVE';
  }

  /** The saved file name, without the folder. */
  get savedName(): string {
    return fileNameOf(this.savedRef);
  }

  get publishedName(): string {
    return fileNameOf(this.publishedRef);
  }

  /** Where to play the saved recording: the server's copy, else the clip taken here. */
  get savedPlayUrl(): string | null {
    if (this.savedUrl) {
      return this.savedUrl;
    }
    return this.local && this.local.ref === this.savedRef ? this.local.url : null;
  }

  /** The published recording is shown instead of a draft one. */
  get showPublished(): boolean {
    return !this.savedRef && !this.pending && !!this.publishedRef;
  }

  get canRecord(): boolean {
    return this.recordingSupported();
  }

  get locked(): boolean {
    return !!this.blockedReason || this.busy || this.checking;
  }

  recordingSupported(): boolean {
    return (
      typeof MediaRecorder !== 'undefined' &&
      !!navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    );
  }

  /** Checks a chosen file and keeps it to play and save. */
  onFileChosen(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file || this.locked) {
      return;
    }
    this.error = null;
    const contentType = audioTypeOf(file);
    if (!contentType) {
      this.error = 'Choose an MP3, WAV, M4A, WebM or OGG audio file.';
      return;
    }
    if (file.size > AUDIO_MAX_BYTES) {
      this.error = `The file is too large. It can be at most ${this.maxSizeLabel}.`;
      return;
    }
    if (file.size === 0) {
      this.error = 'The file is empty.';
      return;
    }
    const url = URL.createObjectURL(file);
    this.checking = true;
    this.readDuration(url).then(
      (seconds) => {
        this.checking = false;
        const problem = durationError(seconds);
        if (problem) {
          URL.revokeObjectURL(url);
          this.error = problem;
          return;
        }
        this.emit({
          blob: file,
          fileName: file.name,
          contentType,
          sizeBytes: file.size,
          durationSeconds: Math.round(seconds),
          source: 'UPLOAD',
          url,
        });
      },
      () => {
        this.checking = false;
        URL.revokeObjectURL(url);
        this.error = 'Could not play this file. Check that it is an audio file.';
      },
    );
  }

  /** The length of an audio file, read from its metadata. */
  readDuration(url: string): Promise<number> {
    return new Promise((resolve, reject) => {
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => resolve(audio.duration);
      audio.onerror = () => reject(new Error('unreadable'));
      audio.src = url;
    });
  }

  async startRecording() {
    if (this.locked || this.recording || !this.canRecord) {
      return;
    }
    this.error = null;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      this.error =
        'Could not use the microphone. Allow microphone access, or upload an audio file instead.';
      return;
    }
    const mimeType = RECORDING_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    this.chunks = [];
    this.recorder = mimeType
      ? new MediaRecorder(this.stream, { mimeType })
      : new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };
    this.recorder.onstop = () => this.finishRecording();
    this.recorder.start(1000);
    this.recording = true;
    this.elapsed = 0;
    this.startedAt = Date.now();
    this.timer = setInterval(() => {
      this.elapsed = Math.floor((Date.now() - this.startedAt) / 1000);
      if (this.elapsed >= AUDIO_MAX_SECONDS) {
        this.stopRecording();
      }
    }, 1000);
  }

  stopRecording() {
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.stop();
    }
  }

  /** Called when the recorder has its last data: keeps the clip if it is usable. */
  finishRecording() {
    const seconds = Math.min(
      AUDIO_MAX_SECONDS,
      Math.round((Date.now() - this.startedAt) / 1000),
    );
    const type = (this.recorder?.mimeType || 'audio/webm').split(';')[0];
    const blob = new Blob(this.chunks, { type });
    this.endRecording();
    const problem = durationError(seconds);
    if (problem || blob.size === 0) {
      this.error = problem || 'Nothing was recorded. Check the microphone.';
      return;
    }
    if (blob.size > AUDIO_MAX_BYTES) {
      this.error = `The recording is too large. It can be at most ${this.maxSizeLabel}. Record a shorter clip or upload a compressed file.`;
      return;
    }
    this.emit({
      blob,
      fileName: `${AUDIO_LABELS[this.type].file}-recording.${extensionFor(type)}`,
      contentType: type,
      sizeBytes: blob.size,
      durationSeconds: seconds,
      source: 'RECORDING',
      url: URL.createObjectURL(blob),
    });
  }

  /** Marks the saved recording for removal on Save. */
  remove() {
    if (this.savedRef && !this.locked) {
      this.emit('REMOVE');
    }
  }

  /** Drops the new clip or the removal: Save leaves the recording as saved. */
  undo() {
    this.emit(null);
  }

  private emit(change: AudioChange) {
    const old = this.pending;
    if (old && old !== change) {
      URL.revokeObjectURL(old.url);
    }
    this.change = change;
    this.changeChange.emit(change);
  }

  private dropLocal() {
    if (this.local) {
      URL.revokeObjectURL(this.local.url);
      this.local = null;
    }
  }

  private endRecording() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.recorder = null;
    this.recording = false;
  }
}
