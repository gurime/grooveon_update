"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
type ChangeEvent,
type KeyboardEvent,
useCallback,
useEffect,
useMemo,
useRef,
useState,
} from "react";
import type { User } from "@supabase/supabase-js";
import {
Disc3,
Heart,
Home,
ListMusic,
Lock,
LogOut,
Music2,
Pause,
Play,
Repeat,
Search,
Shuffle,
SkipBack,
SkipForward,
Trash2,
Upload,
Volume2,
} from "lucide-react";
import { getSupabaseBrowserClient, hasSupabaseConfig } from "../utils/supabase/client";
import { audioContentType, errorMessage, readAudioMetadata } from "../utils/audio-metadata";

const BUCKET = "grooveon-music";
const COVER_BUCKET = "grooveon-covers";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const SIGNED_URL_SECONDS = 60 * 60;
const SIGNED_URL_REFRESH_MS = 55 * 60 * 1000;
// Display only. The database enforces the real limits (see upload_limit() in the SQL).
const FREE_UPLOAD_LIMIT = 3;
const PREMIUM_UPLOAD_LIMIT = 500;

type Plan = "free" | "premium";
type View = "all" | "liked" | "mine";

type Track = {
id: string;
path: string;
fileName: string;
title: string;
artist: string;
album: string | null;
duration: number;
access: "free" | "premium";
ownerId: string | null; // null = catalog song
coverUrl: string | null;
signedUrl?: string;
signedUrlExpiresAt?: number;
};

const covers = [
"linear-gradient(145deg,#d86f97,#4e2e5e)",
"linear-gradient(145deg,#e1a75e,#793f53)",
"linear-gradient(145deg,#6c8f89,#243f4e)",
"linear-gradient(145deg,#9d72b8,#382849)",
"linear-gradient(145deg,#ce6977,#462c4b)",
];

function formatTime(seconds: number) {
if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
const minutes = Math.floor(seconds / 60);
return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function getSignedUrlExpiry() {
return Date.now() + SIGNED_URL_REFRESH_MS;
}

function isSignedUrlExpired(expiresAt: number | undefined) {
return (expiresAt ?? 0) <= Date.now();
}

function getRandomTrackIndex(trackCount: number, excludedIndex: number) {
if (trackCount < 2) return 0;
const choices = Array.from({ length: trackCount }, (_, index) => index)
.filter((index) => index !== excludedIndex);
return choices[Math.floor(Math.random() * choices.length)];
}

export default function Player() {
const router = useRouter();
const audioRef = useRef<HTMLAudioElement>(null);
const fileInputRef = useRef<HTMLInputElement>(null);
const userIdRef = useRef<string | null>(null);
const [user, setUser] = useState<User | null>(null);
const [authReady, setAuthReady] = useState(() => !hasSupabaseConfig());
const [plan, setPlan] = useState<Plan>("free");
const [isAdmin, setIsAdmin] = useState(false);
const [tracks, setTracks] = useState<Track[]>([]);
const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
const [view, setView] = useState<View>("all");
const [currentPath, setCurrentPath] = useState<string | null>(null);
const [searchQuery, setSearchQuery] = useState("");
const [currentTime, setCurrentTime] = useState(0);
const [duration, setDuration] = useState(0);
const [volume, setVolume] = useState(0.8);
const [isPlaying, setIsPlaying] = useState(false);
const [shuffle, setShuffle] = useState(false);
const [repeat, setRepeat] = useState(false);
const [uploading, setUploading] = useState(false);
const [loadingTracks, setLoadingTracks] = useState(false);
const [message, setMessage] = useState("");

const isPremium = plan === "premium";
const uploadLimit = isPremium ? PREMIUM_UPLOAD_LIMIT : FREE_UPLOAD_LIMIT;
const isLocked = (track: Track) => track.ownerId === null && track.access === "premium" && !isPremium;
const playable = tracks.filter((track) => !isLocked(track));
const myUploads = user ? tracks.filter((track) => track.ownerId === user.id).length : 0;
const currentTrack = tracks.find((track) => track.path === currentPath) ?? null;
const currentLiked = currentTrack ? likedIds.has(currentTrack.id) : false;

const visibleTracks = useMemo(() => {
const query = searchQuery.trim().toLowerCase();
return tracks
.map((track, index) => ({ track, index }))
.filter(({ track }) => {
if (view === "liked" && !likedIds.has(track.id)) return false;
if (view === "mine" && track.ownerId !== user?.id) return false;
return !query || `${track.title} ${track.artist} ${track.album ?? ""}`.toLowerCase().includes(query);
});
}, [searchQuery, tracks, view, likedIds, user]);

const loadLibrary = useCallback(async () => {
setLoadingTracks(true);
const supabase = getSupabaseBrowserClient();
const [trackRes, likeRes, accountRes] = await Promise.all([
supabase
.from("tracks")
.select("id, title, artist, album, duration_seconds, storage_path, cover_path, access, owner_id")
.order("created_at", { ascending: false }),
supabase.from("liked_tracks").select("track_id"),
supabase.from("accounts").select("plan, is_admin").maybeSingle(),
]);
setLoadingTracks(false);

if (trackRes.error) {
setMessage(`Couldn't load songs: ${trackRes.error.message}`);
return;
}

const library: Track[] = (trackRes.data ?? []).map((row) => ({
id: row.id,
path: row.storage_path,
fileName: row.storage_path.split("/").pop() ?? row.storage_path,
title: row.title,
artist: row.artist,
album: row.album,
duration: row.duration_seconds ?? 0,
access: row.access,
ownerId: row.owner_id,
coverUrl: row.cover_path
? supabase.storage.from(COVER_BUCKET).getPublicUrl(row.cover_path).data.publicUrl
: null,
}));
setTracks(library);
setLikedIds(new Set((likeRes.data ?? []).map((row) => row.track_id as string)));
if (accountRes.data) {
setIsAdmin(Boolean(accountRes.data.is_admin));
setPlan(accountRes.data.plan === "premium" || accountRes.data.is_admin ? "premium" : "free");
}
setCurrentPath((current) => (library.some((track) => track.path === current) ? current : null));
setMessage("");
}, []);

useEffect(() => {
if (!hasSupabaseConfig()) return;

const supabase = getSupabaseBrowserClient();
let active = true;
function applySession(nextUser: User | null) {
if (!active) return;
const nextUserId = nextUser?.id ?? null;
setUser(nextUser);
setAuthReady(true);

if (userIdRef.current === nextUserId) return;
userIdRef.current = nextUserId;
if (nextUser) {
void loadLibrary();
} else {
setTracks([]);
setLikedIds(new Set());
setPlan("free");
setIsAdmin(false);
setCurrentPath(null);
setLoadingTracks(false);
}
}

const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
applySession(session?.user ?? null);
});

supabase.auth.getSession().then(({ data, error }) => {
if (!active) return;
if (error) setMessage(`Couldn't check your sign-in: ${error.message}`);
applySession(data.session?.user ?? null);
}).catch((error: unknown) => {
if (!active) return;
setMessage(`Couldn't check your sign-in: ${errorMessage(error)}`);
setAuthReady(true);
});

return () => {
active = false;
authListener.subscription.unsubscribe();
};
}, [loadLibrary]);

useEffect(() => {
if (audioRef.current) audioRef.current.volume = volume;
}, [volume]);

useEffect(() => {
if (audioRef.current) audioRef.current.loop = repeat;
}, [repeat]);

useEffect(() => {
function handleShortcut(event: globalThis.KeyboardEvent) {
if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
event.preventDefault();
document.querySelector<HTMLInputElement>("#track-search")?.focus();
}
}
document.addEventListener("keydown", handleShortcut);
return () => document.removeEventListener("keydown", handleShortcut);
}, []);

async function selectTrack(track: Track, autoplay: boolean) {
if (isLocked(track)) {
setMessage(`"${track.title}" is a premium track. Upgrade to listen.`);
return;
}
try {
const supabase = getSupabaseBrowserClient();
const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(track.path, SIGNED_URL_SECONDS);
if (error) throw error;

const selectedTrack: Track = {
...track,
signedUrl: data.signedUrl,
signedUrlExpiresAt: getSignedUrlExpiry(),
};
setTracks((current) => current.map((item) => item.path === track.path ? selectedTrack : item));
setCurrentPath(track.path);
setCurrentTime(0);
setDuration(track.duration);
setMessage(`Selected ${track.title}`);

const audio = audioRef.current;
if (!audio) return;
audio.src = data.signedUrl;
audio.load();
if (autoplay) {
try {
await audio.play();
} catch {
setMessage(`Couldn't play ${track.title}. Check the file format and try again.`);
}
}
} catch (error) {
setMessage(`Couldn't open ${track.title}: ${errorMessage(error)}`);
}
}

async function playCurrent() {
const audio = audioRef.current;
if (!currentTrack) {
if (playable[0]) {
await selectTrack(playable[0], true);
} else {
fileInputRef.current?.click();
}
return;
}

if (!audio) return;
if (!currentTrack.signedUrl || isSignedUrlExpired(currentTrack.signedUrlExpiresAt)) {
await selectTrack(currentTrack, true);
return;
}
try {
await audio.play();
} catch {
setMessage(`Couldn't play ${currentTrack.title}. Check the file format and try again.`);
}
}

async function playNext() {
if (!playable.length) return;
const currentIndex = playable.findIndex((track) => track.path === currentPath);
let nextIndex = currentIndex + 1;
if (shuffle && playable.length > 1) {
nextIndex = getRandomTrackIndex(playable.length, currentIndex);
} else if (nextIndex >= playable.length) {
nextIndex = 0;
}
await selectTrack(playable[nextIndex], true);
}

async function playPrevious() {
const audio = audioRef.current;
if (!playable.length || !audio) return;
if (audio.currentTime > 3) {
audio.currentTime = 0;
setCurrentTime(0);
return;
}
const currentIndex = playable.findIndex((track) => track.path === currentPath);
const previousIndex = currentIndex <= 0 ? playable.length - 1 : currentIndex - 1;
await selectTrack(playable[previousIndex], true);
}

async function toggleLike(track: Track) {
if (!user) return;
const supabase = getSupabaseBrowserClient();
const wasLiked = likedIds.has(track.id);
const flip = () =>
setLikedIds((current) => {
const next = new Set(current);
if (next.has(track.id)) next.delete(track.id);
else next.add(track.id);
return next;
});

flip(); // optimistic
const { error } = wasLiked
? await supabase.from("liked_tracks").delete().eq("track_id", track.id).eq("user_id", user.id)
: await supabase.from("liked_tracks").insert({ track_id: track.id });
if (error) {
flip(); // revert
setMessage(`Couldn't update your likes: ${error.message}`);
}
}

async function addFiles(event: ChangeEvent<HTMLInputElement>) {
const files = Array.from(event.target.files ?? []);
event.target.value = "";
if (!files.length || !user) return;

const validFiles = files.filter((file) => Boolean(audioContentType(file)));
if (!validFiles.length) {
setMessage("Choose supported audio files such as MP3, M4A, WAV, OGG, or FLAC.");
return;
}

const room = uploadLimit - myUploads;
if (room <= 0) {
setMessage(`You've used all ${uploadLimit} uploads on your ${plan} plan. Delete one of your tracks to add another.`);
return;
}
const batch = validFiles.slice(0, room);
const skipped = validFiles.length - batch.length;

setUploading(true);
let uploaded = 0;
const errors: string[] = [];
const supabase = getSupabaseBrowserClient();

for (const file of batch) {
const contentType = audioContentType(file);
if (!contentType) continue;
if (file.size > MAX_FILE_SIZE) {
errors.push(`${file.name}: file exceeds the 50 MB limit.`);
continue;
}

const meta = await readAudioMetadata(file);
if (!meta.playable) {
errors.push(`${file.name}: ${meta.codec} can't play in browsers. Convert it to MP3 or AAC first.`);
continue;
}

const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
const path = `${user.id}/${crypto.randomUUID()}__${safeName}`;
try {
const upload = await supabase.storage.from(BUCKET).upload(path, file, { contentType, upsert: false });
if (upload.error) {
errors.push(`${file.name}: ${upload.error.message}`);
continue;
}
const row = await supabase.from("tracks").insert({
owner_id: user.id,
title: meta.title,
artist: meta.artist,
album: meta.album,
duration_seconds: meta.duration,
storage_path: path,
});
if (row.error) {
await supabase.storage.from(BUCKET).remove([path]);
errors.push(`${file.name}: ${row.error.message}`);
continue;
}
uploaded += 1;
} catch (error) {
errors.push(`${file.name}: ${errorMessage(error)}`);
}
}

setUploading(false);
if (uploaded > 0) await loadLibrary();
const notes = [
`Added ${uploaded} ${uploaded === 1 ? "track" : "tracks"}.`,
skipped > 0 ? `${skipped} skipped: your ${plan} plan allows ${uploadLimit} uploads.` : "",
...errors,
];
setMessage(notes.filter(Boolean).join(" "));
}

async function deleteTrack(track: Track) {
if (!user || track.ownerId !== user.id) return;
if (!window.confirm(`Delete "${track.title}"?`)) return;

const supabase = getSupabaseBrowserClient();
if (currentPath === track.path) {
audioRef.current?.pause();
setCurrentPath(null);
}
const { error } = await supabase.from("tracks").delete().eq("id", track.id);
if (error) {
setMessage(`Couldn't delete ${track.title}: ${error.message}`);
return;
}
await supabase.storage.from(BUCKET).remove([track.path]);
await loadLibrary();
setMessage(`Deleted ${track.title}.`);
}

async function signOut() {
const { error } = await getSupabaseBrowserClient().auth.signOut();
if (error) {
setMessage(`Couldn't log out: ${error.message}`);
return;
}
router.push("/login");
}

function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
if (event.key === "Escape") setSearchQuery("");
}

const playerError = !hasSupabaseConfig();
const showEmpty = !loadingTracks && tracks.length === 0;

return (
<div className="min-h-screen bg-[#100d16] text-[#f7f3fa]">
<div className="grid min-h-[calc(100vh-86px)] grid-cols-[228px_minmax(0,1fr)] max-[900px]:grid-cols-[190px_minmax(0,1fr)] max-[650px]:block max-[650px]:min-h-[calc(100vh-132px)]">
<aside className="flex min-h-full flex-col border-r border-white/10 bg-[#14111b] px-5 py-[31px] pb-6 max-[900px]:px-[14px] max-[650px]:h-[69px] max-[650px]:min-h-0 max-[650px]:flex-row max-[650px]:items-center max-[650px]:justify-between max-[650px]:border-r-0 max-[650px]:border-b max-[650px]:px-[17px] max-[650px]:py-0">
<Link className="mb-[43px] ml-2 inline-flex items-center max-[650px]:m-0" href="/" aria-label="GrooveOn home">
<Image className="h-auto w-[140px] max-[650px]:w-[118px]" src="/images/grooveon_logo.png" alt="GrooveOn" width={310} height={80} />
</Link>
<nav className="grid gap-[7px] max-[650px]:flex max-[650px]:gap-[3px]" aria-label="Player navigation">
<Link className="flex min-h-[42px] w-full items-center gap-3 rounded-md bg-[#24202b] px-3 text-[13px] text-white transition-colors max-[650px]:min-h-9 max-[650px]:w-auto max-[650px]:gap-[5px] max-[650px]:px-[9px] max-[650px]:text-[10px]" href="/">
<span className="grid w-5 place-items-center text-[#ff91d9] max-[650px]:w-auto"><Home size={17} /></span>Home
</Link>
<a className="flex min-h-[42px] w-full items-center gap-3 rounded-md px-3 text-[13px] text-[#a69dad] transition-colors hover:bg-[#24202b] hover:text-white max-[650px]:min-h-9 max-[650px]:w-auto max-[650px]:gap-[5px] max-[650px]:px-[9px] max-[650px]:text-[10px]" href="#library">
<span className="grid w-5 place-items-center text-[#c4b8cd] max-[650px]:w-auto"><ListMusic size={17} /></span>Your library
</a>
<button
className="flex min-h-[42px] w-full items-center gap-3 rounded-md border-0 bg-transparent px-3 text-left text-[13px] text-[#a69dad] transition-colors hover:bg-[#24202b] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 max-[650px]:min-h-9 max-[650px]:w-auto max-[650px]:gap-[5px] max-[650px]:px-[9px] max-[650px]:text-[10px]"
type="button"
onClick={() => fileInputRef.current?.click()}
disabled={!user || uploading}
>
<span className="grid w-5 place-items-center text-[#c4b8cd] max-[650px]:w-auto"><Upload size={17} /></span>Add music
</button>
{isAdmin && (
<Link className="flex min-h-[42px] w-full items-center gap-3 rounded-md px-3 text-[13px] text-[#a69dad] transition-colors hover:bg-[#24202b] hover:text-white max-[650px]:min-h-9 max-[650px]:w-auto max-[650px]:gap-[5px] max-[650px]:px-[9px] max-[650px]:text-[10px]" href="/admin">
<span className="grid w-5 place-items-center text-[#c4b8cd] max-[650px]:w-auto"><Disc3 size={17} /></span>Catalog admin
</Link>
)}
</nav>
<div className="mt-auto rounded-lg border border-[#e85be829] bg-gradient-to-br from-[#84358422] to-[#1f182f33] px-[14px] py-[17px] max-[650px]:hidden">
<span className="text-[#ff91d9]" aria-hidden="true"><Music2 size={19} /></span>
<p className="mb-0 mt-2 text-[11px] leading-[1.65] text-[#a69dad]">
{isPremium
? "Premium: the whole catalog plus your own uploads."
: `Free plan: the free catalog plus up to ${FREE_UPLOAD_LIMIT} uploads of your own.`}
</p>
</div>
<Link className="ml-2 mt-6 text-[11px] text-[#8d8494] transition-colors hover:text-white max-[650px]:hidden" href="/">
<span className="mr-[7px]" aria-hidden="true">←</span>Back to GrooveOn
</Link>
</aside>

<main className="min-w-0 px-[5.2%] pb-28 max-[900px]:px-[4%] max-[650px]:px-[18px] max-[650px]:pb-40" id="home">
<header className="flex h-[77px] items-center gap-[18px] max-[650px]:h-16 max-[650px]:gap-[10px]">
<div className="flex gap-2 max-[650px]:hidden" aria-label="Page history">
<button className="grid size-[30px] place-items-center rounded-full border-0 bg-[#211c28] text-2xl leading-none text-[#e7e1eb] hover:bg-[#302938]" type="button" aria-label="Go back" onClick={() => router.back()}>‹</button>
<button className="grid size-[30px] place-items-center rounded-full border-0 bg-[#211c28] text-2xl leading-none text-[#e7e1eb] hover:bg-[#302938]" type="button" aria-label="Go forward" onClick={() => router.forward()}>›</button>
</div>
<label className="flex h-[39px] w-[min(390px,52vw)] items-center gap-[9px] rounded-full border border-transparent bg-[#211c28] px-3 text-[#a99faf] focus-within:border-[#e85be899] max-[650px]:w-full">
<span aria-hidden="true"><Search size={17} /></span>
<span className="sr-only">Search your tracks</span>
<input
id="track-search"
type="search"
placeholder="Search songs, artists, albums"
autoComplete="off"
className="w-full min-w-0 border-0 bg-transparent text-xs text-white outline-none placeholder:text-[#a99faf]"
value={searchQuery}
onChange={(event) => setSearchQuery(event.target.value)}
onKeyDown={handleSearchKeyDown}
/>
<kbd className="whitespace-nowrap text-[10px] text-[#736a79] max-[650px]:hidden">Ctrl K</kbd>
</label>
{user ? (
<button className="ml-auto grid size-8 place-items-center rounded-full border-2 border-[#342a3c] bg-[#623e6b] text-white" type="button" aria-label="Log out" title={user.email ?? "Log out"} onClick={signOut}>
<LogOut size={15} />
</button>
) : (
<Link className="ml-auto grid size-8 place-items-center rounded-full border-2 border-[#342a3c] bg-[#623e6b] text-xs font-bold text-white" href="/login" aria-label="Sign in">G</Link>
)}
</header>

<section className="relative flex min-h-[284px] items-center justify-between overflow-hidden rounded-[9px] border border-white/10 bg-[linear-gradient(105deg,#30223b_0%,#31213c_46%,#261b30_100%)] px-10 py-[35px] after:absolute after:right-0 after:top-[-25%] after:h-[150%] after:w-[55%] after:skew-x-[-20deg] after:bg-[linear-gradient(90deg,transparent,rgba(232,91,232,.08))] after:content-[''] max-[900px]:px-[25px] max-[650px]:min-h-[230px] max-[650px]:px-[22px] max-[650px]:py-[27px]">
<div className="relative z-[1]">
<p className="mb-[13px] text-[9px] tracking-[.18em] text-[#ff91d9]">YOUR SPACE, YOUR SOUND</p>
<h1 className="text-[clamp(32px,4vw,48px)] font-semibold leading-[1.02] tracking-[-.06em] max-[650px]:text-4xl">
Good music.<br /><span className="text-[#ff91d9]">Good mood.</span>
</h1>
<p className="mb-[19px] mt-3 text-xs text-[#c1b6c8] max-[650px]:max-w-[230px] max-[650px]:leading-snug">
{user ? "Explore the catalog or add your own audio files to build your personal soundtrack." : "Sign in to listen to your music from any device."}
</p>
<button
className="inline-flex min-h-[39px] items-center justify-center gap-[10px] rounded-full bg-[#e85be8] px-4 text-[11px] font-bold text-[#1b101d] hover:bg-[#f27bf0] disabled:opacity-60"
type="button"
onClick={() => user ? fileInputRef.current?.click() : router.push("/login")}
disabled={uploading}
>
{user ? uploading ? "Uploading…" : "Add your music" : "Sign in to listen"}
<span aria-hidden="true">{user ? "↑" : "→"}</span>
</button>
</div>
<div className="relative mr-[2%] h-[210px] w-[270px] shrink-0 max-[900px]:-mr-[6%] max-[900px]:scale-[.82] max-[650px]:-mr-[52px] max-[650px]:h-[170px] max-[650px]:w-[145px] max-[650px]:scale-[.7]" aria-hidden="true">
<div className="absolute right-[19px] top-[-8px] size-[220px] rounded-full border border-white/15 max-[650px]:right-[4px]" />
<div className="absolute right-1 top-[-23px] size-[250px] rounded-full border border-white/10 max-[650px]:right-[4px]" />
<div className="absolute right-[35px] top-2 grid size-[188px] animate-spin place-items-center rounded-full bg-[repeating-radial-gradient(circle_at_center,#1a1420_0_4px,#322337_5px_7px,#15121a_8px_10px)] shadow-[0_17px_43px_rgba(0,0,0,.4)] [animation-duration:24s] max-[650px]:right-[35px]">
<div className="grid size-[57px] place-items-center rounded-full bg-gradient-to-br from-[#f383d5] to-[#c840ce] text-base font-bold text-[#251127]">GO</div>
</div>
<div className="absolute right-3 top-[82px] h-[42px] w-[235px] opacity-40 [clip-path:polygon(0_46%,3%_42%,5%_53%,8%_30%,11%_70%,13%_48%,16%_18%,19%_83%,22%_42%,25%_52%,28%_7%,31%_94%,34%_45%,37%_56%,40%_24%,43%_76%,46%_41%,49%_53%,52%_12%,55%_88%,58%_47%,61%_57%,64%_30%,67%_71%,70%_41%,73%_52%,76%_18%,79%_83%,82%_45%,85%_55%,88%_27%,91%_73%,94%_43%,97%_54%,100%_46%)] [background:repeating-linear-gradient(90deg,transparent_0_7px,#ff9add_7px_9px,transparent_9px_14px)]">
<div className="h-full w-full scale-y-[.65] opacity-60" />
</div>
<span className="absolute right-[33px] top-[10px] text-[17px] text-[#ffaddf]">✦</span>
</div>
</section>

{!authReady && <p className="my-[15px] text-[11px] leading-[1.65] text-[#c9b8ce]" role="status">Checking your sign-in…</p>}
{playerError && (
<p className="my-[15px] text-[11px] leading-[1.65] text-[#c9b8ce]" role="alert">
Add your Supabase project URL and publishable key to <code className="text-[#f0c4ef]">.env.local</code>, then restart the app. See the README for storage setup.
</p>
)}
{authReady && !playerError && !user && (
<p className="my-[15px] text-[11px] leading-[1.65] text-[#c9b8ce]" role="status">
<Link className="text-[#ff91d9]" href="/login">Log in or create an account</Link> to open your music library.
</p>
)}

<section className="pt-[37px]" id="library">
<div className="flex items-end justify-between">
<div>
<p className="mb-[7px] text-[9px] tracking-[.18em] text-[#ff91d9]">YOUR COLLECTION</p>
<h2 className="text-[25px] font-semibold tracking-[-.04em]">Your library</h2>
</div>
<button
className="inline-flex min-h-[35px] items-center gap-[7px] rounded-full border border-white/15 bg-transparent px-[13px] text-[11px] text-[#e9e2ed] hover:bg-white/10 disabled:opacity-50"
type="button"
onClick={() => fileInputRef.current?.click()}
disabled={!user || uploading}
>
<span aria-hidden="true"><Upload size={14} /></span> {uploading ? "Uploading…" : "Add tracks"}
</button>
</div>

<div className="flex min-h-[57px] items-center justify-between">
<div className="flex gap-2">
{(["all", "liked", "mine"] as const).map((tab) => (
<button
key={tab}
type="button"
onClick={() => setView(tab)}
className={`rounded-full px-[13px] py-[7px] text-[10px] ${view === tab ? "bg-[#302333] text-[#f2c0e8]" : "text-[#817887] hover:text-white"}`}
>
{tab === "all" ? "All tracks" : tab === "liked" ? "Liked" : `My uploads (${myUploads}/${uploadLimit})`}
</button>
))}
</div>
<span className="text-[10px] text-[#817887]">{tracks.length} {tracks.length === 1 ? "track" : "tracks"}</span>
</div>

<div className="grid min-h-[35px] grid-cols-[38px_minmax(160px,1.4fr)_minmax(100px,1fr)_70px_28px] items-center gap-3 border-b border-white/10 text-[10px] text-[#827a89] max-[900px]:grid-cols-[32px_minmax(150px,1.5fr)_minmax(70px,.8fr)_55px_20px] max-[900px]:gap-[7px] max-[650px]:grid-cols-[25px_minmax(0,1fr)_50px_18px] max-[650px]:gap-[5px] max-[650px]:text-[9px]" aria-hidden="true">
<span>#</span>
<span>Title</span>
<span className="max-[650px]:hidden">Access</span>
<span>Duration</span>
<span />
</div>

{loadingTracks && <p className="py-[38px] text-center text-xs text-[#a69dad]">Loading your library…</p>}

<ol className="m-0 list-none p-0" aria-label="Your music tracks">
{visibleTracks.map(({ track, index }) => (
<li
className="grid min-h-[58px] grid-cols-[38px_minmax(160px,1.4fr)_minmax(100px,1fr)_70px_28px] items-center gap-3 border-b border-white/[.055] text-[11px] text-[#8f8796] hover:bg-white/[.035] max-[900px]:grid-cols-[32px_minmax(150px,1.5fr)_minmax(70px,.8fr)_55px_20px] max-[900px]:gap-[7px] max-[650px]:grid-cols-[25px_minmax(0,1fr)_50px_18px] max-[650px]:gap-[5px]"
key={track.path}
>
<span className="pl-3 max-[650px]:pl-[3px]">{track.path === currentPath && isPlaying ? "♫" : index + 1}</span>

<div className="flex min-w-0 items-center gap-[11px] max-[650px]:gap-2">
<span
  className="grid size-[37px] shrink-0 place-items-center rounded text-base text-white/90 max-[650px]:size-[33px]"
  style={track.coverUrl
    ? { backgroundImage: `url(${track.coverUrl})`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: covers[index % covers.length] }}
  aria-hidden="true"
>
  {track.coverUrl ? "" : "♫"}
</span>
<span className="grid min-w-0 gap-1">
  <span className={`overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-semibold ${track.path === currentPath ? "text-[#ff91d9]" : "text-[#e7e1eb]"}`}>{track.title}</span>
  <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] text-[#817987]">
    {track.artist}{track.album ? ` · ${track.album}` : ""}
  </span>
</span>
</div>

<span className="flex items-center gap-2 text-[10px] text-[#817987] max-[650px]:hidden">
{track.ownerId === null ? (
  <span className={track.access === "premium" ? "text-[#ff91d9]" : ""}>
    {track.access === "premium" ? "Premium" : "Free"}
  </span>
) : (
  <>
    <span>Yours</span>
    <button type="button" className="hover:text-white" aria-label={`Delete ${track.title}`} onClick={() => void deleteTrack(track)}>
      <Trash2 size={13} />
    </button>
  </>
)}
</span>

<span className="tabular-nums text-[#918896]">{formatTime(track.duration)}</span>

<button
className="grid size-[25px] place-items-center rounded-full border-0 bg-transparent text-[#c8bfce] hover:bg-[#382a3c] hover:text-white"
type="button"
aria-label={`${track.path === currentPath && isPlaying ? "Pause" : "Play"} ${track.title}`}
onClick={() => track.path === currentPath && isPlaying ? audioRef.current?.pause() : void selectTrack(track, true)}
>
{isLocked(track) ? <Lock size={14} /> : track.path === currentPath && isPlaying ? <Pause size={14} /> : <Play size={14} />}
</button>
</li>
))}
</ol>

{showEmpty && (
<div className="flex min-h-[240px] flex-col items-center justify-center px-[15px] py-[35px] text-center">
<div className="grid size-[47px] place-items-center rounded-full border border-[#e85be84d] text-[#ff91d9]" aria-hidden="true"><Disc3 size={22} /></div>
<h3 className="mb-[5px] mt-[13px] text-base font-semibold">{user ? "Nothing here yet" : "Your music, all in one place"}</h3>
<p className="mb-4 text-[11px] text-[#9990a0]">{user ? "Upload audio files from your device to play them in GrooveOn." : "Sign in to listen and to upload your own music."}</p>
{user ? (
<button className="inline-flex min-h-9 items-center justify-center gap-[17px] rounded-full border border-white/30 bg-transparent px-[15px] text-[10px] font-bold text-white hover:bg-white/10 disabled:opacity-50" type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
Choose audio files
</button>
) : (
<Link className="inline-flex min-h-9 items-center justify-center rounded-full border border-white/30 bg-transparent px-[15px] text-[10px] font-bold text-white hover:bg-white/10" href="/login">Log in or sign up</Link>
)}
</div>
)}
{!loadingTracks && tracks.length > 0 && visibleTracks.length === 0 && (
<p className="py-[38px] text-center text-xs text-[#a69dad]">
{view === "liked" ? "You haven't liked any songs yet." : view === "mine" ? "You haven't uploaded anything yet." : "No tracks match your search."}
</p>
)}
{message && <p className="my-[15px] text-[11px] leading-[1.65] text-[#c9b8ce]" role="status">{message}</p>}
</section>
</main>
</div>

<input
ref={fileInputRef}
className="sr-only"
type="file"
accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.webm"
multiple
onChange={addFiles}
disabled={!user || uploading}
/>
<audio
ref={audioRef}
preload="metadata"
onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
onLoadedMetadata={(event) => {
const audioDuration = event.currentTarget.duration;
setDuration(audioDuration);
if (currentPath) {
setTracks((current) => current.map((track) => track.path === currentPath ? { ...track, duration: audioDuration } : track));
}
}}
onPlay={() => setIsPlaying(true)}
onPause={() => setIsPlaying(false)}
onEnded={() => {
if (!repeat && playable.length > 1) void playNext();
}}
onError={() => {
if (currentTrack) setMessage("This audio file couldn't be played. Try MP3, M4A, WAV, OGG, or FLAC.");
}}
/>

<footer className="fixed inset-x-0 bottom-0 z-10 grid min-h-[86px] grid-cols-[minmax(180px,1fr)_minmax(280px,1.2fr)_minmax(120px,1fr)] items-center gap-5 border-t border-white/10 bg-[#16121cf7] px-6 py-[10px] shadow-[0_-12px_36px_rgba(0,0,0,.15)] max-[900px]:grid-cols-[minmax(155px,1fr)_minmax(250px,1.3fr)_minmax(70px,.5fr)] max-[900px]:gap-3 max-[900px]:px-4 max-[650px]:min-h-[132px] max-[650px]:grid-cols-[minmax(0,1fr)_58px] max-[650px]:grid-rows-[47px_52px] max-[650px]:gap-x-2 max-[650px]:px-[14px] max-[650px]:pb-3">
<div className="col-start-1 row-start-1 flex min-w-0 items-center gap-[11px]">
<div
className="grid size-[45px] shrink-0 place-items-center rounded bg-gradient-to-br from-[#583754] to-[#d552bb] bg-cover bg-center text-white max-[650px]:size-[37px]"
style={currentTrack?.coverUrl ? { backgroundImage: `url(${currentTrack.coverUrl})` } : undefined}
>
{!currentTrack?.coverUrl && <Music2 size={19} />}
</div>
<div className="grid min-w-0 gap-[5px]">
<strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-semibold text-[#f2edf4]">{currentTrack?.title ?? "Nothing playing"}</strong>
<span className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] text-[#8c8392]">{currentTrack ? currentTrack.artist : "Choose a track to begin"}</span>
</div>
<button
className={`ml-0.5 border-0 bg-transparent text-[#9c92a2] disabled:cursor-not-allowed disabled:opacity-40 ${currentLiked ? "text-[#ff91d9]" : ""}`}
type="button"
aria-label={currentLiked ? "Unsave track" : "Save track"}
aria-pressed={currentLiked}
title={currentLiked ? "Unsave track" : "Save track"}
onClick={() => {
if (currentTrack) void toggleLike(currentTrack);
}}
disabled={!currentTrack || !user}
>
<Heart size={17} fill={currentLiked ? "currentColor" : "none"} />
</button>
</div>

<div className="col-start-2 w-full max-w-[510px] justify-self-center max-[650px]:col-span-2 max-[650px]:col-start-1 max-[650px]:row-start-2 max-[650px]:max-w-none">
<div className="flex h-9 items-center justify-center gap-[19px] max-[650px]:h-[29px] max-[650px]:gap-[17px]">
<button className={`grid size-[27px] place-items-center border-0 bg-transparent text-[#958b9b] hover:text-[#ff91d9] max-[650px]:size-6 ${shuffle ? "text-[#ff91d9]" : ""}`} type="button" aria-label="Shuffle" aria-pressed={shuffle} onClick={() => setShuffle((value) => !value)}><Shuffle size={16} /></button>
<button className="grid size-[27px] place-items-center border-0 bg-transparent text-[#c0b8c5] hover:text-white max-[650px]:size-6" type="button" aria-label="Previous track" onClick={() => void playPrevious()}><SkipBack size={18} /></button>
<button
className="grid size-[33px] place-items-center rounded-full border-0 bg-[#f7f0f8] text-[#211626] hover:scale-105 hover:bg-[#ff91d9] max-[650px]:size-[29px]"
type="button"
aria-label={isPlaying ? "Pause" : "Play"}
aria-pressed={isPlaying}
onClick={() => isPlaying ? audioRef.current?.pause() : void playCurrent()}
>
{isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
</button>
<button className="grid size-[27px] place-items-center border-0 bg-transparent text-[#c0b8c5] hover:text-white max-[650px]:size-6" type="button" aria-label="Next track" onClick={() => void playNext()}><SkipForward size={18} /></button>
<button className={`grid size-[27px] place-items-center border-0 bg-transparent text-[#958b9b] hover:text-[#ff91d9] max-[650px]:size-6 ${repeat ? "text-[#ff91d9]" : ""}`} type="button" aria-label="Repeat" aria-pressed={repeat} onClick={() => setRepeat((value) => !value)}><Repeat size={16} /></button>
</div>
<div className="grid grid-cols-[32px_minmax(0,1fr)_32px] items-center gap-2 text-[9px] tabular-nums text-[#8d8493] max-[650px]:gap-[6px]">
<span>{formatTime(currentTime)}</span>
<input
className="h-[3px] w-full cursor-pointer accent-[#ff91d9] disabled:cursor-not-allowed disabled:opacity-40"
type="range"
min="0"
max={duration || 0}
step="0.1"
value={Math.min(currentTime, duration || 0)}
aria-label="Track position"
onChange={(event) => {
const time = Number(event.target.value);
if (audioRef.current) audioRef.current.currentTime = time;
setCurrentTime(time);
}}
disabled={!currentTrack || !duration}
/>
<span className="text-right">{formatTime(duration)}</span>
</div>
</div>

<div className="flex items-center justify-end gap-[10px] text-[#b6adbd] max-[650px]:col-start-2 max-[650px]:row-start-1">
<Volume2 size={16} aria-hidden="true" />
<input className="h-[3px] w-[min(100px,50%)] cursor-pointer accent-[#ff91d9] max-[650px]:hidden" type="range" min="0" max="1" step="0.01" value={volume} aria-label="Volume" onChange={(event) => setVolume(Number(event.target.value))} />
</div>
</footer>
</div>
);
}