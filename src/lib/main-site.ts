/**
 * The company website shows these pages inside its own header and footer.
 * Known in production; elsewhere only when MAIN_SITE_URL is set, for example to test both sites together.
 */
export const mainSite = (): string | null => process.env.MAIN_SITE_URL || (process.env.APP_ENV === "production" ? "https://ninestarbd.com" : null);
export const frameParents = () => { const m = mainSite(); return m ? [m, ...(m === "https://ninestarbd.com" ? ["https://www.ninestarbd.com"] : [])] : []; };
/** The company website's admin panel, which shows only our admin pages. */
export const adminPanel = (): string | null => process.env.ADMIN_PANEL_URL || (process.env.APP_ENV === "production" ? "https://ninestar-admin.pages.dev" : null);
export const isAdminPage = (pathname: string) => /^\/(en|bn|ar)\/admin(\/|$)/.test(pathname);
/** /bn/reports/x becomes <main>/bn/tools/reports/x. The main site has no Arabic, so those pages stay here. */
export function toMain(main: string, pathname: string): string | null {
  const m = /^\/(en|bn)(\/.*)?$/.exec(pathname); if (!m) return null;
  const rest = (m[2] ?? "").replace(/^\/tools(?=\/|$)/, "").replace(/\/$/, "");
  return `${main}${m[1] === "bn" ? "/bn" : ""}/tools${rest}`;
}
