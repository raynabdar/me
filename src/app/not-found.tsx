import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex h-dvh w-screen flex-col items-center justify-center bg-[#070709] px-6 text-center text-[#f5f2ef]">
      <p className="font-mono text-xs uppercase tracking-widest text-[#ff5a1f]">404</p>
      <h1 className="mt-2 text-4xl font-black tracking-tight">Not Found</h1>
      <Link
        href="/"
        className="mt-6 rounded-full border border-[#ff5a1f]/40 bg-[#ff5a1f]/10 px-5 py-2 font-mono text-xs text-[#ff7a45] transition-colors hover:bg-[#ff5a1f] hover:text-[#070709]"
      >
        Return Home
      </Link>
    </main>
  );
}
