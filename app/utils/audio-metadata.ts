const ALLOWED_AUDIO_TYPES = new Set([
"audio/aac", "audio/flac", "audio/mp4", "audio/x-m4a", "audio/m4a",
"audio/mpeg", "audio/ogg", "audio/wav", "audio/webm", "audio/x-wav",
]);

export function audioContentType(file: File) {
const byExtension: Record<string, string> = {
aac: "audio/aac", flac: "audio/flac", m4a: "audio/mp4", mp3: "audio/mpeg",
oga: "audio/ogg", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav",
weba: "audio/webm", webm: "audio/webm",
};
const extension = file.name.split(".").pop()?.toLowerCase();
if (extension && byExtension[extension]) return byExtension[extension];
return ALLOWED_AUDIO_TYPES.has(file.type) ? file.type : undefined;
}

export function errorMessage(error: unknown) {
if (error && typeof error === "object" && "message" in error) {
return String((error as { message: unknown }).message);
}
return "An unexpected error occurred.";
}

export type AudioMetadata = {
title: string;
artist: string;
album: string | null;
duration: number;
codec: string | null;
playable: boolean;
cover: { blob: Blob; ext: string; type: string } | null;
};

function titleFromFile(fileName: string) {
return fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || fileName;
}

export async function readAudioMetadata(file: File): Promise<AudioMetadata> {
const fallback: AudioMetadata = {
title: titleFromFile(file.name), artist: "Unknown artist", album: null,
duration: 0, codec: null, playable: true, cover: null,
};
try {
const { parseBlob } = await import("music-metadata");
const { common, format } = await parseBlob(file, { duration: true });
const picture = common.picture?.[0];
const coverType = picture?.format?.toLowerCase();
const coverExt = coverType?.includes("png") ? "png" : coverType?.includes("webp") ? "webp"
: coverType?.includes("jpeg") || coverType?.includes("jpg") ? "jpg" : null;
const codec = format.codec ?? null;

return {
title: common.title?.trim() || fallback.title,
artist: common.artist?.trim() || common.albumArtist?.trim() || fallback.artist,album: common.album?.trim() || null,
duration: format.duration ? Math.round(format.duration) : 0,
codec,
// Apple Lossless (ALAC) m4a files can't be decoded by Chrome/Firefox
playable: !(codec && /alac|lossless/i.test(codec)),
cover: picture && coverExt
? {
blob: new Blob([new Uint8Array(picture.data)], { type: coverExt === "jpg" ? "image/jpeg" : `image/${coverExt}` }),
ext: coverExt,
type: coverExt === "jpg" ? "image/jpeg" : `image/${coverExt}`,
}
: null,
};
} catch {
return fallback;
}
}