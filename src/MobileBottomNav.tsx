import { useCallback, useEffect, useRef, useState } from "react";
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
  onLogout?: () => void;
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
}: Props) {
  const { language } = useLanguage();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);

  const dashboardItem = allItems.find((i) => i.id === homePageId) ?? allItems[0] ?? {
    id: homePageId,
    label: "dashboard",
    icon: "dashboard",
  };

  const others = allItems.filter((i) => i.id !== dashboardItem.id);
  let orderedOthers: NavItem[];
  if (navOrder === "frequent") {
    orderedOthers = [...others].sort((a, b) => (frequencies[b.id] ?? 0) - (frequencies[a.id] ?? 0));
  } else if (pinnedIds.length > 0) {
    const customPicked = pinnedIds
      .filter((id) => id !== dashboardItem.id)
      .map((id) => others.find((i) => i.id === id))
      .filter((item): item is NavItem => Boolean(item));
    const rest = others.filter((i) => !customPicked.some((p) => p.id === i.id));
    orderedOthers = [...customPicked, ...rest];
  } else {
    orderedOthers = others;
  }

  const orderedItems = [dashboardItem, ...orderedOthers];

  const syncScrollCues = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 8);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const activeBtn = el.querySelector<HTMLElement>(".mbn-tab.is-active");
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
    const timer = window.setTimeout(syncScrollCues, 180);
    return () => window.clearTimeout(timer);
  }, [page, syncScrollCues]);

  useEffect(() => {
    syncScrollCues();
    window.addEventListener("resize", syncScrollCues);
    return () => window.removeEventListener("resize", syncScrollCues);
  }, [orderedItems.length, syncScrollCues]);

  function nudge(direction: -1 | 1) {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(160, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  }

  return (
    <nav
      className="mbn-bar"
      aria-label={language === "fr" ? "Navigation rapide mobile" : "Mobile quick navigation"}
    >
      {canLeft && (
        <button
          type="button"
          className="mbn-arrow is-left"
          aria-label={language === "fr" ? "Pages précédentes" : "Previous pages"}
          onClick={() => nudge(-1)}
        >
          <Sym>chevron_left</Sym>
        </button>
      )}
      <div ref={scrollRef} className="mbn-scroll" onScroll={syncScrollCues}>
        {orderedItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mbn-tab ${page === item.id ? "is-active" : ""}`}
            aria-current={page === item.id ? "page" : undefined}
            title={t(item.label, language)}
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
      </div>
      {canRight && (
        <button
          type="button"
          className="mbn-arrow is-right"
          aria-label={language === "fr" ? "Voir les autres pages" : "More pages"}
          onClick={() => nudge(1)}
        >
          <Sym>chevron_right</Sym>
        </button>
      )}
    </nav>
  );
}
