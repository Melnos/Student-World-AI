import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ensureDirectThread, prefsOf, statsFor, totalPoints } from "./accounts";
import type { Account, Shared } from "./accounts";
import type { PageId } from "./types";
import { Avatar, Badge, Btn, Modal, Sym, dateLabel, safeHttpUrl } from "./ui";
import { FAMILIES } from "./families";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

const roleLabel = (a: Account, language: "en" | "fr") => t(a.role === "student" ? "student" : a.role === "organization" ? "organization" : a.role === "superadmin" ? "superAdmin" : "admin", language);

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstName: fullName.trim(), lastName: "" };
  return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") };
}

function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

function CopyValue({ value, copyLabel, copiedLabel }: { value: string; copyLabel: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  function handleCopy() {
    if (!value) return;
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }).catch(() => undefined);
  }
  return (
    <button type="button" className="detail-copy-btn" onClick={(e) => { e.stopPropagation(); handleCopy(); }} title={copied ? copiedLabel : copyLabel} aria-label={copied ? copiedLabel : copyLabel}>
      <Sym>{copied ? "check" : "content_copy"}</Sym>
    </button>
  );
}

export function ProfileCard({ person, shared, me, update, onNavigate, onClose }: { person: Account; shared: Shared; me: Account; update: (fn: (s: Shared) => Shared) => void; onNavigate: (p: PageId, ctx?: string) => void; onClose: () => void }) {
  const { language } = useLanguage();
  const tr = (key: string) => t(key, language);
  const fieldLabel = (field: string) => {
    const index = FAMILIES.indexOf(field);
    return index < 0 ? field : tr(`authFieldOption${index}`);
  };
  const self = person.id === me.id;
  const isAdminViewer = me.role === "admin" || me.role === "superadmin";
  const targetPrefs = prefsOf(person);
  const canSeeEmail = self || isAdminViewer || targetPrefs.showEmail || person.role === "organization";
  const canSeePhone = self || isAdminViewer || targetPrefs.showPhone || person.role === "organization";
  const points = person.role === "student" ? totalPoints(statsFor(shared, person)) : null;
  const phoneDisplay = person.phone?.trim() || "";
  const orgContactDisplay = person.org?.contact?.trim() || "";
  const primaryNumber = canSeePhone ? (phoneDisplay || orgContactDisplay) : "";
  const { firstName, lastName } = splitName(person.name);

  function write() {
    const r = ensureDirectThread(shared, me.id, person.id);
    const created = r.shared !== shared ? r.shared.threads[0] : undefined;
    if (created) {
      update((s) => {
        const exists = s.threads.some((th) => th.kind === "direct" && th.memberIds.length === 2 && th.memberIds.includes(me.id) && th.memberIds.includes(person.id));
        return exists ? s : { ...s, threads: [created, ...s.threads] };
      });
    }
    onClose();
    onNavigate("messages", r.threadId);
  }

  return (
    <Modal title={tr("profile")} onClose={onClose}>
      <div className="profile-card">
        <Avatar name={person.name} photo={person.photo} size={84} />
        <h3>{person.name}</h3>
        <div className="profile-badges">
          <Badge tone="neutral">{roleLabel(person, language)}</Badge>
          <Badge tone={person.status === "Actif" ? "ok" : "bad"}>{person.status}</Badge>
          <Badge tone={person.emailVerified ? "ok" : "warn"}>
            {person.emailVerified ? tr("peopleVerified") : tr("peopleNotVerified")}
          </Badge>
          {person.phoneVerified && (
            <Badge tone="ok">{language === "fr" ? "SMS vérifié" : "SMS verified"}</Badge>
          )}
        </div>

        <dl className="detail-list">
          <dt>{tr("peopleId")}</dt>
          <dd className="detail-value-row">
            <code className="detail-id-code">{person.id}</code>
            <CopyValue value={person.id} copyLabel={tr("peopleCopy")} copiedLabel={tr("peopleCopied")} />
          </dd>

          <dt>{tr("peopleFirstName")}</dt>
          <dd>{firstName || tr("peopleNotProvided")}</dd>

          <dt>{tr("peopleLastName")}</dt>
          <dd>{lastName || tr("peopleNotProvided")}</dd>

          <dt>{tr("peopleFullName")}</dt>
          <dd>{person.name}</dd>

          <dt>{tr("peopleRole")}</dt>
          <dd>{roleLabel(person, language)}</dd>

          <dt>{tr("peopleEmail")}</dt>
          <dd className="detail-value-row">
            {canSeeEmail ? (
              <>
                <a href={`mailto:${person.email}`}>{person.email}</a>
                <CopyValue value={person.email} copyLabel={tr("peopleCopy")} copiedLabel={tr("peopleCopied")} />
              </>
            ) : (
              <span className="muted">{language === "fr" ? "Masqué (confidentialité)" : "Hidden (private)"}</span>
            )}
          </dd>

          <dt>{tr("peoplePhone")}</dt>
          <dd className="detail-value-row">
            {canSeePhone ? (
              <>
                <span>{primaryNumber || tr("peopleNotProvided")}</span>
                {primaryNumber && <CopyValue value={primaryNumber} copyLabel={tr("peopleCopy")} copiedLabel={tr("peopleCopied")} />}
              </>
            ) : (
              <span className="muted">{language === "fr" ? "Masqué (confidentialité)" : "Hidden (private)"}</span>
            )}
          </dd>

          {person.student && (
            <>
              <dt>{tr("peopleField")}</dt>
              <dd>{fieldLabel(person.student.field)}</dd>
              <dt>{tr("peopleSpecialty")}</dt>
              <dd>{person.student.specialty?.trim() || tr("peopleNotProvided")}</dd>
              <dt>{tr("peopleInstitution")}</dt>
              <dd>{person.student.university?.trim() || tr("peopleNotProvided")}</dd>
            </>
          )}

          {person.org && (
            <>
              <dt>{tr("organization")}</dt>
              <dd>{[person.org.type, person.org.country].filter(Boolean).join(" · ") || "—"}</dd>
              <dt>{tr("peopleVerification")}</dt>
              <dd>{person.org.verification}</dd>
              {orgContactDisplay && orgContactDisplay !== phoneDisplay && canSeePhone && (
                <>
                  <dt>{tr("peopleOrgContact")}</dt>
                  <dd className="detail-value-row">
                    <span>{orgContactDisplay}</span>
                    <CopyValue value={orgContactDisplay} copyLabel={tr("peopleCopy")} copiedLabel={tr("peopleCopied")} />
                  </dd>
                </>
              )}
              <dt>{tr("peopleWebsite")}</dt>
              <dd>
                {safeHttpUrl(person.org.website)
                  ? <a href={safeHttpUrl(person.org.website)} target="_blank" rel="noreferrer">{person.org.website} ↗</a>
                  : (person.org.website?.trim() || tr("peopleNotProvided"))}
              </dd>
              {person.org.description?.trim() && (
                <>
                  <dt>{tr("peopleAbout")}</dt>
                  <dd>{person.org.description}</dd>
                </>
              )}
            </>
          )}

          {points !== null && (
            <>
              <dt>{tr("peoplePoints")}</dt>
              <dd>{points}</dd>
            </>
          )}

          <dt>{tr("peopleMemberSince")}</dt>
          <dd>{dateLabel(person.createdAt, language)}</dd>

          {person.bio?.trim() && (
            <>
              <dt>{tr("peopleAbout")}</dt>
              <dd>{person.bio}</dd>
            </>
          )}
        </dl>

        <div className="profile-card-actions">
          {!self && <Btn onClick={write}>{tr("peopleWrite")}</Btn>}
          {self && (
            <Btn kind="secondary" onClick={() => { onClose(); onNavigate(me.role === "organization" ? "organisation-profil" : me.role === "student" ? "parametres" : "admin-parametres"); }}>
              {tr("peopleEditProfile")}
            </Btn>
          )}
        </div>
      </div>
    </Modal>
  );
}

// Barre de recherche en avant-plan respectant la confidentialité (masque e-mail/téléphone privés et évite l'exposition libre sans recherche).
export default function PeopleSearch({ me, shared, update, onNavigate }: { me: Account; shared: Shared; update: (fn: (s: Shared) => Shared) => void; onNavigate: (p: PageId, ctx?: string) => void }) {
  const { language } = useLanguage();
  const tr = (key: string) => t(key, language);
  const [q, setQ] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [openId, setOpenId] = useState("");
  const overlayInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!panelOpen) return;
    const tId = window.setTimeout(() => overlayInputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !openId) setPanelOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(tId);
      document.removeEventListener("keydown", onKey);
    };
  }, [panelOpen, openId]);

  const fieldLabel = (field: string) => {
    const index = FAMILIES.indexOf(field);
    return index < 0 ? field : tr(`authFieldOption${index}`);
  };

  const query = normalizeSearch(q);
  const isAdminViewer = me.role === "admin" || me.role === "superadmin";
  const visibleAccounts = shared.accounts.filter((a) => {
    if (a.id === me.id) return true;
    if (!isAdminViewer && a.status !== "Actif") return false;
    if (!isAdminViewer && prefsOf(a).profileVisible === false) return false;
    return true;
  });

  const results = query.length > 0
    ? visibleAccounts.filter((a) => {
        const self = a.id === me.id;
        const p = prefsOf(a);
        const allowEmail = self || isAdminViewer || p.showEmail || a.role === "organization";
        const allowPhone = self || isAdminViewer || p.showPhone || a.role === "organization";
        const terms = query.split(/\s+/).filter(Boolean);
        const haystack = normalizeSearch([
          a.name,
          allowEmail ? a.email : "",
          a.id,
          allowPhone ? (a.phone ?? "") : "",
          a.bio ?? "",
          roleLabel(a, language),
          a.student?.university ?? "",
          a.student?.field ? fieldLabel(a.student.field) : "",
          a.student?.specialty ?? "",
          a.org?.type ?? "",
          a.org?.country ?? "",
          allowPhone ? (a.org?.contact ?? "") : "",
          a.org?.website ?? "",
        ].join(" "));
        return terms.every((term) => haystack.includes(term));
      }).slice(0, 20)
    : [];

  const person = shared.accounts.find((a) => a.id === openId);

  function startDirectMessage(target: Account) {
    const r = ensureDirectThread(shared, me.id, target.id);
    const created = r.shared !== shared ? r.shared.threads[0] : undefined;
    if (created) {
      update((s) => {
        const exists = s.threads.some((th) => th.kind === "direct" && th.memberIds.length === 2 && th.memberIds.includes(me.id) && th.memberIds.includes(target.id));
        return exists ? s : { ...s, threads: [created, ...s.threads] };
      });
    }
    setPanelOpen(false);
    setOpenId("");
    setQ("");
    onNavigate("messages", r.threadId);
  }

  const overlay = panelOpen ? (
    <div
      className="people-overlay-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setPanelOpen(false);
      }}
    >
      <section className="people-overlay-panel" role="dialog" aria-modal="true" aria-label={tr("peopleDirectoryTitle")}>
        <div className="people-overlay-head">
          <h2>{tr("peopleDirectoryTitle")}</h2>
          <button type="button" className="icon-button" aria-label={language === "fr" ? "Fermer" : "Close"} onClick={() => setPanelOpen(false)}>×</button>
        </div>

        <label className="search-field people-overlay-input">
          <Sym>search</Sym>
          <input
            ref={overlayInputRef}
            type="search"
            placeholder={tr("peopleSearchPlaceholder")}
            aria-label={tr("peopleSearchPlaceholder")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button type="button" className="people-clear-btn" aria-label={language === "fr" ? "Effacer" : "Clear"} onClick={() => { setQ(""); overlayInputRef.current?.focus(); }}>
              <Sym>close</Sym>
            </button>
          )}
        </label>

        <div className="people-overlay-meta">
          <span>
            {query.length === 0
              ? (language === "fr" ? "Saisis un nom, un domaine ou un identifiant" : "Type a name, field, or ID to search")
              : `${results.length} ${language === "fr" ? (results.length > 1 ? "résultats" : "résultat") : (results.length > 1 ? "results" : "result")}`}
          </span>
        </div>

        <div className="people-overlay-list" role="listbox">
          {query.length === 0 ? (
            <div className="people-privacy-prompt">
              <Sym>shield</Sym>
              <strong>{language === "fr" ? "Annuaire respectant la vie privée" : "Privacy-first member search"}</strong>
              <p className="muted small">
                {language === "fr"
                  ? "Les profils complets ne sont pas affichés librement sans recherche. Tape un nom, une université ou un identifiant ci-dessus."
                  : "Member profiles are hidden until you search by name, school, or ID."}
              </p>
            </div>
          ) : results.length === 0 ? (
            <p className="muted" style={{ textAlign: "center", padding: "20px 8px", margin: 0 }}>{tr("peopleNoResults")}</p>
          ) : (
            results.map((a) => {
              const { firstName, lastName } = splitName(a.name);
              const self = a.id === me.id;
              const p = prefsOf(a);
              const canSeeEmail = self || isAdminViewer || p.showEmail || a.role === "organization";
              const canSeePhone = self || isAdminViewer || p.showPhone || a.role === "organization";
              const num = canSeePhone ? (a.phone?.trim() || a.org?.contact?.trim() || "") : "";
              const pts = a.role === "student" ? totalPoints(statsFor(shared, a)) : null;
              return (
                <article className="people-overlay-card" key={a.id}>
                  <div className="people-overlay-card-top" onClick={() => { setOpenId(a.id); }}>
                    <Avatar name={a.name} photo={a.photo} size={46} />
                    <div className="people-overlay-card-title">
                      <strong>{a.name}</strong>
                      <div className="profile-badges" style={{ justifyContent: "flex-start", marginBottom: 0 }}>
                        <Badge tone="neutral">{roleLabel(a, language)}</Badge>
                        {a.phoneVerified && <Badge tone="ok">{language === "fr" ? "SMS vérifié" : "SMS verified"}</Badge>}
                      </div>
                    </div>
                  </div>

                  <dl className="detail-list people-overlay-details">
                    <dt>{tr("peopleId")}</dt>
                    <dd className="detail-value-row">
                      <code className="detail-id-code">{a.id}</code>
                      <CopyValue value={a.id} copyLabel={tr("peopleCopy")} copiedLabel={tr("peopleCopied")} />
                    </dd>

                    <dt>{tr("peopleFirstName")}</dt>
                    <dd>{firstName || tr("peopleNotProvided")}</dd>

                    <dt>{tr("peopleLastName")}</dt>
                    <dd>{lastName || tr("peopleNotProvided")}</dd>

                    {canSeeEmail && (
                      <>
                        <dt>{tr("peopleEmail")}</dt>
                        <dd className="detail-value-row">
                          <a href={`mailto:${a.email}`}>{a.email}</a>
                          <CopyValue value={a.email} copyLabel={tr("peopleCopy")} copiedLabel={tr("peopleCopied")} />
                        </dd>
                      </>
                    )}

                    {canSeePhone && (
                      <>
                        <dt>{tr("peoplePhone")}</dt>
                        <dd className="detail-value-row">
                          <span>{num || tr("peopleNotProvided")}</span>
                          {num && <CopyValue value={num} copyLabel={tr("peopleCopy")} copiedLabel={tr("peopleCopied")} />}
                        </dd>
                      </>
                    )}

                    {a.student && (
                      <>
                        <dt>{tr("peopleInstitution")}</dt>
                        <dd>{a.student.university?.trim() || tr("peopleNotProvided")}</dd>
                        <dt>{tr("peopleField")}</dt>
                        <dd>{fieldLabel(a.student.field)}{a.student.specialty ? ` · ${a.student.specialty}` : ""}</dd>
                      </>
                    )}

                    {a.org && (
                      <>
                        <dt>{tr("organization")}</dt>
                        <dd>{[a.org.type, a.org.country].filter(Boolean).join(" · ") || "—"} ({a.org.verification})</dd>
                        {a.org.website?.trim() && (
                          <>
                            <dt>{tr("peopleWebsite")}</dt>
                            <dd>{safeHttpUrl(a.org.website) ? <a href={safeHttpUrl(a.org.website)} target="_blank" rel="noreferrer">{a.org.website} ↗</a> : a.org.website}</dd>
                          </>
                        )}
                      </>
                    )}

                    {pts !== null && (
                      <>
                        <dt>{tr("peoplePoints")}</dt>
                        <dd>{pts}</dd>
                      </>
                    )}
                  </dl>

                  <div className="people-overlay-actions">
                    <Btn kind="secondary" onClick={() => setOpenId(a.id)}>{tr("peopleViewProfile")}</Btn>
                    {!self && <Btn onClick={() => startDirectMessage(a)}>{tr("peopleWrite")}</Btn>}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  ) : null;

  return (
    <div className="people-search">
      <label className="search-field" onClick={() => setPanelOpen(true)}>
        <Sym>search</Sym>
        <input
          type="search"
          placeholder={tr("peopleSearchPlaceholder")}
          aria-label={tr("peopleSearchPlaceholder")}
          value={q}
          onFocus={() => setPanelOpen(true)}
          onChange={(e) => { setQ(e.target.value); setPanelOpen(true); }}
        />
      </label>
      {overlay && (typeof document !== "undefined" ? createPortal(overlay, document.body) : overlay)}
      {person && <ProfileCard person={person} shared={shared} me={me} update={update} onNavigate={onNavigate} onClose={() => setOpenId("")} />}
    </div>
  );
}
