"use client";

import React, { useEffect, useRef, useState } from "react";
import { AudioLines, Pause, Play } from "lucide-react";
import { voxaApi } from "@/lib/api";

interface VoiceWaveformPlayerProps {
  audioUrl: string;
  durationSec?: number | null;
  peaks?: number[];
}

type VoiceMode = "normal" | "deep" | "chipmunk";

const DEFAULT_PEAKS = [
  0.3, 0.55, 0.75, 0.45, 0.88, 0.65, 0.35, 0.92, 0.74, 0.5, 0.68, 0.84, 0.42,
  0.76, 0.95, 0.61, 0.48, 0.82, 0.7, 0.54, 0.78, 0.9, 0.46, 0.32,
];

export function VoiceWaveformPlayer({
  audioUrl,
  durationSec = 8,
  peaks,
}: VoiceWaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("normal");
  const [speed, setSpeed] = useState<1 | 1.5>(1);

  const resolvedUrl = voxaApi.resolveMediaUrl(audioUrl) || "";
  const barPeaks = peaks && peaks.length >= 12 ? peaks : DEFAULT_PEAKS;
  const totalSec = durationSec || 8;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      const dur =
        audio.duration && isFinite(audio.duration) ? audio.duration : totalSec;
      setCurrentTime(audio.currentTime);
      setProgress(Math.min(1, audio.currentTime / Math.max(1, dur)));
    };

    const onEnded = () => {
      setIsPlaying(false);
      setProgress(0);
      setCurrentTime(0);
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
    };
  }, [totalSec]);

  const applyPitchMode = (mode: VoiceMode, nextSpeed: 1 | 1.5 = speed) => {
    setVoiceMode(mode);
    const audio = audioRef.current as
      | (HTMLAudioElement & {
          preservesPitch?: boolean;
          mozPreservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
        })
      | null;
    if (!audio) return;

    const keepPitch = mode === "normal";
    audio.preservesPitch = keepPitch;
    audio.mozPreservesPitch = keepPitch;
    audio.webkitPreservesPitch = keepPitch;

    if (mode === "deep") {
      audio.playbackRate = 0.78;
    } else if (mode === "chipmunk") {
      audio.playbackRate = 1.32;
    } else {
      audio.playbackRate = nextSpeed;
    }
  };

  const toggleSpeed = () => {
    const next: 1 | 1.5 = speed === 1 ? 1.5 : 1;
    setSpeed(next);
    applyPitchMode("normal", next);
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    applyPitchMode(voiceMode);
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const cycleVoiceDisguise = () => {
    const next: VoiceMode =
      voiceMode === "normal"
        ? "deep"
        : voiceMode === "deep"
        ? "chipmunk"
        : "normal";
    applyPitchMode(next);
  };

  const formatTime = (sec: number) => {
    const s = Math.max(0, Math.round(sec));
    return `0:${s < 10 ? "0" : ""}${s}`;
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-orange-50/70 border border-orange-200/80 px-3.5 py-2.5">
      <audio ref={audioRef} src={resolvedUrl} preload="metadata" />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? "Pause voice note" : "Play voice note"}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FF5A36] text-white shadow-sm hover:bg-[#e94d2b] transition active:scale-95"
      >
        {isPlaying ? (
          <Pause className="h-4 w-4" />
        ) : (
          <Play className="h-4 w-4 ml-0.5 fill-current" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1 h-6">
          {barPeaks.slice(0, 28).map((peak, idx) => {
            const ratio = idx / Math.max(1, Math.min(28, barPeaks.length));
            const active = ratio <= progress && progress > 0;
            const heightPct = Math.max(22, Math.min(100, Math.round(peak * 100)));
            return (
              <div
                key={idx}
                className={`flex-1 rounded-full transition-all duration-150 ${
                  active ? "bg-[#FF5A36]" : "bg-orange-300/70"
                }`}
                style={{ height: `${heightPct}%` }}
              />
            );
          })}
        </div>
      </div>

      {/* Voice FX Switcher */}
      <button
        type="button"
        onClick={cycleVoiceDisguise}
        title="Switch Voice FX (Normal / Deep / High)"
        className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] shrink-0 transition"
      >
        <AudioLines className="h-3 w-3 text-[#FF5A36]" />
        <span>
          {voiceMode === "normal"
            ? "Normal"
            : voiceMode === "deep"
            ? "Deep FX"
            : "High FX"}
        </span>
      </button>

      <button
        type="button"
        onClick={toggleSpeed}
        title="Toggle playback speed"
        className="rounded-full border border-orange-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] shrink-0 transition"
      >
        {speed}×
      </button>

      <span className="text-xs font-mono font-bold text-[#FF5A36] shrink-0">
        {isPlaying ? formatTime(currentTime) : formatTime(totalSec)}
      </span>
    </div>
  );
}
