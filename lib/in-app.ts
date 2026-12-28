import { useSyncExternalStore } from "react";

/**
 * The Hamza Teaches phone app shows this site inside a WebView. It names
 * itself in the user agent and sets <html data-app="1"> before any page script
 * runs, so CSS can hide web-only parts with no flash:
 * `html[data-app] .web-only` (see app/globals.css). Use these helpers where
 * logic has to change, not just visibility.
 */
export const APP_UA = "HamzaTeachesApp/";

/** True inside the phone app (client only; always false on the server). */
export function inApp(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.app === "1" || navigator.userAgent.includes(APP_UA);
}

/** Server side: true when the request's user-agent header comes from the phone app. */
export const inAppUA = (userAgent: string | null | undefined) => !!userAgent?.includes(APP_UA);

/**
 * The app keeps the whiteboard on a tab of its own, so one board stays open while Hamza looks something up.
 * These ask the app to switch. False: a browser, or an app from before it could, so the page does its usual thing.
 */
type AppTabs = Window & { __htBoard?: () => boolean; __htConsole?: () => boolean; __htMenu?: () => boolean; __htSignOut?: () => boolean };
export const openBoardTab = (): boolean => typeof window !== "undefined" && !!(window as AppTabs).__htBoard?.();
export const leaveBoardTab = (): boolean => typeof window !== "undefined" && !!(window as AppTabs).__htConsole?.();
/** The teacher pages' menu button on a phone: the app's own More screen, so there is one menu. */
export const openAppMenu = (): boolean => typeof window !== "undefined" && !!(window as AppTabs).__htMenu?.();
/** Sign out: the app holds the session for every open page, so it does the whole job, then clears this page. */
export const signOutOfApp = (): boolean => typeof window !== "undefined" && !!(window as AppTabs).__htSignOut?.();

const noSubscribe = () => () => {};

/** True where the board needs its own way out: the app on a tablet, which draws no tab bar over it. */
export function useCanLeaveBoard(): boolean {
  return useSyncExternalStore(noSubscribe, () => !!(window as AppTabs).__htConsole && document.documentElement.dataset.appBar === "0", () => false);
}

/** inApp() for components: false while hydrating, then the real answer (no mismatch). */
export function useInApp(): boolean {
  return useSyncExternalStore(noSubscribe, inApp, () => false);
}
