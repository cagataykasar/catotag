// src/App.jsx
import React, { useLayoutEffect, useRef, useState } from "react";
import Match from "./pages/Match";
import Tags from "./pages/Tags";
import Squad from "./pages/Squad";
import Archive from "./pages/Archive";
import Account from "./pages/Account";
import { Logo } from "./components/ui";
import SwBanner from "./components/SwBanner";
import { ArchiveIcon, GridIcon, ShirtIcon, StopwatchIcon, UserIcon } from "./components/Icons";
import { AUTH_KEY } from "./lib/api";
import useCloudSync from "./lib/sync";
import useStoredState from "./lib/useStoredState";
import useTheme from "./lib/theme";
import "./index.css";

const PAGES = [
  { label: "Match", Icon: StopwatchIcon },
  { label: "Tags", Icon: GridIcon },
  { label: "Squad", Icon: ShirtIcon },
  { label: "Archive", Icon: ArchiveIcon },
  { label: "Account", Icon: UserIcon },
];

// Indexes into PAGES
const [MATCH, TAGS, SQUAD, ARCHIVE, ACCOUNT] = PAGES.map((_, i) => i);

// Small sync indicator next to the Account tab (only while signed in)
const SYNC_DOT = {
  syncing: "bg-paused",
  offline: "bg-paused",
  error: "bg-live",
  synced: "bg-accent-text",
};

function App() {
  const [active, setActive] = useState(MATCH);
  const scrollByTabRef = useRef({});
  const [auth] = useStoredState(AUTH_KEY, null);
  const sync = useCloudSync(auth?.username || null);
  useTheme(); // applies the chosen theme, also when it changes in another tab
  const syncDot = auth ? SYNC_DOT[sync.status] : null;

  const switchTab = (next) => {
    if (next === active) return;
    // Touch browsers keep a field focused when a tab is tapped; blur so in-place edits are saved
    document.activeElement?.blur?.();
    scrollByTabRef.current[active] = window.scrollY;
    setActive(next);
  };

  // Restore each tab's own scroll position (Match always opens cleanly at its last position, starting at 0)
  useLayoutEffect(() => {
    window.scrollTo(0, scrollByTabRef.current[active] || 0);
  }, [active]);

  const Dot = ({ className = "" }) =>
    syncDot ? <span className={`w-2 h-2 rounded-full ${syncDot} ${className}`} aria-hidden="true" /> : null;

  return (
    <div className="min-h-full flex flex-col">
      {/* Desktop: top bar */}
      <header className="hidden md:flex sticky top-0 z-30 h-14 items-stretch justify-between px-6 bg-ink-950 border-b border-ink-700">
        <div className="flex items-center"><Logo className="text-2xl" /></div>
        <nav className="flex" aria-label="Main navigation">
          {PAGES.map(({ label, Icon }, i) => (
            <button
              key={label}
              onClick={() => switchTab(i)}
              aria-current={active === i ? "page" : undefined}
              className={`relative flex items-center gap-2 px-5 font-display font-semibold text-[15px] uppercase tracking-[0.12em] transition ${
                active === i ? "text-fg" : "text-ink-400 hover:text-fg"
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              {label}
              {active === i && <span className="absolute inset-x-3 bottom-0 h-[3px] bg-accent-text" aria-hidden="true" />}
              {label === "Account" && <Dot className="absolute top-3 right-2" />}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex-1 pb-tabbar">
        {/* Pages stay mounted so switching tabs never resets a running match */}
        <div hidden={active !== MATCH}>
          <Match onGoToTags={() => switchTab(TAGS)} onGoToSquad={() => switchTab(SQUAD)} />
        </div>
        <div hidden={active !== TAGS}><Tags onGoToSquad={() => switchTab(SQUAD)} /></div>
        <div hidden={active !== SQUAD}>
          <Squad visible={active === SQUAD} onGoToTags={() => switchTab(TAGS)} />
        </div>
        {active === ARCHIVE && <Archive />}
        {active === ACCOUNT && <Account auth={auth} sync={sync} />}
      </main>

      {/* Service worker offline-ready confirmation and update banner */}
      <SwBanner />

      {/* Mobile: thumb-reachable bottom tab bar */}
      <nav
        aria-label="Main navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 bg-ink-950 border-t border-ink-700"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {PAGES.map(({ label, Icon }, i) => (
          <button
            key={label}
            onClick={() => switchTab(i)}
            aria-current={active === i ? "page" : undefined}
            className={`relative min-w-0 flex flex-col items-center gap-1 pt-3 pb-2 font-display font-semibold text-xs tracking-[0.04em] min-[390px]:text-[13px] min-[390px]:tracking-[0.08em] uppercase ${
              active === i ? "text-fg" : "text-ink-400"
            }`}
          >
            {active === i && <span className="absolute top-0 inset-x-[30%] h-[3px] bg-accent-text" aria-hidden="true" />}
            <Icon className="w-6 h-6" />
            {label}
            {label === "Account" && <Dot className="absolute top-2 left-1/2 ml-2.5" />}
          </button>
        ))}
      </nav>
    </div>
  );
}

export default App;
