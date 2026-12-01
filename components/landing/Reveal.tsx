"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Scroll animations for the public pages. Marks every [data-reveal] block
 * `.is-in` the first time enough of it is on screen; the styles
 * (app/globals.css, "Scroll reveals") do the rest: the block eases up into
 * place and anything inside it marked va-* plays once (bars fill, ticks appear,
 * lines draw).
 *
 * Positions are read directly on scroll (a handful of blocks, checked at most
 * every 60ms), not left to IntersectionObserver: that can stay silent in an
 * embedded or background tab, and a block that is never marked would stay
 * invisible. Sideways scrolling inside the swipe rows is caught too (capture).
 * Blocks already on screen when the page opens are marked before anything is
 * hidden, so nothing flickers.
 * Without JavaScript or with reduced motion, everything is simply there.
 */
// Pages that are read top to bottom. Tools, papers, search and the blog posts
// are left out: they are used, not read, and must never wait on a scroll.
const AUTO =
  /^\/(tuition|online-classes|private-candidates|about|syllabus|grade-thresholds|guides|losing-marks)(\/|$)|^\/(blog|past-papers|tools)\/?$/;

/** Takes a block's mark off, so it is a plain block again. */
function clear(el: HTMLElement) {
  el.removeAttribute("data-reveal");
  el.classList.remove("is-in");
  el.style.removeProperty("--rd");
}

export function Reveal() {
  const pathname = usePathname();
  useEffect(() => {
    const root = document.documentElement;
    // Reading pages get the same calm arrival without each page marking its own
    // blocks. Walking down from the page, the outermost blocks that START below
    // the first screen are marked; anything a visitor can already see is left
    // alone, so nothing on screen ever hides. Blocks side by side arrive one
    // after another (they belong together, so they move together). Once a block
    // has arrived its mark is taken off again, so it behaves exactly as before.
    const auto: HTMLElement[] = [];
    const main = document.querySelector<HTMLElement>("main");
    if (main && AUTO.test(pathname)) {
      const vh = window.innerHeight;
      const mark = (el: HTMLElement, delay: number) => {
        el.setAttribute("data-reveal", "");
        if (delay) el.style.setProperty("--rd", `${delay}ms`);
        auto.push(el);
        el.addEventListener("transitionend", (e) => {
          if (e.target === el && el.classList.contains("is-in")) clear(el);
        });
      };
      const walk = (parent: HTMLElement, depth: number) => {
        let rowTop = NaN;
        let inRow = 0;
        for (const el of Array.from(parent.children) as HTMLElement[]) {
          if (!(el instanceof HTMLElement) || el.tagName === "SCRIPT" || el.tagName === "STYLE") continue;
          if (el.hasAttribute("data-reveal") || el.querySelector("[data-reveal]")) continue; // the page marks its own
          const pos = getComputedStyle(el).position;
          if (pos === "fixed" || pos === "sticky") continue;
          const r = el.getBoundingClientRect();
          if (r.height < 40 || r.width < 40) continue;
          if (r.top >= vh * 0.95) {
            inRow = Math.abs(r.top - rowTop) < 8 ? inRow + 1 : 0;
            rowTop = r.top;
            mark(el, Math.min(inRow, 3) * 90);
          } else if (r.bottom > vh && depth < 4) {
            walk(el, depth + 1);
          }
        }
      };
      walk(main, 0);
    }
    let left = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    const check = () => {
      const vh = window.innerHeight;
      const vw = window.innerWidth;
      left = left.filter((b) => {
        const r = b.getBoundingClientRect();
        const on = r.top < vh * 0.9 && r.bottom > vh * 0.04 && r.left < vw * 0.86 && r.right > vw * 0.14;
        if (on) b.classList.add("is-in");
        return !on;
      });
      if (!left.length) stop();
    };
    let timer = 0;
    const onScroll = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        check();
      }, 60);
    };
    // A slow second look on a timer, until every block is in: scroll events are
    // not delivered everywhere (an embedded preview, a tab being restored), and
    // nothing may ever be left hidden because one was missed.
    const guard = window.setInterval(check, 500);
    const stop = () => {
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      window.clearInterval(guard);
    };
    check(); // what is already on screen is shown before anything is hidden
    root.classList.add("reveal-on");
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      stop();
      window.clearTimeout(timer);
      root.classList.remove("reveal-on");
      auto.forEach(clear);
    };
  }, [pathname]);
  return null;
}
