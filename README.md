# GrooveOn

GrooveOn is a personal music player built with Next.js and Supabase. Sign in, upload your audio, and play it from your private library on another device.

## Set up Supabase

1. Create a Supabase project and copy its project URL and publishable key.
2. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. In the Supabase SQL Editor, run [`supabase/setup.sql`](./supabase/setup.sql). It creates the private `grooveon-music` bucket (50 MB per file) and policies that limit each account to its own files.
4. In Supabase Authentication, configure email sign-in and confirmation to your preference.

The app has a combined log-in/create-account page at `/login`; the player is at `/grooveon`. Uploaded audio is private and played using short-lived signed URLs. Supported formats depend on your browser; MP3, M4A, AAC, WAV, OGG, and FLAC are accepted.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
