"use client";

import { useEffect, useRef } from "react";

/*
 * Signature effect: a landscape drawn only with dots, ordered-dithered on a canvas. Rolling
 * hills breathe slowly and clouds drift. Mint dots for clouds, teal dots for hills, on the deep green sky. It redraws only
 * while on screen and while the tab is visible; under prefers-reduced-motion it draws a single still frame. Purely
 * decorative (aria-hidden); the page reads the same without it.
 */

type Variant = "hero" | "band" | "window";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

type Cloud = { x: number; y: number; rx: number; ry: number; v: number };

export function StippleField({ variant = "hero", className = "field" }: { variant?: Variant; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cell = variant === "window" ? 3 : 4;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let visible = true;
    let last = 0;
    const seed = variant === "hero" ? 7 : variant === "band" ? 19 : 31;
    const rand = (() => {
      let s = seed;
      return () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
      };
    })();
    const clouds: Cloud[] = Array.from({ length: variant === "window" ? 3 : 6 }, (_, i) => ({
      x: rand(),
      y: variant === "band" ? 0.15 + rand() * 0.35 : 0.12 + rand() * 0.3,
      rx: 0.09 + rand() * 0.12,
      ry: 0.035 + rand() * 0.05,
      v: (0.004 + rand() * 0.006) * (i % 2 ? 1 : 0.7),
    }));

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now());
    };

    const ridges = variant === "hero" ? [0.66, 0.74, 0.83] : variant === "window" ? [0.72, 0.84] : [];

    function draw(now: number) {
      const t = now / 1000;
      ctx!.clearRect(0, 0, w, h);
      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);
      // Hills: per column, the height of each ridge.
      const ridgeY: number[][] = ridges.map((base, k) => {
        const out = new Array(cols);
        for (let c = 0; c < cols; c++) {
          const x = c / cols;
          out[c] = (base + 0.035 * Math.sin(x * (5 + k * 2.3) + k * 1.7 + t * 0.12) + 0.02 * Math.sin(x * 13.1 - k + t * 0.07)) * rows;
        }
        return out;
      });
      const hillDots: number[] = [];
      const cloudDots: number[] = [];
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const th = BAYER[(r & 3) * 4 + (c & 3)];
          // hills
          let d = 0;
          for (let k = 0; k < ridgeY.length; k++) {
            const top = ridgeY[k][c];
            if (r >= top) {
              const depth = (r - top) / rows;
              // furrows: stripes that follow the ridge
              const stripe = 0.5 + 0.5 * Math.sin((r - top) * 0.9 + c * 0.05 * (k + 1));
              d = Math.max(d, Math.min(0.92, 0.28 + depth * 2.2 + stripe * 0.18 - k * 0.04));
            }
          }
          if (d > th) {
            hillDots.push(c, r);
            continue;
          }
          // clouds
          const y = r / rows;
          if (y > 0.62) continue;
          const x = c / cols;
          let cd = 0;
          for (const cl of clouds) {
            const cx = (((cl.x + t * cl.v) % 1.3) + 1.3) % 1.3 - 0.15;
            const dx = (x - cx) / cl.rx;
            const dy = (y - cl.y) / cl.ry;
            const q = dx * dx + dy * dy * (1 + 0.25 * Math.sin(dx * 3 + t * 0.3));
            if (q < 3) cd += Math.exp(-q * 1.4) * (0.7 + 0.3 * Math.sin(c * 0.7 + r * 1.3));
          }
          if (cd > th + 0.08) cloudDots.push(c, r);
        }
      }
      ctx!.fillStyle = variant === "window" ? "rgba(80,210,193,0.95)" : "rgba(80,210,193,0.78)";
      for (let i = 0; i < hillDots.length; i += 2) ctx!.fillRect(hillDots[i] * cell + 1, hillDots[i + 1] * cell + 1, 1.6, 1.6);
      ctx!.fillStyle = "rgba(151,252,227,0.9)";
      for (let i = 0; i < cloudDots.length; i += 2) ctx!.fillRect(cloudDots[i] * cell + 1, cloudDots[i + 1] * cell + 1, 1.4, 1.4);
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.visibilityState === "hidden") return;
      if (now - last < 1000 / 20) return;
      last = now;
      draw(now);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver((e) => {
      visible = e[0]?.isIntersecting ?? true;
    });
    io.observe(canvas);
    resize();
    if (!reduced) raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [variant]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
