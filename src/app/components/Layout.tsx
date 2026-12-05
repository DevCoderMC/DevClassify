import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Menu, Settings as SettingsIcon, X } from "lucide-react";
import { useT } from "../state/settings";
import { LanguageToggle } from "./LanguageToggle";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const NAV = [
  { to: "/", labelKey: "nav.dashboard" as const, end: true },
  { to: "/explorer", labelKey: "nav.explorer" as const, end: false },
  { to: "/about", labelKey: "nav.about" as const, end: false },
];

export function Layout() {
  const t = useT();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive ? "bg-panel-2 text-body" : "text-muted hover:text-body"
    }`;

  return (
    <div className="flex min-h-full flex-col bg-app">
      <header className="sticky top-0 z-40 border-b border-line bg-[color:var(--panel)]/95 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5" aria-label={t("brand.name")}>
            <Logo size={30} />
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-bold tracking-tight text-body">{t("brand.name")}</span>
              <span className="mt-0.5 hidden text-[10px] uppercase tracking-[0.14em] text-muted sm:block">
                {t("brand.tagline")}
              </span>
            </span>
          </Link>

          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label={t("nav.menu")}>
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                {t(item.labelKey)}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            <div className="hidden sm:block">
              <LanguageToggle />
            </div>
            <ThemeToggle />
            <NavLink to="/settings" className="btn btn-ghost px-2.5" aria-label={t("nav.settings")} title={t("nav.settings")}>
              <SettingsIcon size={16} />
            </NavLink>
            <button
              type="button"
              className="btn btn-ghost px-2.5 md:hidden"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-label={t("nav.menu")}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="border-t border-line bg-panel px-4 py-2 md:hidden">
            <nav className="flex flex-col gap-1" aria-label={t("nav.menu")}>
              {NAV.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                  {t(item.labelKey)}
                </NavLink>
              ))}
              <NavLink to="/settings" className={navClass}>
                {t("nav.settings")}
              </NavLink>
              <div className="mt-1 sm:hidden">
                <LanguageToggle />
              </div>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-line bg-panel">
        <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2">
              <Logo size={24} />
              <span className="text-sm font-semibold text-body">{t("brand.name")}</span>
            </div>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-muted">{t("footer.local")}</p>
            <p className="mt-3 text-xs font-medium text-body">{t("brand.made")}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t("nav.menu")}</p>
            <div className="mt-2 flex flex-col gap-1.5 text-sm">
              <Link className="text-muted hover:text-body" to="/">{t("nav.dashboard")}</Link>
              <Link className="text-muted hover:text-body" to="/explorer">{t("nav.explorer")}</Link>
              <Link className="text-muted hover:text-body" to="/about">{t("nav.about")}</Link>
              <Link className="text-muted hover:text-body" to="/settings">{t("nav.settings")}</Link>
            </div>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t("footer.legal")}</p>
            <div className="mt-2 flex flex-col gap-1.5 text-sm">
              <Link className="text-muted hover:text-body" to="/imprint">{t("footer.imprint")}</Link>
              <Link className="text-muted hover:text-body" to="/privacy">{t("footer.privacy")}</Link>
              <Link className="text-muted hover:text-body" to="/terms">{t("footer.terms")}</Link>
            </div>
          </div>
        </div>
        <div className="border-t border-line">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 py-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span>© {new Date().getFullYear()} {t("brand.name")}. {t("footer.rights")}</span>
            <span>{t("brand.credit")}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
