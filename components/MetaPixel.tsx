"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { META_PIXEL_ID } from "@/lib/config";
import { CRASH_COURSE, CRASH_PAGE, CRASH_PATH } from "@/lib/crash-course";
import { isPublicPath } from "@/lib/public-paths";

/**
 * Meta (Facebook) pixel.
 *
 * `beforeInteractive` puts the snippet in the server-rendered <head>, which is
 * where Meta's instructions say it goes and where their verifier looks for it.
 * Only the tiny inline stub is blocking; fbevents.js is fetched async, and the
 * stub queues calls until it lands so the first PageView is never lost.
 *
 * App Router navigations do not reload the document, so the snippet's own
 * PageView fires once per full load; the effect below covers every route change
 * after that. The pixel's own counting of route changes is switched off
 * (disablePushState), so a page is counted once and only when it is public.
 *
 * Public pages only. The portal, admin and parent report pages never load it:
 * their URLs carry private ids and report tokens that must not reach Meta.
 *
 * Consent: visitors whose clock is on a European time zone (UK and EU, plus a
 * few neighbours, which is the safe side) only get the pixel after they accept
 * the cookie banner (CookieBanner.tsx); everyone else gets it straight away.
 * No <noscript> image, so nothing is sent without that check.
 *
 * Speed: the pixel (about 210 KB, more than the site's own code) is fetched one
 * second after the page has finished loading, so it never competes with the
 * first screen. Hamza's choice (17 Nov 2026), knowing a visit that ends inside
 * that second is not counted. Accepting the cookie banner still loads it at once.
 * The one exception is the crash course pages, where paid visits land: there it starts as
 * soon as the page does, so a quick tap on WhatsApp is never lost. The course page also
 * says which course was opened (ViewContent).
 *
 * Only what track() sends (lib/landing.ts), and page views. Meta's own automatic events are
 * off (autoConfig): they send the words and the link of every button a student taps, so an
 * answer, a mark or a grade on a button would reach Meta.
 *
 * Never inside the phone app (html[data-app] / HamzaTeachesApp user agent):
 * the app promises the stores no ads tracking, so no Apple tracking prompt is needed.
 */
export function MetaPixel() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    const pub = isPublicPath(pathname);
    // A visitor who taps Login moves into the portal without a full page load,
    // so the pixel script is still in the page. It is told to stop there (and
    // to carry on if they come back out), and a pixel that has not loaded yet
    // does not load inside the portal.
    window.__htPortal = !pub;
    window.fbq?.("consent", pub ? "grant" : "revoke");
    // The inline snippet already counted the page the visit opened on, and a page counts once.
    const counted = last.current === null || last.current === pathname;
    last.current = pathname;
    if (counted) return;
    if (pub) window.fbq?.("track", "PageView");
    if (pathname === CRASH_PAGE) window.fbq?.("track", "ViewContent", { ...CRASH_COURSE });
  }, [pathname]);

  if (!META_PIXEL_ID || !isPublicPath(pathname)) return null;

  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">
        {`(function(){
if(document.documentElement.dataset.app==='1'||navigator.userAgent.indexOf('HamzaTeachesApp/')>-1){window.__htLoadPixel=function(){};return;}
var tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'';}catch(e){}
var choice=null;try{choice=localStorage.getItem('ht-cookies');}catch(e){}
window.__htNeedsConsent=tz.indexOf('Europe')===0||/^Atlantic.(Reykjavik|Canary|Madeira|Azores|Faroe)/.test(tz);
var paid=function(){return location.pathname.indexOf('${CRASH_PATH}')===0;};
window.__htLoadPixel=function(){
if(window.__htPortal)return;
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window,document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq.disablePushState=true;
fbq('set', 'autoConfig', false, '${META_PIXEL_ID}');
fbq('init', '${META_PIXEL_ID}');
fbq('track', 'PageView');
if(location.pathname==='${CRASH_PAGE}')fbq('track', 'ViewContent', ${JSON.stringify(CRASH_COURSE)});
};
if(!window.__htNeedsConsent||choice==='yes'){
var go=function(){setTimeout(window.__htLoadPixel,1000);};
if(paid())window.__htLoadPixel();
else if(document.readyState==='complete')go();else window.addEventListener('load',go,{once:true});
}
})();`}
      </Script>
    </>
  );
}
