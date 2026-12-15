"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import Navbar from "../Components/Navbar";
import Footer from "../Components/Footer";
import { hasSupabaseConfig, getSupabaseBrowserClient } from "../utils/supabase/client";

type AuthMode = "login" | "signup";

const fieldClass = "mb-[15px] h-[43px] w-full rounded-[5px] border border-white/15 bg-[#191520] px-[13px] text-xs text-white outline-none placeholder:text-[#706876] focus:border-[#e85be8]";

export default function Login() {
const router = useRouter();
const [mode, setMode] = useState<AuthMode>("login");
const [busy, setBusy] = useState(false);
const [status, setStatus] = useState("");

async function handleSubmit(event: FormEvent<HTMLFormElement>) {
event.preventDefault();
setStatus("");

if (!hasSupabaseConfig()) {
setStatus("Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local, then restart the app.");
return;
}

const formData = new FormData(event.currentTarget);
const email = String(formData.get("email") ?? "").trim();
const password = String(formData.get("password") ?? "");
const displayName = String(formData.get("displayName") ?? "").trim();
const supabase = getSupabaseBrowserClient();
setBusy(true);

try {
if (mode === "signup") {
const { data, error } = await supabase.auth.signUp({
email,
password,
options: { data: { display_name: displayName } },
});
if (error) throw error;

if (data.session) {
router.push("/grooveon");
return;
}
setStatus("Check your email for a confirmation link, then come back here to log in.");
} else {
const { error } = await supabase.auth.signInWithPassword({ email, password });
if (error) throw error;
router.push("/grooveon");
}
} catch (error) {
setStatus(error instanceof Error ? error.message : "We couldn't complete that request. Please try again.");
} finally {
setBusy(false);
}
}

return (
<div className="flex min-h-screen flex-col overflow-x-hidden bg-[#100d16] bg-[radial-gradient(ellipse_at_87%_14%,rgba(120,54,132,.15),transparent_34%)] text-[#f7f3fa]">
<Navbar showAuth={false} />

<main className="flex flex-1 items-center">
<div className="mx-auto grid w-[min(1120px,calc(100%-64px))] grid-cols-[minmax(350px,.92fr)_minmax(320px,1.08fr)] items-center gap-[clamp(35px,8vw,110px)] py-12.5 max-[750px]:block max-[750px]:w-[min(450px,calc(100%-44px))] max-[750px]:py-8.75 max-[390px]:w-[calc(100%-36px)]">
<section className="mx-auto w-full max-w-106.25 py-2.5" aria-labelledby="auth-title">
<p className="mb-3 text-[9px] font-bold tracking-[.19em] text-[#ff91d9]">
{mode === "login" ? "WELCOME BACK" : "YOUR NEXT FAVORITE SOUND"}
</p>
<h1 id="auth-title" className="text-[clamp(40px,5vw,56px)] font-semibold leading-[.99] tracking-[-.07em]">
{mode === "login" ? <>Good to see<br />you again.</> : <>Make yourself<br />at home.</>}
</h1>
<p className="mb-6.25 mt-3.25 text-xs text-[#a99faf]">
{mode === "login" ? "Your next listening moment is waiting." : "Create a private space for all the music that moves you."}
</p>

<form className="grid" onSubmit={handleSubmit} aria-busy={busy}>
{mode === "signup" && (
<>
<label className="mb-1.75 text-[10px] font-semibold text-[#d3cad8]" htmlFor="displayName">Name</label>
<input className={fieldClass} id="displayName" name="displayName" autoComplete="name" placeholder="Your name" required />
</>
)}
<label className="mb-1.75 text-[10px] font-semibold text-[#d3cad8]" htmlFor="email">Email address</label>
<input className={fieldClass} id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
<label className="mb-1.75 text-[10px] font-semibold text-[#d3cad8]" htmlFor="password">Password</label>
<input
className={fieldClass}
id="password"
name="password"
type="password"
autoComplete={mode === "login" ? "current-password" : "new-password"}
placeholder={mode === "login" ? "Your password" : "At least 8 characters"}
minLength={mode === "signup" ? 8 : undefined}
required
/>
<button
className="mt-1.75 flex min-h-11.25 items-center justify-center gap-3 rounded-full bg-[#e85be8] text-xs font-bold text-[#1b101d] transition hover:-translate-y-px hover:bg-[#f27bf0] disabled:cursor-wait disabled:opacity-60"
type="submit"
disabled={busy}
>
{busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
<span aria-hidden="true">→</span>
</button>
</form>
<p className="mt-2.25 min-h-3.75 text-[10px] leading-normal text-[#ffc2e7]" role="status" aria-live="polite">{status}</p>
<p className="mt-3 text-center text-[11px] text-[#9c93a2]">
{mode === "login" ? "New to GrooveOn?" : "Already have an account?"}
<button
className="ml-1 border-0 bg-transparent p-0 text-[#f19bea] hover:underline"
type="button"
onClick={() => {
setMode(mode === "login" ? "signup" : "login");
setStatus("");
}}
>
{mode === "login" ? "Create an account" : "Log in"}
</button>
</p>
<Link className="mt-3.5 inline-block text-[11px] text-[#9c93a2] hover:underline" href="/grooveon" aria-label="Continue to GrooveOn without logging in">
Continue without logging in
</Link>
<p className="mt-6 rounded-[5px] border border-white/10 px-3 py-2.75 text-[9px] leading-[1.55] text-[#847b8b]">
<span className="mr-1.25 text-[#ff91d9]" aria-hidden="true">✦</span>
Your account protects your private music library. Audio files are stored in your Supabase project.
</p>
</section>

<aside className="flex min-h-122.5 flex-col justify-center max-[750px]:hidden">
<div
className="relative h-96.25 overflow-hidden rounded-tr-[85px] border border-white/10 bg-cover bg-center shadow-[0_30px_80px_rgba(0,0,0,.24)] after:absolute after:inset-0 after:bg-[linear-gradient(130deg,rgba(70,23,85,.12),transparent_55%,rgba(16,13,22,.2))]"
style={{ backgroundImage: "linear-gradient(0deg,rgba(16,13,22,.58),rgba(16,13,22,.03)),url('/images/concert.png')", backgroundPosition: "center 44%" }}
>
<span className="absolute -right-15 -top-27.5 z-1 size-70 rounded-full border border-white/25" />
<span className="absolute -right-7.5 -top-20 z-1 size-55 rounded-full border border-white/20" />
<span className="absolute bottom-6.25 right-7.25 z-2 text-[55px] text-[#ff9add] [text-shadow:0_0_26px_rgba(232,91,232,.55)]">♫</span>
</div>
<p className="mb-1.75 mt-5 font-semibold text-[#ebe4ee]">“Press play. Let the rest of the world wait.”</p>
<span className="text-[8px] tracking-[.17em] text-[#817887]">MAKE SPACE FOR YOUR SOUND</span>
</aside>
</div>
</main>

<Footer />
</div>
);
}