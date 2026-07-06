"use client";

import { useEffect, useRef } from "react";
import PracticalWelcomeFx from "@/components/PracticalWelcomeFx";

export type PageBackgroundVariant =
  | "home"
  | "code-studio"
  | "practical-welcome"
  | "practical-bulk-method"
  | "practical-bulk-form"
  | "practical-single";

type Star = {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  glow: boolean;
};

type Blob = { x: number; y: number; r: number; dx: number; dy: number; color: string };

type Particle = { x: number; y: number; vy: number; phase: number; speed: number };

const STAR_COUNTS: Record<PageBackgroundVariant, number> = {
  home: 160,
  "code-studio": 80,
  "practical-welcome": 60,
  "practical-bulk-method": 60,
  "practical-bulk-form": 60,
  "practical-single": 100
};

function initStars(w: number, h: number, count: number): Star[] {
  return Array.from({ length: count }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: Math.random() * 1.3 + 0.3,
    speed: Math.random() * 0.004 + 0.002,
    phase: Math.random() * Math.PI * 2,
    glow: Math.random() > 0.85
  }));
}

function initBlobs(w: number, h: number, variant: PageBackgroundVariant): Blob[] {
  if (variant === "home") {
    return [
      { x: 250, y: 180, r: 520, dx: 0.13, dy: 0.09, color: "rgba(197,201,208," },
      { x: w * 0.7, y: h * 0.45, r: 420, dx: -0.09, dy: 0.14, color: "rgba(222,140,123," },
      { x: w * 0.45, y: h * 0.75, r: 460, dx: 0.11, dy: -0.11, color: "rgba(150,160,180," }
    ];
  }
  if (variant === "practical-bulk-method") {
    return [
      { x: w * 0.85, y: h * 0.15, r: 380, dx: 0.08, dy: 0.06, color: "rgba(197,201,208," },
      { x: w * 0.12, y: h * 0.82, r: 320, dx: -0.07, dy: -0.05, color: "rgba(222,140,123," }
    ];
  }
  return [];
}

function initParticles(w: number, h: number): Particle[] {
  const n = 24;
  return Array.from({ length: n }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vy: -(Math.random() * 12 + 8),
    phase: Math.random() * Math.PI * 2,
    speed: Math.random() * 0.02 + 0.01
  }));
}

type Props = { variant: PageBackgroundVariant };

export default function PageBackground({ variant }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<Star[]>([]);
  const blobsRef = useRef<Blob[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let t = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const v = variantRef.current;
      starsRef.current = initStars(canvas.width, canvas.height, STAR_COUNTS[v]);
      blobsRef.current = initBlobs(canvas.width, canvas.height, v);
      if (v === "practical-bulk-form") {
        particlesRef.current = initParticles(canvas.width, canvas.height);
      }
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      if (!ctx || !canvas) return;
      const v = variantRef.current;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const showBlobs = v === "home" || v === "practical-bulk-method";
      if (showBlobs) {
        for (const blob of blobsRef.current) {
          blob.x += blob.dx;
          blob.y += blob.dy;
          if (blob.x < 0 || blob.x > canvas.width) blob.dx *= -1;
          if (blob.y < 0 || blob.y > canvas.height) blob.dy *= -1;
          const grad = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
          const alpha = v === "practical-bulk-method" ? "0.04)" : "0.07)";
          grad.addColorStop(0, blob.color + alpha);
          grad.addColorStop(1, blob.color + "0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(blob.x, blob.y, blob.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (v === "practical-bulk-form") {
        for (const p of particlesRef.current) {
          const opacity = 0.08 + 0.12 * (0.5 + 0.5 * Math.sin(t * p.speed + p.phase));
          p.y += p.vy * 0.016;
          if (p.y < -8) {
            p.y = canvas.height + 8;
            p.x = Math.random() * canvas.width;
          }
          ctx.fillStyle = `rgba(197,201,208,${opacity})`;
          ctx.fillRect(p.x, p.y, 2, 2);
        }
      }

      for (const star of starsRef.current) {
        const opacity = 0.08 + 0.42 * (0.5 + 0.5 * Math.sin(t * star.speed + star.phase));
        if (star.glow) {
          ctx.shadowBlur = 10;
          ctx.shadowColor = "rgba(255,255,255,0.75)";
        }
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${opacity})`;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      t++;
      animId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, [variant]);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%" }}
      />

      {variant === "code-studio" && (
        <>
          <div className="bg-code-studio-grid absolute inset-0" />
          <div className="bg-code-studio-scanlines absolute inset-0" />
          <div
            className="absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full blur-[100px]"
            style={{ background: "rgba(222,140,123,0.04)" }}
          />
          <div
            className="absolute -bottom-32 -left-32 h-[380px] w-[380px] rounded-full blur-[90px]"
            style={{ background: "rgba(197,201,208,0.04)" }}
          />
        </>
      )}

      {variant === "practical-welcome" && <PracticalWelcomeFx variant="page" />}

      {(variant === "practical-bulk-method" || variant === "practical-bulk-form") && (
        <div className="bg-diagonal-lines absolute inset-0" />
      )}

      {variant === "practical-single" && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="bg-single-pulse-blob h-[700px] w-[700px] rounded-full blur-[100px]" />
        </div>
      )}

      {variant === "home" && (
        <>
          <div
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              backgroundImage: "radial-gradient(circle, #2a2f3a 1px, transparent 1px)",
              backgroundSize: "32px 32px"
            }}
          />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.6)_100%)]" />
        </>
      )}
    </div>
  );
}
