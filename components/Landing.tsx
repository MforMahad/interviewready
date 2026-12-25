import { useBrowserCheck } from "@/hooks/useBrowserCheck";
import { OpenInBrowser } from "./OpenInBrowser";
import { Button } from "./ui";

export function Landing({ onStart }: { onStart: () => void }) {
  const browser = useBrowserCheck();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Call centre interview ke liye ready?</h1>
      <p>5 sawal, har jawab 45 second tak. Foran score aur behtar jawab hasil karein.</p>
      {browser === null || browser === "ok" ? (
        <Button onClick={onStart} disabled={browser === null}>
          Start
        </Button>
      ) : (
        <OpenInBrowser platform={browser} />
      )}
    </div>
  );
}
