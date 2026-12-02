"use client";

import React, { useEffect, useRef, useState } from "react";
import { UserPublicProfile } from "@voxa/shared";
import { Camera, Image as ImageIcon, Loader2, Sparkles, X } from "lucide-react";
import { AUTH_USER_KEY, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";

interface ProfileMediaModalProps {
  isOpen: boolean;
  target: "avatar" | "cover";
  onClose: () => void;
  onUpdated: (user: UserPublicProfile) => void;
}

const COVER_PRESETS = [
  {
    label: "Midnight Neon",
    url: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1400&q=80",
  },
  {
    label: "Sunset Dusk",
    url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1400&q=80",
  },
  {
    label: "Indie Radio",
    url: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1400&q=80",
  },
  {
    label: "Starry Night",
    url: "https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1400&q=80",
  },
  {
    label: "City Lights",
    url: "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1400&q=80",
  },
  {
    label: "Minimal Studio",
    url: "https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=1400&q=80",
  },
];

const AVATAR_PRESETS = [
  "https://api.dicebear.com/9.x/glass/svg?seed=voxa_coral",
  "https://api.dicebear.com/9.x/glass/svg?seed=midnight_star",
  "https://api.dicebear.com/9.x/glass/svg?seed=neon_wave",
  "https://api.dicebear.com/9.x/adventurer/svg?seed=layla_fm",
  "https://api.dicebear.com/9.x/adventurer/svg?seed=zaid_dev",
  "https://api.dicebear.com/9.x/adventurer/svg?seed=noor_radio",
];

export function ProfileMediaModal({
  isOpen,
  target,
  onClose,
  onUpdated,
}: ProfileMediaModalProps) {
  const { lang } = useVoxaLang();
  const isAr = lang === "ar";
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [uploading, setUploading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopWebcam();
      setErrorMsg(null);
    }
    return () => stopWebcam();
  }, [isOpen]);

  if (!isOpen) return null;

  const saveMediaUrl = async (url: string) => {
    setUploading(true);
    setErrorMsg(null);
    try {
      const updated = await voxaApi.updateProfile(
        target === "avatar" ? { avatar_url: url } : { cover_url: url }
      );
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
        window.dispatchEvent(new Event("voxa-auth-change"));
      }
      playVoxaSfx("success");
      onUpdated(updated);
      stopWebcam();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update image.");
    } finally {
      setUploading(false);
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const base64 = String(reader.result || "");
        const ext = file.name.split(".").pop() || "png";
        const uploaded = await voxaApi.uploadImageBase64(base64, ext);
        await saveMediaUrl(uploaded.image_url);
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : "Could not upload photo."
        );
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleOpenCamera = async () => {
    setErrorMsg(null);
    // On mobile devices, native capture input opens the phone camera directly.
    const isMobileDevice =
      typeof navigator !== "undefined" &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (isMobileDevice || !navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }

    // On desktop/laptop browsers, open live webcam preview with Snap Photo button
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: target === "avatar" ? "user" : "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      // Fallback to file input with capture attribute if webcam permission denied
      cameraInputRef.current?.click();
    }
  };

  const handleCaptureSnapshot = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 720;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/png");
    stopWebcam();

    setUploading(true);
    try {
      const uploaded = await voxaApi.uploadImageBase64(dataUrl, "png");
      await saveMediaUrl(uploaded.image_url);
    } catch {
      setErrorMsg("Could not save camera snapshot.");
      setUploading(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div
        dir={isAr ? "rtl" : "ltr"}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop"
      >
        {/* Hidden Gallery & Camera File Inputs */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileSelected}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture={target === "avatar" ? "user" : "environment"}
          onChange={handleFileSelected}
          className="hidden"
        />

        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="text-base font-black text-slate-900">
            {target === "avatar"
              ? isAr
                ? "تحديث الصورة الشخصية"
                : "Update Profile Picture"
              : isAr
              ? "تحديث صورة الغلاف"
              : "Update Cover Banner"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600">
            {errorMsg}
          </div>
        )}

        {cameraActive ? (
          <div className="mt-4 space-y-3">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-64 w-full object-cover"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCaptureSnapshot}
                disabled={uploading}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#e94d2b]"
              >
                <Camera className="h-4 w-4" />
                <span>{isAr ? "التقط واحفظ الصورة" : "Snap & Save Photo"}</span>
              </button>
              <button
                type="button"
                onClick={stopWebcam}
                className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-600"
              >
                {isAr ? "إلغاء" : "Cancel"}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Primary 2 Device Options: Gallery & Open Camera */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={uploading}
                onClick={() => galleryInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-4 text-center hover:border-[#FF5A36] hover:bg-orange-50/40 transition"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#FF5A36] shadow-xs">
                  {uploading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <ImageIcon className="h-5 w-5" />
                  )}
                </div>
                <span className="text-xs font-extrabold text-slate-900">
                  {isAr ? "اختر من المعرض" : "Choose from Gallery"}
                </span>
                <span className="text-[10px] font-semibold text-slate-400">
                  {isAr ? "رفع من الصور أو الملفات" : "Upload from photos/files"}
                </span>
              </button>

              <button
                type="button"
                disabled={uploading}
                onClick={handleOpenCamera}
                className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-4 text-center hover:border-[#FF5A36] hover:bg-orange-50/40 transition"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FF5A36] text-white shadow-xs">
                  <Camera className="h-5 w-5" />
                </div>
                <span className="text-xs font-extrabold text-slate-900">
                  {isAr ? "افتح الكاميرا" : "Open Camera"}
                </span>
                <span className="text-[10px] font-semibold text-slate-400">
                  {isAr ? "التقط صورة مباشرة الآن" : "Take a live photo now"}
                </span>
              </button>
            </div>

            {/* Curated Aesthetic Presets */}
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                <Sparkles className="h-3.5 w-3.5 text-[#FF5A36]" />
                <span>
                  {target === "cover"
                    ? isAr
                      ? "أو اختر غلافاً جاهزاً"
                      : "Or Pick an Instant Cover Banner"
                    : isAr
                    ? "أو اختر صورة رمزية جاهزة"
                    : "Or Pick an Instant Avatar"}
                </span>
              </div>

              {target === "cover" ? (
                <div className="grid grid-cols-3 gap-2">
                  {COVER_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={uploading}
                      onClick={() => saveMediaUrl(preset.url)}
                      className="group relative h-16 overflow-hidden rounded-xl border border-slate-200 hover:border-[#FF5A36] transition"
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="h-full w-full object-cover group-hover:scale-105 transition"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-black/60 px-1 py-0.5 text-[9px] font-bold text-white truncate">
                        {preset.label}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-6 gap-2">
                  {AVATAR_PRESETS.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={uploading}
                      onClick={() => saveMediaUrl(url)}
                      className="overflow-hidden rounded-full border-2 border-slate-200 hover:border-[#FF5A36] transition p-0.5"
                    >
                      <img
                        src={url}
                        alt={`Preset ${idx + 1}`}
                        className="h-11 w-11 rounded-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
