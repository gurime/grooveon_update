import Image from "next/image";
import Link from "next/link";

export default function Footer() {
  const CURRENT_YEAR = 2026;
  return (
    <footer className="mx-auto flex min-h-25 w-full max-w-360 items-center justify-between px-[7.2%] py-6 text-[11px] text-[#827a89] max-[600px]:min-h-22.5 max-[600px]:flex-wrap max-[600px]:gap-3 max-[600px]:px-5.5">
      <Link className="inline-flex items-center" href="/" aria-label="GrooveOn home">
        <Image className="block h-auto w-28.25" src="/images/grooveon_logo.png" alt="GrooveOn" width={310} height={80} />
      </Link>
      <p className="m-0 max-[600px]:order-3 max-[600px]:w-full">Made for the love of listening.</p>
<span>&copy; {CURRENT_YEAR} GrooveOn</span> </footer>
  );
}