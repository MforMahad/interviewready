import type { ComponentProps } from "react";
import { MESSAGES, type ErrorCode } from "@/lib/messages";

export const primary = "button button-primary";
export const secondary = "button button-secondary";

export function Button({
  variant = "primary",
  ...props
}: ComponentProps<"button"> & { variant?: "primary" | "secondary" }) {
  return (
    <button
      type="button"
      className={variant === "primary" ? primary : secondary}
      {...props}
    />
  );
}

export function ErrorText({ code }: { code: ErrorCode | null }) {
  if (!code) return null;
  return (
    <p role="alert" className="error-panel">
      {MESSAGES[code]}
    </p>
  );
}

export function PhoneIcon({ ended = false }: { ended?: boolean }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={ended ? "phone-icon ended" : "phone-icon"}
    >
      <path
        d="M9 4 5 6C2 8 7 18 12 23s12 7 14 4l2-4-7-4-3 3c-4-2-7-5-9-9l3-3-3-6Z"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}
