import type { ComponentProps } from "react";
import { MESSAGES, type ErrorCode } from "@/lib/messages";

const base =
  "block w-full rounded-lg px-4 py-3 text-center text-base font-semibold disabled:opacity-50";
export const primary = `${base} bg-green-700 text-white`;
export const secondary = `${base} border border-gray-400 bg-white text-gray-900`;

export function Button({
  variant = "primary",
  ...props
}: ComponentProps<"button"> & { variant?: "primary" | "secondary" }) {
  return (
    <button type="button" className={variant === "primary" ? primary : secondary} {...props} />
  );
}

export function ErrorText({ code }: { code: ErrorCode | null }) {
  if (!code) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
      {MESSAGES[code]}
    </p>
  );
}
