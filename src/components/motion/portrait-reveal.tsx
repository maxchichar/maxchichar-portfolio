"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Spotlight radius as a share of the frame's longer side.
const SPOT = 0.26;
// Resting this long (ms) blooms the spotlight to reveal the whole photo.
const DWELL = 900;
// A touch reveal fades back to monochrome after this long (ms).
const TOUCH_HOLD = 3500;
// Easing rates (per second) for the frame-rate-independent lerp.
const FOLLOW = 9;
const GROW = 4.5;

/**
 * Monochrome portrait that reveals its original colour where the visitor
 * looks. The base layer is the photo in greyscale; an identical colour copy
 * sits on top, shown only inside a soft circular mask that trails the
 * pointer. Resting still lets the circle bloom over the whole frame; leaving
 * closes it again.
 *
 * - Mouse/pen: spotlight follows the pointer anywhere over the frame (the
 *   hero copy sits above it, so the listener is on the window, not the img).
 * - Touch: no hover, so a tap opens the colour from the tap point, and it
 *   eases back to monochrome after a few seconds.
 * - Reduced motion: no tracking; the colour simply crossfades in and out.
 * - No JS: the greyscale photo, which is the intended resting state.
 *
 * Both layers use the same src and sizes, so the browser fetches the image
 * once. The colour copy is decorative and hidden from assistive tech.
 */
export function PortraitReveal({
  children,
  reveal,
}: {
  /** The photo, as the accessible image. Rendered in greyscale. */
  children: ReactNode;
  /** The same photo with alt="" — rendered in colour under the mask. */
  reveal: ReactNode;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const colorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    const color = colorRef.current;
    if (!frame || !color) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

    let rect = frame.getBoundingClientRect();
    const target = { x: rect.width / 2, y: rect.height / 2, r: 0 };
    const cur = { ...target };
    let inside = false;
    let lastMove = 0;
    let touchUntil = 0;
    let raf = 0;
    let last = 0;

    const full = () => Math.hypot(rect.width, rect.height);
    const spot = () => Math.max(rect.width, rect.height) * SPOT;

    const paint = () => {
      color.style.setProperty("--rx", `${cur.x}px`);
      color.style.setProperty("--ry", `${cur.y}px`);
      color.style.setProperty("--rr", `${cur.r}px`);
      color.style.visibility = cur.r < 0.5 ? "hidden" : "visible";
    };

    const tick = (now: number) => {
      const dt = Math.min((now - (last || now)) / 1000, 0.05);
      last = now;

      if (touchUntil && now > touchUntil) {
        touchUntil = 0;
        target.r = 0;
      } else if (inside && !touchUntil) {
        target.r = now - lastMove > DWELL ? full() : spot();
      }

      const kf = 1 - Math.exp(-FOLLOW * dt);
      const kg = 1 - Math.exp(-GROW * dt);
      cur.x += (target.x - cur.x) * kf;
      cur.y += (target.y - cur.y) * kf;
      cur.r += (target.r - cur.r) * kg;
      paint();

      const settled =
        Math.abs(target.x - cur.x) < 0.3 &&
        Math.abs(target.y - cur.y) < 0.3 &&
        Math.abs(target.r - cur.r) < 0.3;
      // Keep ticking while a dwell bloom or a touch timeout is pending.
      if (settled && !inside && !touchUntil) {
        raf = 0;
        last = 0;
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const within = (x: number, y: number) =>
      x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;

    // Reduced motion: a plain crossfade, no tracking.
    const setFade = (on: boolean) => {
      color.style.setProperty("--rx", "50%");
      color.style.setProperty("--ry", "50%");
      color.style.setProperty("--rr", "200vmax");
      color.style.visibility = "visible";
      color.style.opacity = on ? "1" : "0";
    };
    if (reduce.matches) {
      color.style.transition = "opacity 700ms ease";
      setFade(false);
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      rect = frame.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const now = within(x, y);
      if (reduce.matches) {
        if (now !== inside) setFade(now);
        inside = now;
        return;
      }
      if (now) {
        if (!inside) {
          // Enter: open from the pointer rather than sliding in from afar.
          cur.x = x;
          cur.y = y;
        }
        target.x = x;
        target.y = y;
        lastMove = performance.now();
        touchUntil = 0;
      } else {
        target.r = 0;
      }
      inside = now;
      wake();
    };

    const onLeave = (e: Event) => {
      // A lifted finger also "leaves"; touch reveals close on their timer.
      if (e instanceof PointerEvent && e.pointerType === "touch") return;
      if (reduce.matches) setFade(false);
      inside = false;
      target.r = 0;
      wake();
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      if ((e.target as Element | null)?.closest("a, button, input, textarea")) return;
      rect = frame.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (!within(x, y)) return;
      if (reduce.matches) {
        setFade(true);
        window.setTimeout(() => setFade(false), TOUCH_HOLD);
        return;
      }
      cur.x = target.x = x;
      cur.y = target.y = y;
      target.r = full();
      touchUntil = performance.now() + TOUCH_HOLD;
      wake();
    };

    const onResize = () => {
      rect = frame.getBoundingClientRect();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize);
    };
  }, []);

  return (
    <div ref={frameRef} className="absolute inset-0">
      <div className="portrait-mono absolute inset-0">{children}</div>
      <div
        ref={colorRef}
        aria-hidden="true"
        className="portrait-color absolute inset-0"
        style={{ visibility: "hidden" }}
      >
        {reveal}
      </div>
    </div>
  );
}
