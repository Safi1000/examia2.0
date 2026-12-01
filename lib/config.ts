/**
 * Single source of truth for brand surfacing.
 * Swap COMPANY_NAME and the slug derives automatically; it appears on the
 * login hero, the admin header, and the export filename.
 */
export const COMPANY_NAME = "Hamza Teaches";

export const COMPANY_SLUG = COMPANY_NAME.toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/(^-|-$)/g, "");

/**
 * Auth wiring. Students log in by username only, so we mint a synthetic auth
 * email `${username}@${STUDENT_EMAIL_DOMAIN}`. The admin UI asks only for a
 * password and signs into ADMIN_EMAIL. Both must agree with the seeded users
 * and the admin-users edge function (which hardcodes the same domain).
 */
export const STUDENT_EMAIL_DOMAIN =
  process.env.NEXT_PUBLIC_STUDENT_EMAIL_DOMAIN || "students.examia.local";

export const ADMIN_EMAIL = process.env.NEXT_PUBLIC_ADMIN_EMAIL || "admin@examia.local";

export const studentEmail = (username: string) =>
  `${username.trim().toLowerCase()}@${STUDENT_EMAIL_DOMAIN}`;

/** Cloudinary unsigned upload target (see lib/cloudinary.ts). */
export const CLOUDINARY_CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD || "";
export const CLOUDINARY_PRESET =
  process.env.NEXT_PUBLIC_CLOUDINARY_PRESET || "examia_submissions";
/** Separate preset for notes (resource_type: auto to support PDFs, docx, etc.). */
export const CLOUDINARY_NOTES_PRESET =
  process.env.NEXT_PUBLIC_CLOUDINARY_NOTES_PRESET || "examia_notes";

/** Meta (Facebook) pixel. Empty disables it, which is what tests and local
 *  development get unless the variable is set. */
export const META_PIXEL_ID =
  process.env.NEXT_PUBLIC_META_PIXEL_ID || "981948184238325";

/** Google Analytics 4 measurement id (G-...). Empty disables it. */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID || "G-EGVK3L11R1";

/** Google Search Console "HTML tag" verification code (the content="..." value). Empty leaves the tag out. */
export const GSC_VERIFICATION = process.env.NEXT_PUBLIC_GSC_VERIFICATION || "";
