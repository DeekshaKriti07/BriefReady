export type VoiceState = 'idle' | 'requesting' | 'listening' | 'stopping' | 'review' | 'error';

export type VoiceErrorCode =
  | 'unsupported'
  | 'not-allowed'
  | 'audio-capture'
  | 'no-speech'
  | 'network'
  | 'language-not-supported'
  | 'aborted'
  | 'timeout'
  | 'unknown';

export interface SpeechAlternativeLike {
  transcript: string;
}

export interface SpeechResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechAlternativeLike | undefined;
}

export interface SpeechResultListLike {
  readonly length: number;
  [index: number]: SpeechResultLike | undefined;
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex?: number;
  readonly results: SpeechResultListLike;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error?: string;
  readonly message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export interface SpeechSynthesisVoiceLike {
  readonly lang: string;
  readonly localService: boolean;
  readonly name: string;
  readonly default?: boolean;
}

export interface SpeechSynthesisUtteranceLike {
  text: string;
  lang: string;
  voice: SpeechSynthesisVoiceLike | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

export interface SpeechSynthesisLike {
  readonly speaking: boolean;
  getVoices(): SpeechSynthesisVoiceLike[];
  speak(utterance: SpeechSynthesisUtteranceLike): void;
  cancel(): void;
  addEventListener?(type: 'voiceschanged', listener: () => void): void;
  removeEventListener?(type: 'voiceschanged', listener: () => void): void;
}

export interface VoiceEnvironment {
  getRecognitionCtor: () => SpeechRecognitionCtor | undefined;
  getSynthesis: () => SpeechSynthesisLike | undefined;
  createUtterance: (text: string) => SpeechSynthesisUtteranceLike | undefined;
  isSecureContext: () => boolean;
  maxSessionMs?: number;
  stopRecoveryMs?: number;
}

export interface VoiceSnapshot {
  state: VoiceState;
  statusText: string;
  interimText: string;
  errorText: string;
  recognitionSupported: boolean;
  synthesisSupported: boolean;
  speaking: boolean;
  voiceNote: string;
}

export const SPEECH_DISCLOSURE =
  'Browser speech recognition may send audio to your browser provider for processing. Do not dictate confidential information. You can type instead.';

export const MAX_REQUEST_PLUS_REPLY_CHARS = 50000;

export function createBrowserVoiceEnvironment(win: Window = window): VoiceEnvironment {
  const host = win as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
    speechSynthesis?: SpeechSynthesisLike;
    SpeechSynthesisUtterance?: new (text: string) => SpeechSynthesisUtteranceLike;
    isSecureContext?: boolean;
  };
  return {
    getRecognitionCtor: () => host.SpeechRecognition ?? host.webkitSpeechRecognition,
    getSynthesis: () =>
      host.speechSynthesis && typeof host.SpeechSynthesisUtterance === 'function'
        ? host.speechSynthesis
        : undefined,
    createUtterance: (text: string) =>
      typeof host.SpeechSynthesisUtterance === 'function'
        ? new host.SpeechSynthesisUtterance(text)
        : undefined,
    isSecureContext: () => host.isSecureContext !== false,
  };
}

export function selectPreferredEnglishVoice(
  voices: readonly SpeechSynthesisVoiceLike[],
): { voice: SpeechSynthesisVoiceLike | null; isLocal: boolean; note: string } {
  const english = voices.filter(v => v.lang.toLowerCase().startsWith('en'));
  const localEnglish = english.find(v => v.localService);
  if (localEnglish) {
    return {
      voice: localEnglish,
      isLocal: true,
      note: `Using device voice (${localEnglish.name}). Spoken playback stays separate from transcription.`,
    };
  }
  const anyEnglish = english[0] ?? voices.find(v => v.default) ?? voices[0] ?? null;
  if (anyEnglish) {
    return {
      voice: anyEnglish,
      isLocal: Boolean(anyEnglish.localService),
      note: `Using browser voice (${anyEnglish.name}); no local English voice was reported.`,
    };
  }
  return {
    voice: null,
    isLocal: false,
    note: 'No speech synthesis voice is available yet; read the question on screen.',
  };
}

export function appendTranscriptSegment(existing: string, addition: string): string {
  const clean = addition.trim();
  if (!clean) return existing;
  if (!existing.trim()) return clean;
  return /\s$/.test(existing) ? existing + clean : existing + ' ' + clean;
}

export function mapSpeechError(
  rawError: string | undefined,
  secureContext: boolean,
): { code: VoiceErrorCode; status: string; message: string } {
  switch (rawError) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        code: 'not-allowed',
        status: 'Permission denied',
        message: secureContext
          ? 'Microphone permission or speech service was denied. Allow microphone access in browser site settings to dictate, or type your answer below.'
          : 'Microphone access requires HTTPS or localhost. Open this site over HTTPS or type your answer below.',
      };
    case 'audio-capture':
      return {
        code: 'audio-capture',
        status: 'No microphone detected',
        message: 'No working microphone was detected. Check your input device or type your answer below.',
      };
    case 'no-speech':
      return {
        code: 'no-speech',
        status: 'No speech detected',
        message: 'No speech was detected. Try speaking again or type your answer below.',
      };
    case 'network':
      return {
        code: 'network',
        status: 'Network/provider error',
        message: 'Browser speech recognition service failed or is offline. Type your answer below.',
      };
    case 'language-not-supported':
      return {
        code: 'language-not-supported',
        status: 'Unsupported language',
        message: 'Selected speech language is not supported by this browser. Choose another English locale or type instead.',
      };
    case 'aborted':
      return {
        code: 'aborted',
        status: 'Cancelled',
        message: 'Speech recognition was cancelled. Previously accepted text is preserved.',
      };
    default:
      return {
        code: 'unknown',
        status: 'Network/provider error',
        message: 'Speech recognition could not complete. Type your answer below.',
      };
  }
}

export interface VoiceControllerCallbacks {
  getTranscript: () => string;
  setTranscript: (value: string) => void;
  onFinalTranscript: () => void;
  onStateChange: (snapshot: VoiceSnapshot) => void;
}

export class VoiceAssistantController {
  private readonly env: VoiceEnvironment;
  private readonly cb: VoiceControllerCallbacks;
  private state: VoiceState = 'idle';
  private statusText: string;
  private interimText = '';
  private errorText = '';
  private voiceNote = '';
  private speaking = false;
  private consentAcknowledged = false;
  private sessionToken = 0;
  private activeRecognition: SpeechRecognitionLike | null = null;
  private sessionTimer: ReturnType<typeof setTimeout> | undefined;
  private stopTimer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;
  private processedFinalCount = 0;
  private voicesListener: (() => void) | null = null;

  constructor(env: VoiceEnvironment, cb: VoiceControllerCallbacks) {
    this.env = env;
    this.cb = cb;
    this.statusText = this.env.getRecognitionCtor() ? 'Ready' : 'Not supported';
    const synth = this.env.getSynthesis();
    if (synth?.addEventListener) {
      this.voicesListener = () => {
        if (!this.disposed) {
          this.refreshVoiceNote();
          this.emit();
        }
      };
      synth.addEventListener('voiceschanged', this.voicesListener);
    }
    this.refreshVoiceNote();
    this.emit();
  }

  getSnapshot(): VoiceSnapshot {
    return {
      state: this.state,
      statusText: this.statusText,
      interimText: this.interimText,
      errorText: this.errorText,
      recognitionSupported: Boolean(this.env.getRecognitionCtor()),
      synthesisSupported: Boolean(this.env.getSynthesis()),
      speaking: this.speaking,
      voiceNote: this.voiceNote,
    };
  }

  setConsent(acknowledged: boolean): void {
    this.consentAcknowledged = acknowledged;
    this.emit();
  }

  readQuestionAloud(questionText: string): void {
    if (this.disposed) return;
    const synth = this.env.getSynthesis();
    if (!synth) {
      this.voiceNote = 'Speech synthesis is unavailable in this browser. Read the question on screen.';
      this.emit();
      return;
    }
    if (this.state === 'requesting' || this.state === 'listening' || this.state === 'stopping') {
      this.voiceNote = 'Stop or cancel dictation before reading the question aloud.';
      this.emit();
      return;
    }
    const text = questionText.trim();
    if (!text) return;

    synth.cancel();
    const utterance = this.env.createUtterance(text);
    if (!utterance) return;
    const picked = selectPreferredEnglishVoice(synth.getVoices());
    utterance.voice = picked.voice;
    utterance.lang = picked.voice?.lang ?? 'en-US';
    this.voiceNote = picked.note;

    const token = this.sessionToken;
    utterance.onstart = () => {
      if (this.disposed || token !== this.sessionToken) return;
      this.speaking = true;
      this.emit();
    };
    utterance.onend = () => {
      if (this.disposed) return;
      this.speaking = false;
      this.emit();
    };
    utterance.onerror = () => {
      if (this.disposed) return;
      this.speaking = false;
      this.voiceNote = 'Question audio could not play in this browser. Read the question on screen.';
      this.emit();
    };
    synth.speak(utterance);
    this.emit();
  }

  startListening(lang = 'en-US'): boolean {
    if (this.disposed) return false;
    if (this.state === 'requesting' || this.state === 'listening' || this.state === 'stopping') {
      return false;
    }
    const Ctor = this.env.getRecognitionCtor();
    if (!Ctor) {
      this.state = 'error';
      this.statusText = 'Not supported';
      this.errorText = 'Browser speech recognition is unavailable here. Type your answer below.';
      this.emit();
      return false;
    }
    if (!this.consentAcknowledged) {
      this.state = 'error';
      this.statusText = 'Consent required';
      this.errorText = 'Acknowledge the speech-processing disclosure before starting microphone dictation.';
      this.emit();
      return false;
    }

    this.stopSpeaking();

    const token = ++this.sessionToken;
    this.clearTimers();
    this.processedFinalCount = 0;
    this.interimText = '';
    this.errorText = '';
    this.state = 'requesting';
    this.statusText = 'Requesting microphone…';
    this.emit();

    let recognition: SpeechRecognitionLike;
    try {
      recognition = new Ctor();
    } catch {
      this.state = 'error';
      this.statusText = 'Network/provider error';
      this.errorText = 'Speech recognition could not be initialised. Type your answer below.';
      this.emit();
      return false;
    }

    recognition.lang = lang || 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    this.activeRecognition = recognition;

    const maxMs = this.env.maxSessionMs ?? 60000;
    this.sessionTimer = globalThis.setTimeout(() => {
      if (this.disposed || token !== this.sessionToken) return;
      this.errorText = 'Dictation stopped automatically after the 60-second session limit.';
      this.stopListening();
    }, maxMs);

    recognition.onstart = () => {
      if (this.disposed || token !== this.sessionToken) return;
      this.state = 'listening';
      this.statusText = 'Listening';
      this.emit();
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      if (this.disposed || token !== this.sessionToken) return;
      const startIndex = Math.max(event.resultIndex ?? 0, this.processedFinalCount);
      let finalChunk = '';
      let interimChunk = '';
      for (let i = startIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript ?? '';
        if (!transcript) continue;
        if (result?.isFinal) {
          if (i >= this.processedFinalCount) {
            finalChunk = appendTranscriptSegment(finalChunk, transcript);
            this.processedFinalCount = i + 1;
          }
        } else {
          interimChunk = appendTranscriptSegment(interimChunk, transcript);
        }
      }
      if (finalChunk) {
        const updated = appendTranscriptSegment(this.cb.getTranscript(), finalChunk);
        this.cb.setTranscript(updated);
        this.cb.onFinalTranscript();
      }
      this.interimText = interimChunk;
      this.emit();
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (this.disposed || token !== this.sessionToken) return;
      this.clearTimers();
      this.activeRecognition = null;
      this.interimText = '';
      const mapped = mapSpeechError(event.error, this.env.isSecureContext());
      this.state = 'error';
      this.statusText = mapped.status;
      this.errorText = mapped.message;
      this.emit();
    };

    recognition.onend = () => {
      if (this.disposed || token !== this.sessionToken) return;
      this.clearTimers();
      this.activeRecognition = null;
      this.interimText = '';
      if (this.state !== 'error') {
        const hasDraft = Boolean(this.cb.getTranscript().trim());
        this.state = hasDraft ? 'review' : 'idle';
        this.statusText = hasDraft ? 'Ready for review' : 'Ready';
      }
      this.emit();
    };

    try {
      recognition.start();
      return true;
    } catch {
      if (token === this.sessionToken) {
        this.clearTimers();
        this.activeRecognition = null;
        this.state = 'error';
        this.statusText = 'Network/provider error';
        this.errorText = 'Microphone dictation could not start. Type your answer below.';
        this.emit();
      }
      return false;
    }
  }

  stopListening(): void {
    if (this.disposed) return;
    if (this.state !== 'requesting' && this.state !== 'listening') return;
    if (!this.activeRecognition) return;
    const token = this.sessionToken;
    this.state = 'stopping';
    this.statusText = 'Stopping…';
    this.emit();
    try {
      this.activeRecognition.stop();
    } catch {
      this.finishStopping(token);
      return;
    }
    const recoveryMs = this.env.stopRecoveryMs ?? 2500;
    this.stopTimer = globalThis.setTimeout(() => {
      if (this.disposed || token !== this.sessionToken || this.state !== 'stopping') return;
      this.finishStopping(token);
    }, recoveryMs);
  }

  cancelListening(reason?: string): void {
    if (this.disposed) return;
    this.stopSpeaking();
    const hadSession =
      this.state === 'requesting' || this.state === 'listening' || this.state === 'stopping';
    const rec = this.activeRecognition;
    this.sessionToken++;
    this.clearTimers();
    this.activeRecognition = null;
    this.interimText = '';
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore browser abort errors during teardown/cancel.
      }
    }
    if (hadSession || reason) {
      const hasDraft = Boolean(this.cb.getTranscript().trim());
      this.state = hasDraft ? 'review' : 'idle';
      this.statusText = hasDraft ? 'Ready for review' : (this.env.getRecognitionCtor() ? 'Ready' : 'Not supported');
      this.errorText = reason ?? 'Dictation cancelled. Unaccepted interim speech was discarded.';
      this.emit();
    }
  }

  private finishStopping(token: number): void {
    if (this.disposed || token !== this.sessionToken) return;
    this.clearTimers();
    const rec = this.activeRecognition;
    this.activeRecognition = null;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore abort errors after bounded stop recovery.
      }
    }
    this.interimText = '';
    const hasDraft = Boolean(this.cb.getTranscript().trim());
    this.state = hasDraft ? 'review' : 'idle';
    this.statusText = hasDraft ? 'Ready for review' : (this.env.getRecognitionCtor() ? 'Ready' : 'Not supported');
    this.emit();
  }

  private stopSpeaking(): void {
    const synth = this.env.getSynthesis();
    if (synth && (this.speaking || synth.speaking)) {
      synth.cancel();
    }
    this.speaking = false;
  }

  private refreshVoiceNote(): void {
    const synth = this.env.getSynthesis();
    if (!synth) {
      this.voiceNote = 'Speech synthesis is unavailable in this browser. Read the question on screen.';
      return;
    }
    this.voiceNote = selectPreferredEnglishVoice(synth.getVoices()).note;
  }

  private clearTimers(): void {
    if (this.sessionTimer !== undefined) {
      clearTimeout(this.sessionTimer);
      this.sessionTimer = undefined;
    }
    if (this.stopTimer !== undefined) {
      clearTimeout(this.stopTimer);
      this.stopTimer = undefined;
    }
  }

  private emit(): void {
    if (!this.disposed) this.cb.onStateChange(this.getSnapshot());
  }

  dispose(): void {
    if (this.disposed) return;
    this.cancelListening();
    this.disposed = true;
    const synth = this.env.getSynthesis();
    if (synth?.removeEventListener && this.voicesListener) {
      synth.removeEventListener('voiceschanged', this.voicesListener);
      this.voicesListener = null;
    }
  }
}
