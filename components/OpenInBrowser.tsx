import { useCopyLink } from "@/hooks/useCopyLink";
import type { Platform } from "@/lib/browser";
import { Button } from "./ui";

export function OpenInBrowser({ platform }: { platform: Platform }) {
  const { field, copied, copy } = useCopyLink();
  const browser = platform === "ios" ? "Safari" : "Chrome";
  return (
    <section className="space-y-4 rounded-lg border border-gray-300 p-4">
      <h2 className="text-lg font-bold">Open in {browser}</h2>
      <p>Is browser mein mic nahi chalta. Interview ke liye yeh karein:</p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Neeche &quot;Copy link&quot; dabayein.</li>
        <li>{browser} kholein.</li>
        <li>Link paste karke page kholein.</li>
      </ol>
      <input
        ref={field}
        readOnly
        aria-label="Link"
        className="w-full rounded-lg border border-gray-300 p-3"
        value={window.location.origin}
      />
      <Button onClick={copy}>{copied ? "Link copy ho gaya" : "Copy link"}</Button>
    </section>
  );
}
