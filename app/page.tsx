import Link from "next/link";
import Navbar from "./Components/Navbar";
import Footer from "./Components/Footer";
const moods = [
{
number: "01",
icon: "☾",
name: "After hours",
subtitle: "Slow down, stay awhile",
background: "bg-[radial-gradient(ellipse_at_70%_8%,#624c82,transparent_53%),linear-gradient(135deg,#31243a,#17131e)]",
},
{
number: "02",
icon: "☼",
name: "Daylight",
subtitle: "A brighter kind of energy",
background: "bg-[radial-gradient(ellipse_at_73%_10%,#ed9b78,transparent_53%),linear-gradient(135deg,#573b3d,#261a25)]",
},
{
number: "03",
icon: "↗",
name: "In motion",
subtitle: "Keep the good going",
background: "bg-[radial-gradient(ellipse_at_71%_5%,#e35d8b,transparent_52%),linear-gradient(135deg,#522945,#211520)]",
},
{
number: "04",
icon: "◉",
name: "Deep focus",
subtitle: "Find your own space",
background: "bg-[radial-gradient(ellipse_at_75%_4%,#628985,transparent_54%),linear-gradient(135deg,#283f41,#151d24)]",
},
];

const textLink = "text-[13px] text-[#aaa1b4] transition-colors hover:text-white";
const primaryButton = "inline-flex min-h-12 items-center justify-center gap-[17px] rounded-full bg-[#e85be8] px-[22px] text-[13px] font-bold text-[#1b101d] transition hover:-translate-y-0.5 hover:bg-[#f27bf0]";

export default function Home() {
return (
<div className="min-h-screen overflow-x-hidden bg-[#100d16] text-[#f7f3fa]">
<Navbar />

<main>
<section className="relative mx-auto grid min-h-155 max-w-360 grid-cols-[.9fr_1.1fr] items-center gap-[5%] px-[7.2%] py-20.5 pb-18.5 max-[850px]:min-h-137.5 max-[850px]:grid-cols-2 max-[850px]:gap-[3%] max-[850px]:px-[5%] max-[850px]:py-16.25 max-[600px]:grid-cols-1 max-[600px]:gap-8.75 max-[600px]:px-5.5 max-[600px]:py-13 max-[600px]:pb-16.5">
<div className="relative z-10 pb-3">
<p className="mb-5 text-[10px] font-bold tracking-[.18em] text-[#ff91d9]">
<span className="mr-1.75 inline-block size-1.75 rounded-full bg-[#ff91d9] shadow-[0_0_13px_#e85be8]" />
YOUR MUSIC, YOUR MOMENT
</p>
<h1 className="text-[clamp(56px,7vw,94px)] font-semibold leading-[.98] tracking-[-.07em] max-[600px]:text-[clamp(56px,16vw,76px)]">
Find your<br />frequency<span className="text-[#e85be8]">.</span>
</h1>
<p className="mb-7.5 mt-6.25 max-w-97.5 text-[15px] leading-[1.8] text-[#aaa1b4] max-[600px]:max-w-85 max-[600px]:text-sm">
A little more feeling in every listening session. Bring the tracks you love and make GrooveOn your own.
</p>
<div className="flex items-center gap-6.25">
<Link className={primaryButton} href="/grooveon">
Open your player <span aria-hidden="true">→</span>
</Link>
<a className={textLink} href="#discover">Take a look <span aria-hidden="true">↓</span></a>
</div>
<div className="mt-9.25 text-[11px] text-[#847b8b]"><span className="mr-1.75 text-[#ff91d9]">✦</span>No noise. Just you and the music.</div>
</div>

<div
className="relative min-h-110 overflow-hidden rounded-tr-[100px] border border-white/15 bg-cover bg-center shadow-[0_35px_100px_rgba(0,0,0,.32)] max-[850px]:min-h-92.5 max-[600px]:min-h-80 max-[600px]:rounded-tr-[70px]"
role="img"
aria-label="A crowd enjoying live music under vivid stage lights"
style={{ backgroundImage: "linear-gradient(0deg,rgba(16,13,22,.55),transparent 58%),url('/images/concert-bg.png')", backgroundPosition: "center 43%" }}
>
<div className="absolute -right-20 -top-22.5 size-67.5 rounded-full bg-[rgba(235,83,223,.34)] blur-[80px]" />
<div className="absolute bottom-6 left-6.25 flex items-center gap-2.5 text-[9px] tracking-[.16em] text-white/80">
<span className="h-px w-7.5 bg-[#ff91d9]" />MAKE ROOM FOR A NEW FAVORITE
</div>
<div className="absolute right-7 top-7 rotate-[7deg] text-[16px] font-bold leading-[.96] tracking-[-.06em] text-white [text-shadow:0_2px_20px_rgba(0,0,0,.4)]">
TURN<br />IT<br /><em className="not-italic text-[#ff91d9]">UP</em>
</div>
</div>
<div className="absolute bottom-7.25 right-[7.2%] text-[10px] tracking-[.16em] text-[#7d7483] max-[850px]:right-[5%] max-[600px]:bottom-5.5 max-[600px]:right-5.5" aria-hidden="true">LISTEN YOUR WAY</div>
</section>

<section className="mx-auto max-w-360 border-t border-white/10 px-[7.2%] pb-21 pt-17.5 max-[850px]:px-[5%] max-[600px]:px-5.5 max-[600px]:pb-15.5 max-[600px]:pt-13.5" id="discover">
<div className="mb-7.5 flex items-end justify-between max-[600px]:flex-col max-[600px]:items-start max-[600px]:gap-4">
<div>
<p className="mb-3 text-[10px] font-bold tracking-[.18em] text-[#ff91d9]">A SOUND FOR EVERY SIDE OF YOU</p>
<h2 className="text-[clamp(34px,4vw,52px)] font-semibold leading-[1.05] tracking-[-.07em] max-[600px]:text-[38px]">Follow the feeling.</h2>
</div>
<Link className={textLink} href="/grooveon">Explore your player <span aria-hidden="true">↗</span></Link>
</div>
<div className="grid grid-cols-4 gap-3.5 max-[850px]:grid-cols-2 max-[600px]:gap-2.5">
{moods.map((mood) => (
<article
className={`relative flex min-h-52 flex-col justify-end overflow-hidden rounded border border-white/10 p-5 transition hover:-translate-y-1 hover:border-white/40 before:absolute before:-right-9.5 before:-top-13.5 before:size-45 before:rounded-full before:border before:border-white/25 after:absolute after:-right-2 after:-top-5.5 after:size-30 after:rounded-full after:border after:border-white/15 max-[600px]:min-h-42.5 max-[600px]:p-3.75 ${mood.background}`}
key={mood.number}
>
<span className="absolute left-5 top-5 text-[10px] tracking-widest text-white/60 max-[600px]:left-3.75 max-[600px]:top-3.75">{mood.number}</span>
<span className="absolute right-7.5 top-9.5 text-[32px] text-white/85 max-[600px]:right-5.5 max-[600px]:top-7.5 max-[600px]:text-[26px]" aria-hidden="true">{mood.icon}</span>
<span className="relative z-1 text-[21px] font-semibold tracking-tight max-[600px]:text-[17px]">{mood.name}</span>
<span className="relative z-1 mt-1.5 text-[11px] text-white/65 max-[600px]:text-[10px]">{mood.subtitle}</span>
</article>
))}
</div>
</section>

<section className="relative mx-auto mb-14.5 flex min-h-91.25 max-w-360 items-center justify-between overflow-hidden border-y border-white/10 bg-[radial-gradient(ellipse_at_75%_50%,rgba(119,49,116,.18),transparent_45%)] px-[7.2%] max-[850px]:px-[5%] max-[600px]:mb-5.5 max-[600px]:flex-col max-[600px]:items-start max-[600px]:gap-3.75 max-[600px]:px-5.5 max-[600px]:py-13.5" id="your-music">
<div className="relative z-1 max-w-115">
<p className="mb-5 text-[10px] font-bold tracking-[.18em] text-[#ff91d9]">MADE FOR YOUR COLLECTION</p>
<h2 className="mb-4 text-[clamp(34px,4vw,52px)] font-semibold leading-[1.05] tracking-[-.07em] max-[600px]:text-[38px]">
Your music<br />has a place here.
</h2>
<p className="mb-6 max-w-100 text-[13px] leading-[1.8] text-[#aaa1b4]">
Upload your audio files to your private GrooveOn library, then listen from any device when you sign in.
</p>
<Link className={`${primaryButton} border border-white/30 bg-transparent text-white hover:bg-white/10`} href="/grooveon">
Bring your music <span aria-hidden="true">→</span>
</Link>
</div>
<div className="relative mr-[6%] h-75 w-85 max-[600px]:my-1 max-[600px]:mr-0 max-[600px]:h-58.75 max-[600px]:w-67.5 max-[600px]:scale-[.88] max-[600px]:self-center max-[600px]:origin-top">
<div className="absolute right-2.5 top-5 grid size-65 animate-spin place-items-center rounded-full bg-[repeating-radial-gradient(circle_at_center,#27202e_0_3px,#18131e_4px_7px,#34233a_8px_9px)] shadow-[0_25px_70px_rgba(0,0,0,.5),inset_0_0_30px_rgba(0,0,0,.55)] [animation-duration:25s] max-[600px]:size-56.25">
<div className="grid size-18.5 place-items-center rounded-full bg-linear-to-br from-[#fa91dc] to-[#9c38b8] text-[34px] font-bold text-[#241329]">G</div>
</div>
<div className="absolute left-0 top-25 z-1 rotate-[-8deg] text-[18px] font-bold leading-none text-white [text-shadow:0_2px_12px_#100d16]">
PLAY<br />YOUR<br /><em className="not-italic text-[#ff91d9]">PART.</em>
</div>
<div className="absolute right-5 top-6.5 size-2 rounded-full bg-[#ff91d9] shadow-[0_0_22px_6px_rgba(232,91,232,.5)]" />
<div className="absolute bottom-7 left-16 size-1.25 rounded-full bg-[#ff91d9] shadow-[0_0_22px_6px_rgba(232,91,232,.5)]" />
</div>
</section>
</main>
<Footer />
</div>
);
}
