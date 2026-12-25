"use client";

import { useSyncExternalStore } from "react";
import { canRecord, getPlatform, isInAppBrowser, type Platform } from "@/lib/browser";

const subscribe = () => () => {};

/** null while loading, "ok" to go ahead, otherwise the platform to give steps for. */
export function useBrowserCheck(): "ok" | Platform | null {
  return useSyncExternalStore(
    subscribe,
    () =>
      isInAppBrowser(navigator.userAgent) || !canRecord()
        ? getPlatform(navigator.userAgent)
        : "ok",
    () => null,
  );
}
