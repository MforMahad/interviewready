"use client";

import { useRef, useState } from "react";

/** Copies the page address. In-app browsers often block the clipboard API, so
 *  it falls back to selecting the text in the field the user can see. */
export function useCopyLink() {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  async function copy() {
    const link = window.location.origin;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      field.current?.focus();
      field.current?.setSelectionRange(0, link.length);
      setCopied(document.execCommand("copy"));
    }
  }
  return { field, copied, copy };
}
