import { useRef, useState } from "react";
import type { TouchEvent } from "react";
import type { PageId } from "./types";
import { Sym } from "./ui";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

export type NavItem = { id: PageId; label: string; icon: string };

type Props = {
  page: PageId;
  allItems: NavItem[];
  homePageId?: PageId;
  frequencies: Record<string, number>;
  navOrder: "frequent" | "custom";
  pinnedIds: PageId[];
  unreadMessages: number;
  onNavigate: (page: PageId) => void;
  onLogout: () => void;
};

export default function MobileBottomNav({
  page,
  allItems,
  homePageId = "tableau-de-bord",
  frequencies,
  navOrder,
  pinnedIds,
  unreadMessages,
  onNavigate,
  onLogout,
}: Props) {
  const { language } = useLanguage();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const touchStartY = useRef<number | null>(null);

  const dashboardItem = allItems.find((i) => i.id === homePageId) ?? allItems[0] ?? {
    id: homePageId,
    label: "dashboard",
    icon: "dashboard",
  };

  // Slots 2, 3, 4: NEVER include homePageId (locked in slot 1)
  const others = allItems.filter((i) => i.id !== dashboardItem.id);
  let middleItems: NavItem[];
  if (navOrder === "custom" && pinnedIds.length > 0) {
    const customPicked = pinnedIds
      .filter((id) => id !== dashboardItem.id)
      .map((id) => others.find((i) => i.id === id))
      .filter((item): item is NavItem => Boolean(item));
    const fillers = others.filter((i) => !customPicked.some((p) => p.id === i.id));
    middleItems = [...customPicked, ...fillers].slice(0, 3);
  } else {
    middleItems = [...others]
      .sort((a, b) => (frequencies[b.id] ?? 0) - (frequencies[a.id] ?? 0))
      .slice(0, 3);
  }

  const barItems = [dashboardItem, ...middleItems];
  const barIds = new Set(barItems.map((i) => i.id));
  const drawerItems = allItems.filter((i) => !barIds.has(i.id));

  function handleTouchStart(e: TouchEvent) {
    touchStartY.current = e.touches[0]?.clientY ?? null;
  }
  function handleTouchEnd(e: TouchEvent) {
    if (touchStartY.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
    if (touchStartY.current - endY > 28) setDrawerOpen(true);
    touchStartY.current = null;
  }

  function handleSheetTouchStart(e: TouchEvent) {
    touchStartY.current = e.touches[0]?.clientY ?? null;
  }
  function handleSheetTouchEnd(e: TouchEvent) {
    if (touchStartY.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
    if (endY - touchStartY.current > 40) setDrawerOpen(false);
    touchStartY.current = null;
  }

  return (
    <>
      {drawerOpen && (
        <div
          className="mbn-backdrop"
          role="presentation"
          onClick={() => setDrawerOpen(false)}
        />
      )}
      {drawerOpen && (
        <section
          className="mbn-sheet"
          role="dialog"
          aria-modal="true"
          aria-label={language === "fr" ? "Toutes les pages" : "All pages"}
          onTouchStart={handleSheetTouchStart}
          onTouchEnd={handleSheetTouchEnd}
        >
          <button
            type="button"
            className="mbn-sheet-grab"
            onClick={() => setDrawerOpen(false)}
            aria-label={language === "fr" ? "Fermer le menu" : "Close menu"}
          >
            <i />
          </button>
          <div className="mbn-sheet-head">
            <strong>{language === "fr" ? "Autres sections" : "More sections"}</strong>
            <small>
              {navOrder === "custom"
                ? (language === "fr" ? "Barre personnalisée" : "Custom bar")
                : (language === "fr" ? "Adaptée à ton usage" : "Adapted to your usage")}
            </small>
          </div>
          <div className="mbn-sheet-grid">
            {drawerItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`mbn-sheet-item ${page === item.id ? "is-active" : ""}`}
                onClick={() => {
                  onNavigate(item.id);
                  setDrawerOpen(false);
                }}
              >
                <span className="mbn-sheet-icon">
                  <Sym>{item.icon}</Sym>
                  {item.id === "messages" && unreadMessages > 0 && (
                    <b className="mbn-badge">{unreadMessages}</b>
                  )}
                </span>
                <span>{t(item.label, language)}</span>
              </button>
            ))}
            <button
              type="button"
              className="mbn-sheet-item is-logout"
              onClick={() => {
                setDrawerOpen(false);
                onLogout();
              }}
            >
              <span className="mbn-sheet-icon">
                <Sym>logout</Sym>
              </span>
              <span>{t("logout", language)}</span>
            </button>
          </div>
        </section>
      )}
      <nav
        className="mbn-bar"
        aria-label={language === "fr" ? "Navigation rapide mobile" : "Mobile quick navigation"}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {barItems.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            className={`mbn-tab ${page === item.id ? "is-active" : ""}`}
            aria-current={page === item.id ? "page" : undefined}
            title={idx === 0 ? (language === "fr" ? "Tableau de bord (fixe)" : "Dashboard (pinned)") : t(item.label, language)}
            onClick={() => onNavigate(item.id)}
          >
            <span className="mbn-tab-icon">
              <Sym>{item.icon}</Sym>
              {item.id === "messages" && unreadMessages > 0 && (
                <b className="mbn-badge">{unreadMessages}</b>
              )}
            </span>
            <span className="mbn-tab-label">{t(item.label, language)}</span>
          </button>
        ))}
        <button
          type="button"
          className={`mbn-tab mbn-more ${drawerOpen ? "is-active" : ""}`}
          aria-expanded={drawerOpen}
          aria-label={language === "fr" ? "Afficher toutes les pages" : "Show all pages"}
          onClick={() => setDrawerOpen((v) => !v)}
        >
          <span className="mbn-tab-icon">
            <Sym>{drawerOpen ? "expand_more" : "expand_less"}</Sym>
          </span>
          <span className="mbn-tab-label">{language === "fr" ? "Plus" : "More"}</span>
        </button>
      </nav>
    </>
  );
}
