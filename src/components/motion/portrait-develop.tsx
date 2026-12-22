"use client";

import { useState, type ReactNode } from "react";

/**
 * A portrait that rests as a vintage black-and-white print and develops into
 * its original colour, like a print coming up in the darkroom tray.
 *
 * The look and the transition are CSS (`.portrait-develop` in globals.css):
 * hover develops it on pointer devices, with or without JS. Touch has no
 * hover, so a tap toggles the developed state. Reduced motion keeps only a
 * short fade. The image is a single element, so it's fetched once.
 */
export function PortraitDevelop({ children }: { children: ReactNode }) {
  const [developed, setDeveloped] = useState(false);

  return (
    <div
      className="portrait-develop"
      data-developed={developed ? "" : undefined}
      onPointerUp={(e) => {
        if (e.pointerType === "touch") setDeveloped((d) => !d);
      }}
    >
      {children}
    </div>
  );
}
