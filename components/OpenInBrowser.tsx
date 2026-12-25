import { useCopyLink } from "@/hooks/useCopyLink";
import type { Platform } from "@/lib/browser";
import { Button } from "./ui";

export function OpenInBrowser({ platform }: { platform: Platform }) {
  const { field, copied, copy } = useCopyLink();
  const browser = platform === "ios" ? "Safari" : "Chrome";
  return (
    <section className="browser-panel space-y-4">
      <h2 className="text-lg font-bold">Open in {browser}</h2>
      <p>The microphone is not supported here. To start your interview:</p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Tap &quot;Copy link&quot; below.</li>
        <li>Open {browser}.</li>
        <li>Paste the link and open it.</li>
      </ol>
      <input
        ref={field}
        readOnly
        aria-label="Link"
        className="w-full rounded-lg border border-gray-300 p-3"
        value={window.location.origin}
      />
      <Button onClick={copy}>{copied ? "Link copied" : "Copy link"}</Button>
    </section>
  );
}
