"use client";

import { useSyncExternalStore } from "react";

// Jam dinding lewat store eksternal: tidak ada setState di dalam effect, dan
// snapshot server null supaya hidrasi tidak berbeda dengan klien.
const subscribeClock = (onChange: () => void) => {
  const timer = window.setInterval(onChange, 1000);
  return () => window.clearInterval(timer);
};
const clockSeconds = () => Math.floor(Date.now() / 1000);
const clockServerSnapshot = () => null;

export function useNow() {
  const seconds = useSyncExternalStore(
    subscribeClock,
    clockSeconds,
    clockServerSnapshot,
  );
  return seconds === null ? null : new Date(seconds * 1000);
}

const clockFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function LiveClock({ now }: { now: Date | null }) {
  return (
    <span suppressHydrationWarning>
      {now ? clockFormatter.format(now) : "--:--:--"}
    </span>
  );
}
