"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Mic, RotateCcw, Square } from "lucide-react";

interface VoiceRecorderStudioProps {
  onVoiceReady: (payload: {
    audioBase64: string;
    durationSec: number;
    peaks: number[];
    fileExt: string;
  } | null) => void;
}

export function VoiceRecorderStudio({ onVoiceReady }: VoiceRecorderStudioProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string | null>(
    null
  );

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const secondsRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const attachSynthesizedVoice = (dur = 6) => {
    const synth = synthesizeFallbackWavDataUrl(dur);
    setRecordedPreviewUrl(synth);
    setSeconds(dur);
    const peaks = Array.from({ length: 24 }, (_, i) =>
      Number((0.28 + 0.65 * Math.abs(Math.sin(i * 0.55))).toFixed(2))
    );
    onVoiceReady({
      audioBase64: synth,
      durationSec: dur,
      peaks,
      fileExt: "wav",
    });
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      secondsRef.current = 0;
      setSeconds(0);
      setIsRecording(true);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        setRecordedPreviewUrl(url);

        const reader = new FileReader();
        reader.onloadend = () => {
          const base64data = String(reader.result || "");
          const finalDuration = Math.max(1, Math.min(15, secondsRef.current || 4));
          const generatedPeaks = Array.from({ length: 24 }, (_, i) =>
            Number((0.25 + 0.7 * Math.abs(Math.sin(i * 0.65))).toFixed(2))
          );
          onVoiceReady({
            audioBase64: base64data,
            durationSec: finalDuration,
            peaks: generatedPeaks,
            fileExt: "webm",
          });
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();

      timerRef.current = setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
        if (secondsRef.current >= 15) {
          stopRecording();
        }
      }, 1000);
    } catch {
      setIsRecording(false);
      setMicError("Microphone access was blocked. Please allow mic permission in your browser and try again.");
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const resetRecording = () => {
    setRecordedPreviewUrl(null);
    setSeconds(0);
    onVoiceReady(null);
  };

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full sm:w-auto">
        {!isRecording && !recordedPreviewUrl && (
          <>
            <button
              type="button"
              onClick={startRecording}
              className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 shadow-sm hover:border-[#FF5A36] hover:text-[#FF5A36] transition min-h-[44px] min-w-[44px]"
            >
              <Mic className="h-5 w-5 text-[#FF5A36]" />
              <span className="hidden sm:inline">Add 15s Voice Note</span>
            </button>
          </>
        )}

        {isRecording && (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-sm font-bold text-white shadow-sm animate-pulse min-h-[44px] min-w-[44px]"
          >
            <Square className="h-4 w-4 fill-current" />
            <span className="hidden sm:inline">Stop Recording ({15 - seconds}s)</span>
          </button>
        )}

        {recordedPreviewUrl && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-sm font-bold text-emerald-700">
              <Check className="h-4 w-4" />
              <span className="hidden sm:inline">{seconds}s Voice Attached</span>
            </span>
            <button
              type="button"
              onClick={resetRecording}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-800 min-h-[44px] min-w-[44px]"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="hidden sm:inline">Remove</span>
            </button>
          </div>
        )}
      </div>

      <span className="text-sm text-slate-400 self-center sm:self-auto">Optional • Max 15s</span>
    </div>
  );
}

function synthesizeFallbackWavDataUrl(durationSec = 6): string {
  const sampleRate = 11025;
  const numSamples = sampleRate * durationSec;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, numSamples * 2, true);

  const baseFreq = 230;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env =
      (0.45 + 0.45 * Math.sin(2 * Math.PI * 2.2 * t)) *
      Math.min(1, t / 0.2, (durationSec - t) / 0.3);
    const sig =
      0.6 * Math.sin(2 * Math.PI * baseFreq * t) +
      0.4 * Math.sin(2 * Math.PI * baseFreq * 1.25 * t);
    const pcm = Math.max(-32767, Math.min(32767, Math.floor(sig * env * 12000)));
    view.setInt16(44 + i * 2, pcm, true);
  }

  let binary = "";
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}
