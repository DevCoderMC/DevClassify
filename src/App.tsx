import { useEffect } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { ConsentProvider } from "./app/state/consent";
import { SettingsProvider } from "./app/state/settings";
import { SessionProvider } from "./app/state/session";
import { CookieBanner } from "./app/components/CookieBanner";
import { Layout } from "./app/components/Layout";
import { Dashboard } from "./app/pages/Dashboard";
import { Processing } from "./app/pages/Processing";
import { Explorer } from "./app/pages/Explorer";
import { Settings } from "./app/pages/Settings";
import { About } from "./app/pages/About";
import { Imprint } from "./app/pages/Imprint";
import { Privacy } from "./app/pages/Privacy";
import { Terms } from "./app/pages/Terms";
import { NotFound } from "./app/pages/NotFound";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ConsentProvider>
      <SettingsProvider>
        <SessionProvider>
          <BrowserRouter>
            <ScrollToTop />
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="processing" element={<Processing />} />
                <Route path="explorer" element={<Explorer />} />
                <Route path="settings" element={<Settings />} />
                <Route path="about" element={<About />} />
                <Route path="imprint" element={<Imprint />} />
                <Route path="privacy" element={<Privacy />} />
                <Route path="terms" element={<Terms />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
            <CookieBanner />
          </BrowserRouter>
        </SessionProvider>
      </SettingsProvider>
    </ConsentProvider>
  );
}
