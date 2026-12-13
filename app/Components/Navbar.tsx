"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient, hasSupabaseConfig } from "../utils/supabase/client";

const textLink = "text-[13px] text-[#aaa1b4] transition-colors hover:text-white";
const primaryButton =
"inline-flex min-h-10 items-center justify-center gap-[10px] rounded-full bg-[#e85be8] px-[18px] text-xs font-bold text-[#1b101d] transition hover:-translate-y-0.5 hover:bg-[#f27bf0] max-[600px]:min-h-9 max-[600px]:px-[14px]";

type NavbarProps = {
/** Set to false on the login page to hide the Log in / Get started buttons. */
showAuth?: boolean;
};

export default function Navbar({ showAuth = true }: NavbarProps) {
const [signedIn, setSignedIn] = useState(false);

useEffect(() => {
if (!hasSupabaseConfig()) return;
const supabase = getSupabaseBrowserClient();
let active = true;

supabase.auth.getSession().then(({ data }) => {
if (active) setSignedIn(Boolean(data.session));
});
const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
setSignedIn(Boolean(session));
});

return () => {
active = false;
listener.subscription.unsubscribe();
};
}, []);

return (
<header className="mx-auto flex h-[82px] w-full max-w-[1440px] items-center justify-between border-b border-white/10 px-[7.2%] max-[850px]:px-[5%] max-[600px]:h-[70px] max-[600px]:px-5">
<Link className="inline-flex items-center" href="/" aria-label="GrooveOn home">
<Image
className="block h-auto w-36 max-[600px]:w-[122px]"
src="/images/grooveon_logo.png"
alt="GrooveOn"
width={310}
height={80}
priority
/>
</Link>

<nav className="flex items-center gap-[34px] max-[600px]:hidden" aria-label="Main navigation">
<Link className={textLink} href="/#discover">Discover</Link>
<Link className={textLink} href="/#your-music">Your music</Link>
</nav>

<div className="flex items-center gap-[25px] max-[600px]:gap-[15px]">
{signedIn ? (
<Link className={primaryButton} href="/grooveon">
Open player <span aria-hidden="true">→</span>
</Link>
) : (
showAuth && (
<>
<Link className="text-[13px] text-white max-[600px]:text-xs" href="/login">Log in</Link>
<Link className={primaryButton} href="/login">
Get started <span aria-hidden="true">↗</span>
</Link>
</>
)
)}
</div>
</header>
);
}