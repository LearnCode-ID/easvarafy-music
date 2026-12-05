"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, Upload } from "./icons";
/** Locally generated QR, no invitation token sent to a third-party image API. */
export function PartyQr({ url }: { url: string }) {
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    void import("qrcode")
      .then((q) =>
        q.toDataURL(url, {
          width: 720,
          margin: 4,
          errorCorrectionLevel: "M",
          color: { dark: "#080a0d", light: "#ffffff" },
        })
      )
      .then((src) => {
        if (live) setImage(src);
      })
      .catch(() => {
        if (live) setError("QR belum dapat dibuat. Gunakan tautan atau kode.");
      });
    return () => {
      live = false;
    };
  }, [url]);
  return image ? (
    // QR is an on-device data URI; optimization would require sending a capability.
    // eslint-disable-next-line @next/next/no-img-element
    <img className="party-qr" src={image} alt="QR undangan Dengar Bersama" />
  ) : (
    <p role="status">{error || "Menyiapkan QR…"}</p>
  );
}
/** Explicit camera gesture; media tracks are disposed on close, success and navigation. */
export function PartyScanner({
  onDetected,
}: {
  onDetected: (value: string) => boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const tick = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  const locked = useRef(false);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stop = () => {
    generation.current++;
    if (tick.current) clearTimeout(tick.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  };
  useEffect(() => {
    alive.current = true;
    const hide = () => {
      if (document.hidden) {
        stop();
        setActive(false);
        setBusy(false);
        locked.current = false;
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      alive.current = false;
      stop();
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  const accept = (text: string) => {
    if (onDetected(text)) {
      stop();
      setActive(false);
      setBusy(false);
      locked.current = false;
      return true;
    }
    setError("QR bukan undangan Dengar Bersama Easvarafy yang valid.");
    return false;
  };
  const start = async () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    const gen = ++generation.current;
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error(
          "Kamera tidak tersedia. Buka melalui HTTPS atau pindai gambar QR."
        );
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
        audio: false,
      });
      if (!alive.current || gen !== generation.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      setActive(true);
      const el = video.current!;
      el.srcObject = media;
      await el.play();
      const { default: decode } = await import("jsqr");
      if (gen !== generation.current) return;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Pembaca QR tidak tersedia.");
      const scan = () => {
        if (gen !== generation.current || !alive.current) return;
        if (el.readyState >= 2 && el.videoWidth) {
          const ratio = Math.min(1, 960 / el.videoWidth);
          canvas.width = Math.round(el.videoWidth * ratio);
          canvas.height = Math.round(el.videoHeight * ratio);
          ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const result = decode(frame.data, frame.width, frame.height, {
            inversionAttempts: "dontInvert",
          });
          if (result && accept(result.data)) return;
        }
        tick.current = setTimeout(scan, 300);
      };
      scan();
    } catch (e) {
      if (alive.current && gen === generation.current) {
        stop();
        locked.current = false;
        setBusy(false);
        setActive(false);
        setError(
          e instanceof Error && e.name === "NotAllowedError"
            ? "Izin kamera ditolak. Izinkan kamera di pengaturan browser atau pilih gambar QR."
            : e instanceof Error
            ? e.message
            : "Kamera belum dapat dibuka."
        );
      }
    } finally {
      if (alive.current && gen === generation.current) {
        locked.current = false;
        setBusy(false);
      }
    }
  };
  const file = async (image: File) => {
    stop();
    setActive(false);
    if (
      image.size > 10 * 1024 * 1024 ||
      !["image/png", "image/jpeg", "image/webp"].includes(image.type)
    ) {
      setError("Pilih JPG, PNG, atau WebP maksimal 10 MB.");
      return;
    }
    setBusy(true);
    setError("");
    const gen = ++generation.current;
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(image, { resizeWidth: 1400 });
      if (!alive.current || gen !== generation.current) return;
      if (bitmap.width * bitmap.height > 12000000)
        throw new Error(
          "Gambar terlalu tinggi. Potong bagian QR lalu coba lagi."
        );
      const c = document.createElement("canvas");
      c.width = bitmap.width;
      c.height = bitmap.height;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("Gambar tidak dapat dibaca.");
      ctx.drawImage(bitmap, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      const { default: decode } = await import("jsqr");
      if (!alive.current || gen !== generation.current) return;
      const result = decode(d.data, d.width, d.height);
      if (!result)
        throw new Error("QR tidak ditemukan. Pilih gambar lebih jelas.");
      accept(result.data);
    } catch (e) {
      if (alive.current && gen === generation.current)
        setError(e instanceof Error ? e.message : "Gambar gagal dipindai.");
    } finally {
      bitmap?.close();
      if (alive.current && gen === generation.current) setBusy(false);
    }
  };
  return (
    <div className="party-scanner">
      <video
        ref={video}
        muted
        playsInline
        className={active ? "" : "hidden"}
        aria-label="Kamera pemindai QR"
      />
      {active ? (
        <button
          className="party-secondary"
          onClick={() => {
            stop();
            locked.current = false;
            setBusy(false);
            setActive(false);
          }}
        >
          Hentikan kamera
        </button>
      ) : (
        <button
          className="party-secondary"
          disabled={busy}
          onClick={() => void start()}
        >
          <Camera size={20} /> {busy ? "Membuka…" : "Pindai dengan kamera"}
        </button>
      )}
      <label className="party-secondary">
        <Upload size={19} /> Pilih gambar QR
        <input
          className="sr-only"
          disabled={busy}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void file(f);
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <small>
        Pemindaian diproses di perangkat. Kamera tidak merekam audio dan gambar
        tidak diunggah.
      </small>
    </div>
  );
}
