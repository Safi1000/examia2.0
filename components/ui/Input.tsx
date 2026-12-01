"use client";

import { forwardRef, useId } from "react";
import { cn } from "@/lib/cn";

interface FieldProps {
  label?: string;
  hint?: string;
  error?: string;
  /**
   * Checked as it is typed and found right: a small tick draws itself at the
   * end of the field and the hint turns green. Leave it out for fields that
   * are not checked live.
   */
  valid?: boolean;
  required?: boolean;
  /** Classes for the outer wrapper. When given, it replaces the default full width, so a page can size the field. */
  wrapperClassName?: string;
}

interface InputOnly {
  /**
   * The filter bar size: the same height as a small button and the filter
   * chips beside it (40px with a mouse, 44px on touch screens), instead of 48px.
   */
  compact?: boolean;
}

/** One height for every control in a filter or tool row (fields, chips, small buttons). */
export const controlHeight = "h-10 pointer-coarse:h-11 max-md:h-11";

/**
 * A field in a filter or tool row, for pages that draw their own <input> or
 * <select>: pill shaped like the chips and buttons beside it, the same height,
 * the same hover and the same gold focus ring as every other field.
 */
export const filterField =
  `${controlHeight} rounded-full border border-field bg-surface px-4 text-sm text-ink placeholder:text-ink-3 ` +
  "transition-colors hover:border-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand " +
  "disabled:cursor-not-allowed disabled:opacity-60";

const fieldShell =
  "w-full border bg-surface text-ink placeholder:text-ink-3 transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand " +
  "disabled:cursor-not-allowed disabled:opacity-60";

export const Input = forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & FieldProps & InputOnly
>(function Input({ label, hint, error, valid, required, className, wrapperClassName, compact, id, ...rest }, ref) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const ok = !!valid && !error;
  return (
    <div className={wrapperClassName ?? "w-full"}>
      {label && <Label htmlFor={fieldId} required={required}>{label}</Label>}
      <div className="relative">
      <input
        ref={ref}
        id={fieldId}
        aria-invalid={!!error}
        // Announced as required without turning on the browser's own validation popups.
        aria-required={required || undefined}
        aria-describedby={error ? `${fieldId}-err` : hint ? `${fieldId}-hint` : undefined}
        className={cn(
          fieldShell,
          compact ? cn(controlHeight, "rounded-full px-4 text-base sm:text-sm") : "h-12 rounded-field px-3.5",
          error ? "border-error" : ok ? "border-success pr-10" : "border-field hover:border-ink-2",
          className,
        )}
        {...rest}
      />
      {ok && (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-success" aria-hidden>
          <path d="M3 8.5l3.2 3.2L13 4.8" pathLength={1} className="tick-draw" style={{ "--tick-delay": "0s" } as React.CSSProperties} />
        </svg>
      )}
      </div>
      {error ? (
        <p id={`${fieldId}-err`} className="mt-1.5 animate-fade-up text-sm font-medium text-error">{error}</p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className={cn("mt-1.5 text-sm transition-colors duration-300", ok ? "text-success" : "text-ink-3")}>{hint}</p>
      ) : null}
    </div>
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps
>(function Textarea({ label, hint, error, required, className, wrapperClassName, id, ...rest }, ref) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <div className={wrapperClassName ?? "w-full"}>
      {label && <Label htmlFor={fieldId} required={required}>{label}</Label>}
      <textarea
        ref={ref}
        id={fieldId}
        aria-invalid={!!error}
        // Announced as required without turning on the browser's own validation popups.
        aria-required={required || undefined}
        aria-describedby={error ? `${fieldId}-err` : hint ? `${fieldId}-hint` : undefined}
        className={cn(
          fieldShell,
          "min-h-28 resize-y rounded-field px-3.5 py-3 leading-relaxed",
          error ? "border-error" : "border-field hover:border-ink-2",
          className,
        )}
        {...rest}
      />
      {/* `hint` was accepted but never rendered — mirrors Input's behaviour now. */}
      {error ? (
        <p id={`${fieldId}-err`} className="mt-1.5 text-sm font-medium text-error">{error}</p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className="mt-1.5 text-sm text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
});

export function Label({
  children,
  required,
  ...rest
}: React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }) {
  return (
    <label className="mb-1.5 block text-sm font-semibold text-ink-2" {...rest}>
      {children}
      {required && <span className="ml-0.5 text-error">*</span>}
    </label>
  );
}
