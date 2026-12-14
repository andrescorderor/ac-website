/**
 * Motor de Captura de Voz $0 USD (100% gratuito, sin servidores externos de pago):
 * 1. Primario: Web Speech API nativa del navegador (`SpeechRecognition` / `webkitSpeechRecognition` en `es-MX`) con transcripción en vivo.
 * 2. Respaldo Universal (PWA en pantalla de inicio iOS / Firefox): `MediaRecorder` en memoria (0 bytes en Storage) para envío multimodal directo a Gemini Flash Free Tier.
 */

export type VoiceCaptureResult =
  | { kind: 'text'; transcript: string }
  | { kind: 'audio'; base64: string; mimeType: string; durationSec: number }
  | { kind: 'empty' };

export interface VoiceSessionCallbacks {
  onInterimText?: (text: string) => void;
  onModeResolved?: (mode: 'speech_api' | 'audio_recorder') => void;
  onComplete: (result: VoiceCaptureResult) => void;
  onError: (message: string) => void;
}

export interface ActiveVoiceSession {
  stopAndSubmit: () => void;
  cancel: () => void;
}

function getSpeechRecognitionCtor(): any | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('No se pudo procesar el audio capturado.'));
    reader.readAsDataURL(blob);
  });
}

async function startMediaRecorderFallback(callbacks: VoiceSessionCallbacks): Promise<ActiveVoiceSession> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Tu navegador no permite acceso al micrófono en este contexto.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  callbacks.onModeResolved?.('audio_recorder');

  const mimeType = pickSupportedAudioMime();
  const recorderOptions: MediaRecorderOptions = {
    audioBitsPerSecond: 32000,
    ...(mimeType ? { mimeType } : {}),
  };

  const recorder = new MediaRecorder(stream, recorderOptions);
  const chunks: BlobPart[] = [];
  const startedAt = Date.now();
  let cancelled = false;
  let finalized = false;

  const releaseStream = () => {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignorar errores al liberar pista
      }
    });
  };

  // Límite preventivo de 45 segundos para mantener payload ligero (<180 KB)
  const maxTimer = window.setTimeout(() => {
    if (recorder.state === 'recording') {
      recorder.stop();
    }
  }, 45000);

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  recorder.onerror = () => {
    window.clearTimeout(maxTimer);
    releaseStream();
    if (!finalized && !cancelled) {
      finalized = true;
      callbacks.onError('Ocurrió un problema al grabar el micrófono de tu dispositivo.');
    }
  };

  recorder.onstop = async () => {
    window.clearTimeout(maxTimer);
    releaseStream();
    if (finalized) return;
    finalized = true;

    if (cancelled) {
      callbacks.onComplete({ kind: 'empty' });
      return;
    }

    const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    const effectiveMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
    const blob = new Blob(chunks, { type: effectiveMime });

    if (blob.size < 400) {
      callbacks.onComplete({ kind: 'empty' });
      return;
    }

    try {
      const base64 = await blobToBase64(blob);
      callbacks.onComplete({
        kind: 'audio',
        base64,
        mimeType: effectiveMime,
        durationSec,
      });
    } catch (err: any) {
      callbacks.onError(err?.message || 'No se pudo codificar el audio.');
    }
  };

  recorder.start(250);

  return {
    stopAndSubmit: () => {
      if (recorder.state === 'recording') {
        recorder.stop();
      }
    },
    cancel: () => {
      cancelled = true;
      window.clearTimeout(maxTimer);
      if (recorder.state === 'recording') {
        recorder.stop();
      } else {
        releaseStream();
      }
    },
  };
}

export async function startVoiceCapture(callbacks: VoiceSessionCallbacks): Promise<ActiveVoiceSession> {
  const SpeechCtor = getSpeechRecognitionCtor();

  if (!SpeechCtor) {
    return startMediaRecorderFallback(callbacks);
  }

  let fallbackSession: ActiveVoiceSession | null = null;
  let cancelled = false;
  let completed = false;
  let finalTranscript = '';
  let latestInterim = '';
  let silenceTimer: number | null = null;

  const clearSilenceTimer = () => {
    if (silenceTimer !== null) {
      window.clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  };

  const recognition = new SpeechCtor();
  recognition.lang = 'es-MX';
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  const armSilenceAutoStop = () => {
    clearSilenceTimer();
    silenceTimer = window.setTimeout(() => {
      try {
        recognition.stop();
      } catch {
        // Ignorar si ya se detuvo
      }
    }, 2400);
  };

  recognition.onstart = () => {
    callbacks.onModeResolved?.('speech_api');
  };

  recognition.onresult = (event: any) => {
    let interimChunk = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      const text = String(res?.[0]?.transcript || '');
      if (res.isFinal) {
        finalTranscript = `${finalTranscript} ${text}`.trim();
      } else {
        interimChunk += text;
      }
    }
    latestInterim = interimChunk.trim();
    const combined = `${finalTranscript} ${latestInterim}`.trim();
    callbacks.onInterimText?.(combined);
    if (combined) {
      armSilenceAutoStop();
    }
  };

  recognition.onerror = async (event: any) => {
    clearSilenceTimer();
    const code = String(event?.error || '');

    if (cancelled || completed) return;

    // Si el servicio de dictado nativo está bloqueado (ej. PWA standalone en iOS), cambiar a grabación de audio multimodal con Gemini
    if (code === 'service-not-allowed' || code === 'network' || code === 'language-not-supported') {
      try {
        fallbackSession = await startMediaRecorderFallback(callbacks);
        return;
      } catch (fbErr: any) {
        completed = true;
        callbacks.onError(fbErr?.message || 'No se pudo activar el micrófono.');
        return;
      }
    }

    if (code === 'not-allowed' || code === 'audio-capture') {
      completed = true;
      callbacks.onError('Permite el acceso al micrófono en tu navegador para dictar por voz.');
      return;
    }

    if (code === 'no-speech' || code === 'aborted') {
      completed = true;
      const captured = `${finalTranscript} ${latestInterim}`.trim();
      callbacks.onComplete(captured ? { kind: 'text', transcript: captured } : { kind: 'empty' });
      return;
    }

    completed = true;
    callbacks.onError(`Error de reconocimiento de voz (${code || 'desconocido'}).`);
  };

  recognition.onend = () => {
    clearSilenceTimer();
    if (fallbackSession || completed) return;
    completed = true;
    if (cancelled) {
      callbacks.onComplete({ kind: 'empty' });
      return;
    }
    const captured = `${finalTranscript} ${latestInterim}`.trim();
    callbacks.onComplete(captured ? { kind: 'text', transcript: captured } : { kind: 'empty' });
  };

  try {
    recognition.start();
  } catch {
    return startMediaRecorderFallback(callbacks);
  }

  return {
    stopAndSubmit: () => {
      clearSilenceTimer();
      if (fallbackSession) {
        fallbackSession.stopAndSubmit();
        return;
      }
      try {
        recognition.stop();
      } catch {
        // Ignorar si ya finalizó
      }
    },
    cancel: () => {
      cancelled = true;
      clearSilenceTimer();
      if (fallbackSession) {
        fallbackSession.cancel();
        return;
      }
      try {
        recognition.abort();
      } catch {
        // Ignorar
      }
    },
  };
}

/**
 * Síntesis de voz gratuita nativa del navegador (`window.speechSynthesis`).
 */
export function speakAssistantReply(rawText: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const clean = rawText
      .replace(/[*_`#>-]/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 340);
    if (!clean) return;

    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'es-MX';
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignorar si el navegador restringe síntesis sin gesto previo
  }
}

export function stopAssistantSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignorar
  }
}
