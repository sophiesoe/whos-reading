"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

const AVATAR_BUCKET = "avatars";
const MAX_AVATAR_SIZE = 5 * 1024 * 1024;
const allowedAvatarTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export function AccountForm({ initialName, initialAvatarUrl }: { initialName: string; initialAvatarUrl: string | null }) {
  const [name, setName] = useState(initialName);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [cropUrl, setCropUrl] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffset, setCropOffset] = useState({ x: 0, y: 0 });
  const fileInput = useRef<HTMLInputElement>(null);
  const cropStage = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ pointerX: number; pointerY: number; offsetX: number; offsetY: number } | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!previewOpen && !cropUrl) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPreviewOpen(false);
        if (cropUrl) {
          URL.revokeObjectURL(cropUrl);
          setCropUrl(null);
          if (fileInput.current) fileInput.current.value = "";
        }
      }
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [previewOpen, cropUrl]);

  function getClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new Error("Supabase is not configured.");
    return createBrowserClient(url, key);
  }

  function ownedAvatarPath(url: string, userId: string) {
    try {
      const path = decodeURIComponent(new URL(url).pathname.split(`/object/public/${AVATAR_BUCKET}/`)[1] ?? "");
      return path.startsWith(`${userId}/`) ? path : null;
    } catch {
      return null;
    }
  }

  async function uploadAvatar(file: File) {
    setError("");
    setMessage("");
    const extension = allowedAvatarTypes.get(file.type);
    if (!extension) { setError("Choose a JPEG, PNG, or WebP image."); return; }
    if (file.size > MAX_AVATAR_SIZE) { setError("Your image must be 5 MB or smaller."); return; }

    setBusy(true);
    try {
      const supabase = getClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Please sign in again.");

      const path = `${user.id}/avatar-${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from(AVATAR_BUCKET).upload(path, file, {
        cacheControl: "3600",
        contentType: file.type,
        upsert: false,
      });
      if (uploadError) throw uploadError;

      const nextAvatarUrl = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
      const { data, error: updateError } = await supabase.from("profiles").update({ avatar_url: nextAvatarUrl }).eq("id", user.id).select("id").maybeSingle();
      if (updateError) {
        await supabase.storage.from(AVATAR_BUCKET).remove([path]);
        throw updateError;
      }
      if (!data) {
        await supabase.storage.from(AVATAR_BUCKET).remove([path]);
        throw new Error("Only your own profile picture can be changed.");
      }

      const previousPath = avatarUrl ? ownedAvatarPath(avatarUrl, user.id) : null;
      setAvatarUrl(nextAvatarUrl);
      setMessage("Your profile picture is updated.");
      if (previousPath) {
        const { error: removeError } = await supabase.storage.from(AVATAR_BUCKET).remove([previousPath]);
        if (removeError) setMessage("Your profile picture is updated. The previous image could not be removed.");
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your profile picture could not be uploaded.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function deleteAvatar() {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const supabase = getClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Please sign in again.");

      const { data, error: updateError } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", user.id).select("id").maybeSingle();
      if (updateError) throw updateError;
      if (!data) throw new Error("Only your own profile picture can be removed.");

      const oldPath = avatarUrl ? ownedAvatarPath(avatarUrl, user.id) : null;
      setAvatarUrl(null);
      setMessage("Your profile picture is removed.");
      if (oldPath) {
        const { error: removeError } = await supabase.storage.from(AVATAR_BUCKET).remove([oldPath]);
        if (removeError) setMessage("Your profile picture is removed. Its old image could not be deleted.");
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your profile picture could not be removed.");
    } finally {
      setBusy(false);
    }
  }

  function chooseAvatar(file: File) {
    setError("");
    setMessage("");
    if (!allowedAvatarTypes.has(file.type)) { setError("Choose a JPEG, PNG, or WebP image."); if (fileInput.current) fileInput.current.value = ""; return; }
    if (file.size > MAX_AVATAR_SIZE) { setError("Your image must be 5 MB or smaller."); if (fileInput.current) fileInput.current.value = ""; return; }
    if (cropUrl) URL.revokeObjectURL(cropUrl);
    setCropUrl(URL.createObjectURL(file));
    setCropZoom(1);
    setCropOffset({ x: 0, y: 0 });
  }

  function closeCrop() {
    if (cropUrl) URL.revokeObjectURL(cropUrl);
    setCropUrl(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function saveCrop() {
    if (!cropUrl) return;
    setError("");
    const image = new Image();
    image.src = cropUrl;
    try {
      await image.decode();
      const side = Math.min(image.naturalWidth, image.naturalHeight) / cropZoom;
      const displayScale = (cropStage.current?.clientWidth ?? 280) / side;
      const sourceCenterX = image.naturalWidth / 2 - cropOffset.x / displayScale;
      const sourceCenterY = image.naturalHeight / 2 - cropOffset.y / displayScale;
      const left = Math.max(0, Math.min(image.naturalWidth - side, sourceCenterX - side / 2));
      const top = Math.max(0, Math.min(image.naturalHeight - side, sourceCenterY - side / 2));
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not crop this picture.");
      context.drawImage(image, left, top, side, side, 0, 0, 512, 512);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
      if (!blob) throw new Error("Your browser could not prepare this picture.");
      closeCrop();
      await uploadAvatar(new File([blob], "profile-picture.webp", { type: "image/webp" }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your picture could not be cropped.");
    }
  }

  function moveCrop(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragStart.current) return;
    const maximumOffset = ((cropStage.current?.clientWidth ?? 280) * (cropZoom - 1)) / 2;
    setCropOffset({
      x: Math.max(-maximumOffset, Math.min(maximumOffset, dragStart.current.offsetX + event.clientX - dragStart.current.pointerX)),
      y: Math.max(-maximumOffset, Math.min(maximumOffset, dragStart.current.offsetY + event.clientY - dragStart.current.pointerY)),
    });
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 40) { setError("Your name needs to be between 2 and 40 characters."); return; }
    setBusy(true);
    try { const supabase = getClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error("Please sign in again."); const { error: updateError } = await supabase.from("profiles").update({ display_name: cleanName }).eq("id", user.id); if (updateError) throw updateError; setName(cleanName); setMessage("Your name is saved."); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Your name could not be saved."); }
    setBusy(false);
  }

  async function signOut() { setBusy(true); try { await getClient().auth.signOut(); router.replace("/"); router.refresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not sign out."); setBusy(false); } }

  return <div className="create-form account-card">
    <section className="avatar-editor" aria-labelledby="avatar-heading">
      {avatarUrl ? <button type="button" className="avatar-preview avatar-preview-button" onClick={() => setPreviewOpen(true)} aria-label="View your profile picture"><img src={avatarUrl} alt=""/></button> : <div className="avatar-preview" aria-hidden="true"><span>{name.trim().slice(0, 1).toUpperCase() || "R"}</span></div>}
      <div className="avatar-editor-copy"><h2 id="avatar-heading">Profile picture</h2><p>JPEG, PNG, or WebP. Up to 5 MB.</p><div className="avatar-actions"><button type="button" className="avatar-action" onClick={() => fileInput.current?.click()} disabled={busy}>{avatarUrl ? "Choose a new picture" : "Upload a picture"}</button>{avatarUrl && <button type="button" className="avatar-action avatar-remove" onClick={deleteAvatar} disabled={busy}>Remove</button>}</div></div>
      <input ref={fileInput} className="avatar-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) chooseAvatar(file); }} aria-label="Choose a profile picture"/>
    </section>
    <form onSubmit={save}><label>Display name<input value={name} minLength={2} maxLength={40} onChange={(event) => setName(event.target.value)} required/></label>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="form-success" role="status">{message}</p>}<button className="primary-cta create-submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}<span>→</span></button></form><div className="account-divider"/><button className="signout-button" onClick={signOut} disabled={busy}>Sign out <span>↗</span></button>
    {previewOpen && avatarUrl && <div className="avatar-modal-backdrop" role="presentation" onClick={() => setPreviewOpen(false)}><section className="avatar-modal avatar-full-modal" role="dialog" aria-modal="true" aria-label="Profile picture" onClick={(event) => event.stopPropagation()}><button type="button" className="avatar-modal-close" onClick={() => setPreviewOpen(false)} aria-label="Close picture preview">×</button><img className="avatar-full-image" src={avatarUrl} alt={`${name || "Your"} profile picture`}/></section></div>}
    {cropUrl && <div className="avatar-modal-backdrop" role="presentation" onClick={closeCrop}><section className="avatar-modal crop-modal" role="dialog" aria-modal="true" aria-labelledby="crop-heading" onClick={(event) => event.stopPropagation()}><button type="button" className="avatar-modal-close" onClick={closeCrop} aria-label="Cancel crop">×</button><div className="section-kicker">PROFILE PICTURE</div><h2 id="crop-heading">Adjust your crop</h2><p className="crop-hint">Drag the image to reposition it, then adjust the zoom.</p><div ref={cropStage} className="crop-stage" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); dragStart.current = { pointerX: event.clientX, pointerY: event.clientY, offsetX: cropOffset.x, offsetY: cropOffset.y }; }} onPointerMove={moveCrop} onPointerUp={() => { dragStart.current = null; }} onPointerCancel={() => { dragStart.current = null; }}><img src={cropUrl} alt="Crop preview" draggable={false} style={{ transform: `translate(${cropOffset.x}px, ${cropOffset.y}px) scale(${cropZoom})` }}/></div><label className="crop-zoom-label">Zoom<input type="range" min="1" max="3" step="0.01" value={cropZoom} onChange={(event) => { setCropZoom(Number(event.target.value)); setCropOffset({ x: 0, y: 0 }); }}/></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="crop-actions"><button type="button" className="avatar-action" onClick={closeCrop} disabled={busy}>Cancel</button><button type="button" className="primary-cta crop-save" onClick={() => void saveCrop()} disabled={busy}>{busy ? "Uploading…" : "Use this picture"}</button></div></section></div>}
  </div>;
}
