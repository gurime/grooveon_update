"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent } from "react";
import Navbar from "../Components/Navbar";
import { getSupabaseBrowserClient, hasSupabaseConfig } from "../utils/supabase/client";
import { audioContentType, errorMessage, readAudioMetadata, type AudioMetadata } from "../utils/audio-metadata";

const BUCKET = "grooveon-music";
const COVER_BUCKET = "grooveon-covers";
const MAX_FILE_SIZE = 50 * 1024 * 1024;

type Access = "free" | "premium";
type Staged = AudioMetadata & {
key: string;
file: File;
coverPreview: string | null;
access: Access;
status: "ready" | "uploading" | "done" | "error";
error?: string;
};

const input = "h-9 w-full min-w-0 rounded border border-white/15 bg-[#191520] px-2 text-xs text-white outline-none focus:border-[#e85be8]";

export default function AdminUpload() {
const [gate, setGate] = useState<"checking" | "denied" | "ok">("checking");
const [items, setItems] = useState<Staged[]>([]);
const [defaultAccess, setDefaultAccess] = useState<Access>("free");
const [busy, setBusy] = useState(false);

useEffect(() => {
let active = true;

async function checkAdmin() {
if (!hasSupabaseConfig()) {
if (active) setGate("denied");
return;
}

try {
const { data, error } = await getSupabaseBrowserClient()
.from("accounts")
.select("is_admin")
.maybeSingle();

if (active) {
setGate(!error && data?.is_admin ? "ok" : "denied");
}
} catch {
if (active) setGate("denied");
}
}

void checkAdmin();

return () => {
active = false;
};
}, []);
function patch(key: string, changes: Partial<Staged>) {
setItems((current) => current.map((item) => (item.key === key ? { ...item, ...changes } : item)));
}

async function stageFiles(event: ChangeEvent<HTMLInputElement>) {
const files = Array.from(event.target.files ?? []);
event.target.value = "";
const staged: Staged[] = [];

for (const file of files) {
if (!audioContentType(file)) continue;
const meta = await readAudioMetadata(file);
let error: string | undefined;
if (file.size > MAX_FILE_SIZE) error = "File is over 50 MB.";
else if (!meta.playable) error = `${meta.codec} can't play in browsers. Convert to MP3 or AAC first.`;

staged.push({
...meta,
key: crypto.randomUUID(),
file,
coverPreview: meta.cover ? URL.createObjectURL(meta.cover.blob) : null,
access: defaultAccess,
status: error ? "error" : "ready",
error,
});
}
setItems((current) => [...current, ...staged]);
}

async function uploadAll() {
const supabase = getSupabaseBrowserClient();
setBusy(true);

for (const item of items.filter((entry) => entry.status === "ready")) {
patch(item.key, { status: "uploading" });
const id = crypto.randomUUID();
const safeName = item.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
const path = `catalog/${id}__${safeName}`;
let coverPath: string | null = null;

try {
const audio = await supabase.storage.from(BUCKET).upload(path, item.file, {
contentType: audioContentType(item.file),
upsert: false,
});
if (audio.error) throw audio.error;

if (item.cover) {
const coverFile = `${id}.${item.cover.ext}`;
const cover = await supabase.storage.from(COVER_BUCKET).upload(coverFile, item.cover.blob, {
contentType: item.cover.type,
upsert: false,
});
if (!cover.error) coverPath = coverFile; // artwork is optional
}

const row = await supabase.from("tracks").insert({
title: item.title,
artist: item.artist,
album: item.album,
duration_seconds: item.duration,
storage_path: path,
cover_path: coverPath,
access: item.access,
});
if (row.error) {
await supabase.storage.from(BUCKET).remove([path]);
if (coverPath) await supabase.storage.from(COVER_BUCKET).remove([coverPath]);
throw row.error;
}
patch(item.key, { status: "done" });
} catch (error) {
patch(item.key, { status: "error", error: errorMessage(error) });
}
}
setBusy(false);
}

const readyCount = items.filter((item) => item.status === "ready").length;

return (
<div className="flex min-h-screen flex-col bg-[#100d16] text-[#f7f3fa]">
<Navbar />
<main className="mx-auto w-full max-w-[1100px] flex-1 px-5 py-10">
<p className="mb-3 text-[10px] font-bold tracking-[.18em] text-[#ff91d9]">ADMIN</p>
<h1 className="mb-6 text-4xl font-semibold tracking-[-.05em]">Upload to the catalog</h1>

{gate === "checking" && <p className="text-xs text-[#a69dad]">Checking access…</p>}
{gate === "denied" && (
<p className="text-xs text-[#a69dad]">
This page is only for admins. <Link className="text-[#ff91d9]" href="/grooveon">Back to the player</Link>
</p>
)}

{gate === "ok" && (
<>
<div className="mb-6 flex flex-wrap items-center gap-3">
<label className="inline-flex min-h-10 cursor-pointer items-center rounded-full bg-[#e85be8] px-5 text-xs font-bold text-[#1b101d] hover:bg-[#f27bf0]">
Choose audio files
<input className="sr-only" type="file" multiple accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.opus" onChange={stageFiles} />
</label>
<label className="flex items-center gap-2 text-xs text-[#a69dad]">
New files are
<select className={`${input} w-28`} value={defaultAccess} onChange={(event) => setDefaultAccess(event.target.value as Access)}>
<option value="free">Free</option>
<option value="premium">Premium</option>
</select>
</label>
<button
className="ml-auto inline-flex min-h-10 items-center rounded-full border border-white/30 px-5 text-xs font-bold hover:bg-white/10 disabled:opacity-50"
type="button"
disabled={busy || readyCount === 0}
onClick={() => void uploadAll()}
>
{busy ? "Uploading…" : `Upload ${readyCount} ${readyCount === 1 ? "song" : "songs"}`}
</button>
</div>

<ul className="grid gap-3">
{items.map((item) => (
<li className="grid grid-cols-[56px_1fr_1fr_1fr_110px_90px] items-center gap-3 rounded-lg border border-white/10 bg-[#14111b] p-3 max-[900px]:grid-cols-2" key={item.key}>
<div
className="size-14 rounded bg-[#302333] bg-cover bg-center"
style={item.coverPreview ? { backgroundImage: `url(${item.coverPreview})` } : undefined}
/>
<input className={input} aria-label="Title" value={item.title} disabled={item.status !== "ready"} onChange={(e) => patch(item.key, { title: e.target.value })} />
<input className={input} aria-label="Artist" value={item.artist} disabled={item.status !== "ready"} onChange={(e) => patch(item.key, { artist: e.target.value })} />
<input className={input} aria-label="Album" placeholder="Album" value={item.album ?? ""} disabled={item.status !== "ready"} onChange={(e) => patch(item.key, { album: e.target.value || null })} />
<select className={input} aria-label="Access" value={item.access} disabled={item.status !== "ready"} onChange={(e) => patch(item.key, { access: e.target.value as Access })}>
<option value="free">Free</option>
<option value="premium">Premium</option>
</select>
<span className={`text-[11px] ${item.status === "error" ? "text-[#ffc2e7]" : "text-[#a69dad]"}`} title={item.error}>
{item.status === "error" ? item.error : item.status === "done" ? "✓ Added" : item.status === "uploading" ? "Uploading…" : `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, "0")}`}
</span>
</li>
))}
</ul>
</>
)}
</main>
</div>
);
}