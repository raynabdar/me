import Shoal from "@/components/Shoal";

const WORDS = ["RAYN\nABDAR", "WEBFREL", "CLOI", "TRUA", "BLAIR"];
const EMAIL = "rayn@raynabdar.me";

export default function HomePage() {
  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#070709] text-[#f5f2ef] select-none">
      {/* Full-viewport dark & orange Shoal canvas */}
      <Shoal
        words={WORDS}
        interval={0}
        density={2.8}
        fear={1}
        ink="#140d0a"
        paper="#070709"
        fishColor="#ff5a1f"
        weight={900}
        className="cursor-pointer font-display"
      />

      {/* Minimal centered hoverable email */}
      <footer className="pointer-events-none fixed bottom-0 left-0 right-0 z-20 flex items-center justify-center px-6 py-6 sm:py-8">
        <a
          href={`mailto:${EMAIL}`}
          className="pointer-events-auto font-mono text-xs tracking-[0.14em] text-[#f5f2ef]/65 transition-all duration-200 hover:text-[#ff5a1f] hover:tracking-[0.18em]"
        >
          {EMAIL}
        </a>
      </footer>
    </main>
  );
}
