import { SHARE_SIZE, SHARE_TYPE, shareImage } from "@/lib/share-image";

/**
 * Default share image (WhatsApp, Instagram DMs, Facebook, Google) for every
 * page that has no picture of its own. Drawn by lib/share-image.tsx.
 */
export const alt = "Hamza Teaches: Accounting, Business and Economics classes for O Level, IGCSE and A Level";
export const size = SHARE_SIZE;
export const contentType = SHARE_TYPE;

export default function OpengraphImage() {
  return shareImage({
    title: "Accounting, Business and Economics classes",
    line: "O Level, IGCSE and A Level",
  });
}
