"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "@/components/ui/Spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
}

const variantClass: Record<Variant, string> = {
  // Pill buttons, as on the public site: solid gold for the one main action,
  // hairline outline for everything else.
  primary:
    // The icon leans a touch the way the action goes, on a real pointer only: a small sign it is live.
    "bg-brand text-on-brand hover:brightness-110 active:brightness-95 [&_svg]:transition-transform [&_svg]:duration-200 motion-safe:[@media(hover:hover)]:hover:[&_svg]:translate-x-0.5",
  secondary:
    "bg-transparent text-ink border border-border-strong hover:border-ink-3 hover:bg-surface-2 active:bg-surface-2",
  ghost: "bg-transparent text-ink-2 hover:bg-surface-2 hover:text-ink active:bg-surface-2",
  danger: "bg-error text-on-brand hover:opacity-90 active:opacity-90",
};

const sizeClass: Record<Size, string> = {
  // 44px on touch screens so small buttons stay easy to tap; desktop stays 40px.
  sm: "h-10 px-4 text-sm rounded-full pointer-coarse:h-11",
  md: "h-11 px-5 text-sm rounded-full",
  lg: "h-12 px-7 text-base rounded-full",
};

// Half the button's height, so the closed shape is a true circle.
const morphClip: Record<Size, string> = {
  sm: "[clip-path:inset(0_calc(50%-1.25rem)_round_9999px)] pointer-coarse:[clip-path:inset(0_calc(50%-1.375rem)_round_9999px)]",
  md: "[clip-path:inset(0_calc(50%-1.375rem)_round_9999px)]",
  lg: "[clip-path:inset(0_calc(50%-1.5rem)_round_9999px)]",
};

const baseClass =
  "inline-flex select-none items-center justify-center gap-2 font-semibold transition-[background,border-color,filter,opacity,transform] duration-300 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.95] active:duration-100 disabled:cursor-not-allowed disabled:opacity-50";

/** Class string for rendering a Link styled as a button (avoids <a> in <button>). */
export function buttonClasses(opts?: { variant?: Variant; size?: Size; fullWidth?: boolean; className?: string }) {
  const { variant = "primary", size = "md", fullWidth, className } = opts ?? {};
  return cn(baseClass, variantClass[variant], sizeClass[size], fullWidth && "w-full", className);
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, fullWidth, className, children, disabled, type = "button", ...rest },
  ref,
) {
  const morphs = variant === "primary" || variant === "danger";
  return (
    <button
      ref={ref}
      // A plain button unless told otherwise, so one inside a form never submits it by accident.
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 font-semibold transition-[background,border-color,filter,opacity,transform,clip-path] [transition-duration:300ms,300ms,300ms,300ms,300ms,520ms] ease-[var(--ease-out)]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.95] active:duration-100",
        "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
        variantClass[variant],
        sizeClass[size],
        fullWidth && "w-full",
        // A filled button becomes its own progress: the shape closes to a circle around the
        // spinner and opens again when the work is done. The box keeps its size, so nothing
        // around it moves. The resting shape sits outside the button so the focus ring shows.
        morphs && !loading && "[clip-path:inset(-6px_-6px_round_9999px)]",
        morphs && loading && cn("relative !opacity-100 text-transparent [&>*:not([data-spin])]:opacity-0", morphClip[size]),
        className,
      )}
      {...rest}
    >
      {loading &&
        (morphs ? (
          <span data-spin className="absolute inset-0 flex animate-fade-in items-center justify-center text-on-brand">
            <Spinner size={18} className="text-on-brand" />
          </span>
        ) : (
          <Spinner size={16} className="text-ink-2" />
        ))}
      {children}
    </button>
  );
});
