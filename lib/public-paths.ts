/**
 * Public marketing routes. They touch no localStorage, so they skip the
 * hydration gate and render in the server HTML, which is what search engines
 * and link previews read. Keep in sync with app/sitemap.ts.
 */
const PUBLIC_PREFIXES = ["/about", "/contact", "/corrections", "/blog", "/guides", "/past-papers", "/tools", "/privacy", "/terms", "/board-lab", "/grade-thresholds", "/online-classes", "/private-candidates", "/syllabus", "/tuition", "/search", "/farewell", "/losing-marks", "/key-terms", "/questions", "/crash-course", "/results-day", "/my-subjects"];
export function isPublicPath(pathname: string | null): boolean {
  if (!pathname) return false;
  if (pathname === "/") return true;
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
