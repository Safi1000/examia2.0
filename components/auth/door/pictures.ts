import phoneRest from "./phone-rest.webp";
import phoneOpen from "./phone-open.webp";
import tabletRest from "./tablet-rest.webp";
import tabletOpen from "./tablet-open.webp";
import wideRest from "./wide-rest.webp";
import wideOpen from "./wide-open.webp";

/** The door, drawn for three screen shapes. DoorSignIn.module.css uses the same limits. */
export const DOOR = {
  phone: { media: "(max-aspect-ratio: 60/100)", rest: phoneRest.src, open: phoneOpen.src },
  tablet: { media: "(min-aspect-ratio: 6001/10000) and (max-aspect-ratio: 105/100)", rest: tabletRest.src, open: tabletOpen.src },
  wide: { media: "(min-aspect-ratio: 10501/10000)", rest: wideRest.src, open: wideOpen.src },
} as const;
