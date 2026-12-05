"use client";

import { useEffect, useRef } from "react";

type Props = {
  /** The words the shoal swims into, one at a time. Short words in a heavy font read best. */
  words: string[];
  /** Seconds each word holds before the shoal moves on. 0 holds until a click. */
  interval?: number;
  /** How many fish per 1,000 square pixels of the frame. */
  density?: number;
  /** How hard the fish flee the pointer, 0 (they ignore it) to 2. */
  fear?: number;
  /** The print's ink, outer paper, and fish color. */
  ink?: string;
  paper?: string;
  fishColor?: string;
  /** The letters' font weight; the family is the canvas's own font. */
  weight?: number;
  className?: string;
};

type Fish = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  phase: number;
  size: number;
  shade: number;
  tx: number;
  ty: number;
  orbit: number;
  radius: number;
  scare: number;
};

const FRAMES = 12;
const TAU = Math.PI * 2;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * A sardine, drawn once per tail position: a body that tapers from a blunt head into a forked tail, the spine
 * bending more toward the tail, a small dorsal fin and an eye left unprinted, like a photogram.
 */
function drawFish(ctx: CanvasRenderingContext2D, length: number, bend: number) {
  const pts = 18;
  const spine = Array.from({ length: pts + 1 }, (_, i) => {
    const s = i / pts;
    return { x: (0.5 - s) * length, y: bend * length * 0.16 * s ** 2.1, s };
  });
  const half = (s: number) => length * 0.082 * Math.sin(Math.PI * Math.min(1, s * 1.08 + 0.04)) ** 0.75 * (s > 0.82 ? 0.35 : 1);
  ctx.beginPath();
  spine.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y - half(p.s)) : ctx.moveTo(p.x, p.y - half(p.s))));
  // The forked tail.
  const end = spine[pts];
  const ang = Math.atan2(end.y - spine[pts - 2].y, end.x - spine[pts - 2].x);
  const fork = length * 0.12;
  ctx.lineTo(end.x + Math.cos(ang - 0.65) * fork, end.y + Math.sin(ang - 0.65) * fork);
  ctx.lineTo(end.x + Math.cos(ang) * fork * 0.35, end.y + Math.sin(ang) * fork * 0.35);
  ctx.lineTo(end.x + Math.cos(ang + 0.65) * fork, end.y + Math.sin(ang + 0.65) * fork);
  for (let i = pts; i >= 0; i--) ctx.lineTo(spine[i].x, spine[i].y + half(spine[i].s));
  ctx.closePath();
  ctx.fill();
  // A small dorsal fin.
  const f = spine[Math.round(pts * 0.42)];
  ctx.beginPath();
  ctx.moveTo(f.x + length * 0.05, f.y - half(0.42) * 0.9);
  ctx.lineTo(f.x - length * 0.02, f.y - half(0.42) * 1.9);
  ctx.lineTo(f.x - length * 0.07, f.y - half(0.42) * 0.9);
  ctx.fill();
  // The eye and the gill line, left blue.
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  const e = spine[1];
  ctx.beginPath();
  ctx.arc(e.x - length * 0.025, e.y - length * 0.012, length * 0.016, 0, TAU);
  ctx.fill();
  ctx.lineWidth = length * 0.008;
  const g = spine[3];
  ctx.beginPath();
  ctx.moveTo(g.x, g.y - half(g.s) * 0.7);
  ctx.quadraticCurveTo(g.x - length * 0.02, g.y, g.x, g.y + half(g.s) * 0.7);
  ctx.stroke();
  ctx.restore();
}

/**
 * A headline swum by a shoal, printed as a cyanotype. The fish stream in, mill in a slow crescent, then settle
 * into the word, each one holding its place against a current. The pointer is a predator: the shoal splits
 * round it and closes behind. A click sends them swirling off into the next word.
 */
export function Shoal({ words, interval = 0, density = 1.4, fear = 1, ink = "#140d0a", paper = "#070709", fishColor = "#ff5a1f", weight = 900, className = "" }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const settings = useRef({ fear });
  useEffect(() => {
    settings.current = { fear };
  });

  useEffect(() => {
    const el = host.current!;
    const bg = back.current!;
    const cv = front.current!;
    const ctx = cv.getContext("2d")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let fish: Fish[] = [];
    let sprites: HTMLCanvasElement[] = [];
    let spriteLen = 40;
    let spacing = 10;
    let word = 0;
    let mode: "mill" | "word" = "mill";
    let modeTime = 0;
    let since = 0;
    let time = 0;
    let raf = 0;
    let then = performance.now();
    let seen = true;
    let ready = false;
    let disposed = false;
    // The most scared fish in the last step: once the shoal has settled on its word and nothing's scared, one
    // step a frame is enough, which halves the work while it holds.
    let alarm = 0;
    const pointer = { x: -1e4, y: -1e4, vx: 0, vy: 0, speed: 0, t: 0 };

    // The paper: a sheet coated in blue by hand. The coat's edges wander and break into dry-brush bristles at
    // the sides, the blue is mottled where it pooled, and there's fine grain over all of it.
    const paint = () => {
      bg.width = Math.round(w * dpr);
      bg.height = Math.round(h * dpr);
      const g = bg.getContext("2d")!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = paper;
      g.fillRect(0, 0, w, h);
      const m = Math.min(w, h) * 0.035;
      // A slow wobble for the edges, from a few sine waves with random phases.
      const waves = Array.from({ length: 4 }, (_, i) => ({ f: (i + 1) * 0.004 + Math.random() * 0.003, p: Math.random() * TAU, a: 1 / (i + 1.5) }));
      const wob = (t: number, k: number) => waves.reduce((sum, wv) => sum + Math.sin(t * wv.f + wv.p + k) * wv.a, 0);
      g.fillStyle = ink;
      g.beginPath();
      const top = (x: number) => m + wob(x, 0) * m * 0.35;
      const right = (y: number) => w - m + wob(y, 2) * m * 0.45;
      const bottom = (x: number) => h - m + wob(x, 4) * m * 0.35;
      const left = (y: number) => m + wob(y, 6) * m * 0.45;
      for (let x = left(m); x <= right(m); x += 6) g.lineTo(x, top(x));
      for (let y = top(w - m); y <= bottom(w - m); y += 6) g.lineTo(right(y), y);
      for (let x = right(h - m); x >= left(h - m); x -= 6) g.lineTo(x, bottom(x));
      for (let y = bottom(m); y >= top(m); y -= 6) g.lineTo(left(y), y);
      g.closePath();
      g.fill();
      // Dry-brush bristles trailing off the left and right edges, along the brush.
      for (let y = top(m) + 2; y < bottom(m) - 2; y += 1.5) {
        for (const side of [-1, 1]) {
          if (Math.random() > 0.55) continue;
          const edge = side < 0 ? left(y) : right(y);
          const len = m * Math.random() ** 2 * 1.4;
          g.globalAlpha = 0.25 + Math.random() * 0.6;
          g.fillRect(side < 0 ? edge - len : edge, y, len, 0.6 + Math.random() * 1.4);
        }
      }
      // Pooling: big soft patches a little lighter or darker.
      g.save();
      g.globalCompositeOperation = "source-atop";
      for (let i = 0; i < 70; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = Math.min(w, h) * (0.08 + Math.random() * 0.3);
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        const dark = Math.random() > 0.45;
        grad.addColorStop(0, dark ? "rgba(0,0,0,0.22)" : "rgba(255,90,31,0.08)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = 1;
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // The brush's own direction: long, soft, barely there.
      g.filter = "blur(5px)";
      for (let i = 0; i < 14; i++) {
        g.globalAlpha = 0.012 + Math.random() * 0.02;
        g.fillStyle = Math.random() > 0.5 ? "#000000" : "#ff5a1f";
        g.fillRect(0, Math.random() * h, w, 3 + Math.random() * 14);
      }
      g.filter = "none";
      g.restore();
      // Grain.
      const grain = g.createImageData(256, 256);
      for (let i = 0; i < grain.data.length; i += 4) {
        const v = Math.random() * 255;
        grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = v;
        grain.data[i + 3] = 18;
      }
      const tile = document.createElement("canvas");
      tile.width = tile.height = 256;
      tile.getContext("2d")!.putImageData(grain, 0, 0);
      g.globalAlpha = 1;
      g.fillStyle = g.createPattern(tile, "repeat")!;
      g.fillRect(0, 0, w, h);
    };

    // Where the fish go for a word: points spread evenly inside the letters, as many as there are fish.
    const targets = (text: string, count: number) => {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w / 2));
      c.height = Math.max(1, Math.round(h / 2));
      const g = c.getContext("2d")!;
      const family = getComputedStyle(el).fontFamily || "sans-serif";
      g.font = `${weight} 100px ${family}`;
      const lines = text.toUpperCase().split("\n");
      const widest = Math.max(...lines.map((l) => g.measureText(l).width));
      const size = Math.min((c.width * 0.86 * 100) / widest, (c.height * 0.62) / (lines.length * 0.9));
      g.font = `${weight} ${size}px ${family}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#fff";
      lines.forEach((l, k) => g.fillText(l, c.width / 2, c.height / 2 + (k - (lines.length - 1) / 2) * size * 0.9));
      const data = g.getImageData(0, 0, c.width, c.height).data;
      const inside = (x: number, y: number) => {
        const xi = Math.round(x / 2);
        const yi = Math.round(y / 2);
        return xi >= 0 && yi >= 0 && xi < c.width && yi < c.height && data[(yi * c.width + xi) * 4 + 3] > 140;
      };
      const sample = (sp: number) => {
        const out: { x: number; y: number }[] = [];
        for (let y = sp / 2; y < h; y += sp * 0.87)
          for (let x = sp / 2 + ((Math.round(y / sp) % 2) * sp) / 2; x < w; x += sp) {
            const jx = x + (Math.random() - 0.5) * sp * 0.4;
            const jy = y + (Math.random() - 0.5) * sp * 0.4;
            if (inside(jx, jy)) out.push({ x: jx, y: jy });
          }
        return out;
      };
      // Find the spacing that fits the shoal into the letters.
      let lo = 2;
      let hi = 80;
      let pts = sample(10);
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        pts = sample(mid);
        if (pts.length > count) lo = mid;
        else hi = mid;
      }
      spacing = (lo + hi) / 2;
      pts = sample(spacing);
      while (pts.length < count) {
        const p = pts[Math.floor(Math.random() * pts.length)] ?? { x: w / 2, y: h / 2 };
        pts.push({ x: p.x + (Math.random() - 0.5) * spacing, y: p.y + (Math.random() - 0.5) * spacing });
      }
      pts.sort(() => Math.random() - 0.5);
      return pts.slice(0, count).sort((a, b) => a.x + a.y * 0.25 - (b.x + b.y * 0.25));
    };

    const sprite = () => {
      spriteLen = Math.max(10, spacing * 2.1);
      const pad = spriteLen * 0.25;
      sprites = Array.from({ length: FRAMES }, (_, i) => {
        const c = document.createElement("canvas");
        c.width = Math.ceil((spriteLen + pad * 2) * dpr);
        c.height = Math.ceil((spriteLen * 0.5 + pad * 2) * dpr);
        const g = c.getContext("2d")!;
        g.setTransform(dpr, 0, 0, dpr, c.width / 2, c.height / 2);
        g.fillStyle = fishColor;
        g.strokeStyle = fishColor;
        // A touch of softness, like light creeping under the edge of a fish on the paper.
        g.filter = `blur(${Math.max(0.3, spriteLen * 0.012)}px)`;
        drawFish(g, spriteLen, (i / (FRAMES - 1)) * 2 - 1);
        return c;
      });
    };

    const aim = () => {
      const pts = targets(words[word], fish.length);
      // Fish take the targets in left to right order, so the shoal pours in rather than crossing itself.
      const order = [...fish].sort((a, b) => a.x + a.y * 0.25 - (b.x + b.y * 0.25));
      order.forEach((f, i) => {
        f.tx = pts[i].x;
        f.ty = pts[i].y;
      });
    };

    const setup = () => {
      const b = el.getBoundingClientRect();
      w = b.width;
      h = b.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      paint();
      const count = Math.round(Math.min(4200, Math.max(400, ((w * h) / 1000) * density)));
      const fresh = fish.length === 0;
      if (fish.length !== count) {
        fish = Array.from({ length: count }, (_, i) => {
          const old = fish[i];
          return (
            old ?? {
              // They arrive from the left in a long, winding ribbon, thick in the middle and thin at the tail.
              ...(() => {
                const u = Math.random();
                const x = fresh ? -u * w * 0.9 - 20 : Math.random() * w;
                const spread = (1 - u * 0.75) * h * 0.11 * (Math.random() + Math.random() - 1);
                return { x, y: h * 0.5 + Math.sin(x * 0.006) * h * 0.09 + spread };
              })(),
              vx: 240 + Math.random() * 120,
              vy: 0,
              heading: 0,
              phase: Math.random() * TAU,
              size: 0.82 + Math.random() * 0.32,
              shade: 0.72 + Math.random() * 0.28,
              tx: w / 2,
              ty: h / 2,
              orbit: Math.random() * TAU * 0.85,
              radius: 0.35 + Math.random() * 0.65,
              scare: 0,
            }
          );
        });
      }
      targets(words[word], fish.length);
      sprite();
      if (mode === "word" || reduced) aim();
      if (reduced) {
        mode = "word";
        fish.forEach((f) => {
          f.x = f.tx;
          f.y = f.ty;
          f.heading = flow(f.x, f.y, 0);
        });
        draw();
      }
      ready = true;
    };

    // The current the fish face while they hold their places: mostly left to right, bending slowly.
    const flow = (x: number, y: number, t: number) => 0.32 * Math.sin(x * 0.004 + t * 0.35) + 0.22 * Math.sin(y * 0.007 - t * 0.25);

    const next = () => {
      word = (word + 1) % words.length;
      mode = "mill";
      modeTime = 0;
      since = 0;
      fish.forEach((f) => (f.orbit = Math.atan2(f.y - h / 2, f.x - w / 2)));
    };

    const step = (dt: number) => {
      time += dt;
      modeTime += dt;
      since += dt;
      if (mode === "mill" && modeTime > (fish[0] && time < 3 ? 1.9 : 1.15)) {
        mode = "word";
        modeTime = 0;
        aim();
      }
      if (mode === "word" && interval > 0 && since > interval + 1.2) next();
      const { fear: courage } = settings.current;
      // A moving predator clears a wide berth; one that stops is soon only given a little room.
      const reach = 48 + Math.min(170, pointer.speed * 0.14);
      const r0 = Math.min(w, h) * 0.3;
      pointer.speed *= Math.exp(-dt * 4);
      alarm = 0;
      for (const f of fish) {
        let gx: number;
        let gy: number;
        let k: number;
        let c: number;
        if (mode === "mill") {
          // A slow milling crescent, the inner fish lapping the outer ones.
          f.orbit += dt * (0.9 / Math.sqrt(f.radius));
          const r = r0 * f.radius;
          gx = w / 2 + Math.cos(f.orbit) * r * 1.25;
          gy = h / 2 + Math.sin(f.orbit) * r * 0.8;
          k = 5;
          c = 3.2;
        } else {
          // Holding station: each on its point, drifting a little.
          gx = f.tx + Math.sin(time * 0.8 + f.phase) * spacing * 0.22;
          gy = f.ty + Math.cos(time * 0.65 + f.phase * 1.3) * spacing * 0.18;
          k = modeTime < 2.2 ? 7 : 10;
          c = 5.2;
        }
        // The predator: the closer it is, the harder they bolt, sideways round it as much as away.
        const dx = f.x - pointer.x;
        const dy = f.y - pointer.y;
        const d = Math.hypot(dx, dy);
        let ax = 0;
        let ay = 0;
        if (d < reach && courage > 0) {
          const p = (1 - d / reach) ** 1.5 * courage;
          const nx = dx / (d || 1);
          const ny = dy / (d || 1);
          const side = Math.sign(nx * pointer.vy - ny * pointer.vx) || 1;
          ax += (nx * 1.0 - ny * side * 0.7) * p * 5200;
          ay += (ny * 1.0 + nx * side * 0.7) * p * 5200;
          f.scare = Math.max(f.scare, p);
        }
        f.scare *= Math.exp(-dt * 1.4);
        if (f.scare > alarm) alarm = f.scare;
        const hold = 1 - Math.min(0.85, f.scare);
        ax += (gx - f.x) * k * k * 0.25 * hold - f.vx * c;
        ay += (gy - f.y) * k * k * 0.25 * hold - f.vy * c;
        f.vx += ax * dt;
        f.vy += ay * dt;
        const sp = Math.hypot(f.vx, f.vy);
        const max = 520 + f.scare * 500;
        if (sp > max) {
          f.vx *= max / sp;
          f.vy *= max / sp;
        }
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        // Facing: along the way they swim when moving, into the current when holding.
        const want = sp > 45 ? Math.atan2(f.vy, f.vx) : flow(f.x, f.y, time);
        f.heading += wrap(want - f.heading) * (1 - Math.exp(-dt * (sp > 45 ? 9 : 2.5)));
        f.phase += dt * (5 + Math.min(18, sp * 0.045));
      }
    };

    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      const sw = sprites[0]?.width ?? 0;
      const sh = sprites[0]?.height ?? 0;
      for (const f of fish) {
        const speed = Math.hypot(f.vx, f.vy);
        const amp = 0.35 + Math.min(0.65, speed / 500);
        const bend = Math.sin(f.phase) * amp;
        const img = sprites[Math.round(((bend + 1) / 2) * (FRAMES - 1))];
        if (!img) continue;
        const s = f.size;
        const cos = Math.cos(f.heading) * s;
        const sin = Math.sin(f.heading) * s;
        ctx.setTransform(cos, sin, -sin, cos, f.x * dpr, f.y * dpr);
        ctx.globalAlpha = f.shade;
        ctx.drawImage(img, -sw / 2, -sh / 2);
      }
      ctx.globalAlpha = 1;
    };

    // The shoal holds against its current for as long as it's on screen; off screen, or with reduced motion,
    // no frames are asked for at all (reduced motion draws the finished word once, in setup).
    let running = false;
    const wake = () => {
      if (running || !seen || reduced || disposed) return;
      running = true;
      then = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const frame = () => {
      if (!seen || disposed) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const dt = Math.min(0.12, (now - then) / 1000);
      then = now;
      if (!ready) return;
      // Small fixed steps keep fast fish steady, and keep time true when frames come slowly.
      const calm = mode === "word" && modeTime > 2.5 && alarm < 0.02;
      const n = calm ? Math.ceil(dt / 0.02) : Math.max(2, Math.ceil(dt / 0.012));
      for (let i = 0; i < n; i++) step(dt / n);
      draw();
    };

    const family = getComputedStyle(el).fontFamily || "sans-serif";
    Promise.all([
      document.fonts.load(`${weight} 100px ${family}`).catch(() => []),
      document.fonts.ready,
    ]).then(() => !disposed && setup());
    let timer = 0;
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = window.setTimeout(() => ready && !disposed && setup(), 150);
    });
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      wake();
    });
    io.observe(el);

    const onMove = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      const x = e.clientX - b.left;
      const y = e.clientY - b.top;
      const now = performance.now();
      const dt = Math.max(1, now - pointer.t) / 1000;
      if (pointer.x > -1e3) {
        pointer.vx = (x - pointer.x) / dt;
        pointer.vy = (y - pointer.y) / dt;
        pointer.speed = Math.max(pointer.speed, Math.hypot(pointer.vx, pointer.vy));
      }
      pointer.x = x;
      pointer.y = y;
      pointer.t = now;
    };
    const onLeave = () => {
      pointer.x = pointer.y = -1e4;
    };
    const onClick = () => !reduced && next();
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("click", onClick);
    wake();
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("click", onClick);
    };
  }, [words, interval, density, ink, paper, fishColor, weight]);

  return (
    <div ref={host} role="img" aria-label={words.map((x) => x.replace("\n", " ")).join(". ")} className={`relative size-full overflow-hidden ${className}`}>
      <canvas ref={back} aria-hidden="true" className="absolute inset-0 size-full" />
      <canvas ref={front} aria-hidden="true" className="absolute inset-0 size-full" />
    </div>
  );
}

export default Shoal;
