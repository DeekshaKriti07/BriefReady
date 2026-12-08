import { describe, expect, it, vi } from 'vitest';
import {
  appendTranscriptSegment,
  MAX_REQUEST_PLUS_REPLY_CHARS,
  selectPreferredEnglishVoice,
  VoiceAssistantController,
  type SpeechRecognitionErrorEventLike,
  type SpeechRecognitionEventLike,
  type SpeechRecognitionLike,
  type SpeechSynthesisLike,
  type SpeechSynthesisUtteranceLike,
  type SpeechSynthesisVoiceLike,
  type VoiceEnvironment,
  type VoiceSnapshot,
} from '../../src/ui/voice-assistant';

class MockRecognition implements SpeechRecognitionLike {
  lang = '';
  continuous = false;
  interimResults = false;
  onstart: (() => void) | null = null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null = null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null = null;
  onend: (() => void) | null = null;
  startCalls = 0;
  stopCalls = 0;
  abortCalls = 0;
  start() {
    this.startCalls++;
  }
  stop() {
    this.stopCalls++;
  }
  abort() {
    this.abortCalls++;
  }
}

class MockSynthesis implements SpeechSynthesisLike {
  speaking = false;
  voices: SpeechSynthesisVoiceLike[] = [];
  spoken: SpeechSynthesisUtteranceLike[] = [];
  cancelled = 0;
  private listeners = new Set<() => void>();
  getVoices() {
    return this.voices;
  }
  speak(utterance: SpeechSynthesisUtteranceLike) {
    this.speaking = true;
    this.spoken.push(utterance);
    utterance.onstart?.();
  }
  cancel() {
    this.speaking = false;
    this.cancelled++;
  }
  addEventListener(_type: 'voiceschanged', listener: () => void) {
    this.listeners.add(listener);
  }
  removeEventListener(_type: 'voiceschanged', listener: () => void) {
    this.listeners.delete(listener);
  }
  emitVoicesChanged() {
    for (const listener of this.listeners) listener();
  }
}

function makeController(overrides: Partial<VoiceEnvironment> = {}) {
  let transcript = '';
  let latest: VoiceSnapshot | undefined;
  let finalCount = 0;
  const instances: MockRecognition[] = [];
  const synth = new MockSynthesis();

  class BoundRecognition extends MockRecognition {
    constructor() {
      super();
      instances.push(this);
    }
  }

  const env: VoiceEnvironment = {
    getRecognitionCtor: () => BoundRecognition,
    getSynthesis: () => synth,
    createUtterance: (text: string) => ({
      text,
      lang: 'en-US',
      voice: null,
      onstart: null,
      onend: null,
      onerror: null,
    }),
    isSecureContext: () => true,
    maxSessionMs: 60000,
    stopRecoveryMs: 2500,
    ...overrides,
  };

  const controller = new VoiceAssistantController(env, {
    getTranscript: () => transcript,
    setTranscript: value => {
      transcript = value;
    },
    onFinalTranscript: () => {
      finalCount++;
    },
    onStateChange: snap => {
      latest = snap;
    },
  });

  return {
    controller,
    synth,
    instances,
    getTranscript: () => transcript,
    setTranscript: (value: string) => {
      transcript = value;
    },
    getLatest: () => latest!,
    getFinalCount: () => finalCount,
  };
}

describe('voice assistant controller (mocked speech APIs)', () => {
  it('detects unsupported speech APIs cleanly', () => {
    const { controller, getLatest } = makeController({
      getRecognitionCtor: () => undefined,
      getSynthesis: () => undefined,
    });
    expect(getLatest().recognitionSupported).toBe(false);
    expect(getLatest().synthesisSupported).toBe(false);
    expect(controller.startListening()).toBe(false);
    expect(getLatest().state).toBe('error');
    expect(getLatest().statusText).toBe('Not supported');
    controller.dispose();
  });

  it('enforces explicit consent before starting microphone dictation', () => {
    const { controller, instances, getLatest } = makeController();
    expect(controller.startListening()).toBe(false);
    expect(instances).toHaveLength(0);
    expect(getLatest().state).toBe('error');

    controller.setConsent(true);
    expect(controller.startListening('en-IN')).toBe(true);
    expect(instances).toHaveLength(1);
    expect(instances[0]!.lang).toBe('en-IN');
    expect(getLatest().state).toBe('requesting');
    expect(getLatest().statusText).toBe('Requesting microphone…');
    controller.dispose();
  });

  it('transitions start -> listening -> stopping -> review cleanly', () => {
    const { controller, instances, setTranscript, getLatest } = makeController();
    controller.setConsent(true);
    controller.startListening();
    expect(getLatest().state).toBe('requesting');
    expect(controller.startListening()).toBe(false);
    expect(instances).toHaveLength(1);

    instances[0]!.onstart?.();
    expect(getLatest().state).toBe('listening');
    expect(getLatest().statusText).toBe('Listening');

    setTranscript('Five pages.');
    controller.stopListening();
    expect(getLatest().state).toBe('stopping');
    expect(getLatest().statusText).toBe('Stopping…');
    instances[0]!.onend?.();
    expect(getLatest().state).toBe('review');
    expect(getLatest().statusText).toBe('Ready for review');
    controller.dispose();
  });

  it('handles permission denial, no-speech, and network/provider errors', () => {
    const { controller, instances, getLatest } = makeController();
    controller.setConsent(true);

    controller.startListening();
    instances[0]!.onerror?.({ error: 'not-allowed' });
    expect(getLatest().state).toBe('error');
    expect(getLatest().statusText).toBe('Permission denied');

    controller.startListening();
    instances[1]!.onerror?.({ error: 'no-speech' });
    expect(getLatest().state).toBe('error');
    expect(getLatest().statusText).toBe('No speech detected');

    controller.startListening();
    instances[2]!.onerror?.({ error: 'network' });
    expect(getLatest().state).toBe('error');
    expect(getLatest().statusText).toBe('Network/provider error');
    controller.dispose();
  });

  it('deduplicates final results while preserving existing typed text', () => {
    const { controller, instances, setTranscript, getTranscript, getLatest, getFinalCount } =
      makeController();
    setTranscript('Existing typed note.');
    controller.setConsent(true);
    controller.startListening();
    const rec = instances[0]!;
    rec.onstart?.();

    rec.onresult?.({
      resultIndex: 0,
      results: {
        length: 2,
        0: { isFinal: true, length: 1, 0: { transcript: 'We need five pages.' } },
        1: { isFinal: false, length: 1, 0: { transcript: 'The deadline' } },
      },
    });
    expect(getTranscript()).toBe('Existing typed note. We need five pages.');
    expect(getLatest().interimText).toBe('The deadline');
    expect(getFinalCount()).toBe(1);

    rec.onresult?.({
      resultIndex: 0,
      results: {
        length: 2,
        0: { isFinal: true, length: 1, 0: { transcript: 'We need five pages.' } },
        1: { isFinal: true, length: 1, 0: { transcript: 'The deadline is 20 December.' } },
      },
    });
    expect(getTranscript()).toBe(
      'Existing typed note. We need five pages. The deadline is 20 December.',
    );
    expect(getFinalCount()).toBe(2);
    controller.dispose();
  });

  it('cancels session, discards interim speech, preserves accepted text, and ignores stale callbacks', () => {
    const { controller, instances, setTranscript, getTranscript, getLatest } = makeController();
    setTranscript('Accepted words');
    controller.setConsent(true);
    controller.startListening();
    const rec = instances[0]!;
    rec.onstart?.();

    const savedOnResult = rec.onresult;
    controller.cancelListening();
    expect(rec.abortCalls).toBe(1);
    expect(getLatest().interimText).toBe('');
    expect(getTranscript()).toBe('Accepted words');

    savedOnResult?.({
      resultIndex: 0,
      results: {
        length: 1,
        0: { isFinal: true, length: 1, 0: { transcript: 'Stale late phrase' } },
      },
    });
    expect(getTranscript()).toBe('Accepted words');
    controller.dispose();
  });

  it('stops automatically after the 60-second session timeout', () => {
    vi.useFakeTimers();
    const { controller, instances, getLatest } = makeController({ maxSessionMs: 60000 });
    controller.setConsent(true);
    controller.startListening();
    instances[0]!.onstart?.();
    vi.advanceTimersByTime(60000);
    expect(instances[0]!.stopCalls).toBe(1);
    expect(getLatest().state).toBe('stopping');
    vi.useRealTimers();
    controller.dispose();
  });

  it('selects local English synthesis voice, handles voiceschanged, and cancels on dispose', () => {
    const { controller, synth, getLatest } = makeController();
    synth.voices = [{ name: 'Remote EN', lang: 'en-US', localService: false }];
    synth.emitVoicesChanged();
    expect(getLatest().voiceNote).toMatch(/Remote EN/);

    synth.voices = [
      { name: 'Remote EN', lang: 'en-US', localService: false },
      { name: 'Local UK', lang: 'en-GB', localService: true },
    ];
    synth.emitVoicesChanged();
    expect(selectPreferredEnglishVoice(synth.voices).isLocal).toBe(true);

    controller.readQuestionAloud('What is the target launch date?');
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0]!.voice?.name).toBe('Local UK');

    controller.dispose();
    expect(synth.cancelled).toBeGreaterThan(0);
  });

  it('enforces the 50,000-character limit constant and clean transcript joining', () => {
    expect(MAX_REQUEST_PLUS_REPLY_CHARS).toBe(50000);
    expect(appendTranscriptSegment('', '  Hello  ')).toBe('Hello');
    expect(appendTranscriptSegment('First.', 'Second.')).toBe('First. Second.');
  });
});
