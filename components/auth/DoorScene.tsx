import { DOOR } from "@/components/auth/door/pictures";
import css from "./DoorSignIn.module.css";

function Picture({ state, className }: { state: "rest" | "open"; className: string }) {
  return (
    <picture>
      <source media={DOOR.phone.media} srcSet={DOOR.phone[state]} />
      <source media={DOOR.tablet.media} srcSet={DOOR.tablet[state]} />
      <img src={DOOR.wide[state]} alt="" className={className} decoding="async" fetchPriority={state === "rest" ? "high" : "low"} />
    </picture>
  );
}

/**
 * The doorway behind the sign in form: two still pictures, nothing else.
 * The open one is fetched once the form is up (`ready`), never before it.
 * Opening it is one quick fade, so it can't lag. Keep it that way: a moving
 * door (48 pictures on a canvas) was tried in Dec 2026 and lagged on a real Mac.
 */
export function DoorScene({ open, ready }: { open: boolean; ready: boolean }) {
  return (
    <div aria-hidden className={css.scene} data-open={open || undefined}>
      <div className={css.stage}>
        <Picture state="rest" className={css.picture} />
        {ready && <Picture state="open" className={`${css.picture} ${css.lit}`} />}
      </div>
      <div className={css.shade} />
    </div>
  );
}
