import { useState } from "react";
import { ensureDirectThread, prefsOf, statsFor, totalPoints } from "./accounts";
import type { Account, Shared } from "./accounts";
import type { PageId } from "./types";
import { Avatar, Btn, Modal, Sym, safeHttpUrl } from "./ui";
import { FAMILIES } from "./families";
import { useLanguage } from "./LanguageContext";
import { t } from "./i18n";

const roleLabel = (a: Account, language: "en" | "fr") => t(a.role === "student" ? "student" : a.role === "organization" ? "organization" : a.role === "superadmin" ? "superAdmin" : "admin", language);

export function ProfileCard({ person, shared, me, update, onNavigate, onClose }: { person: Account; shared: Shared; me: Account; update: (fn: (s: Shared) => Shared) => void; onNavigate: (p: PageId, ctx?: string) => void; onClose: () => void }) {
  const { language } = useLanguage();
  const tr = (key: string) => t(key, language);
  const fieldLabel = (field: string) => {
    const index = FAMILIES.indexOf(field);
    return index < 0 ? field : tr(`authFieldOption${index}`);
  };
  const prefs = prefsOf(person);
  const self = person.id === me.id;
  const points = person.role === "student" ? totalPoints(statsFor(shared, person)) : null;
  function write() {
    const r = ensureDirectThread(shared, me.id, person.id);
    const created = r.shared !== shared ? r.shared.threads[0] : undefined;
    if (created) {
      update((s) => {
        const exists = s.threads.some((t) => t.kind === "direct" && t.memberIds.length === 2 && t.memberIds.includes(me.id) && t.memberIds.includes(person.id));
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
        <h3>{person.name}</h3><p className="muted">{roleLabel(person, language)}</p>
        <dl className="detail-list">
          {person.student && <><dt>{tr("peopleField")}</dt><dd>{fieldLabel(person.student.field)}{person.student.specialty ? ` · ${person.student.specialty}` : ""}</dd><dt>{tr("peopleInstitution")}</dt><dd>{person.student.university}</dd></>}
          {person.org && <><dt>{tr("organization")}</dt><dd>{person.org.type} · {person.org.country}</dd><dt>{tr("peopleWebsite")}</dt><dd>{safeHttpUrl(person.org.website) ? <a href={safeHttpUrl(person.org.website)} target="_blank" rel="noreferrer">{person.org.website} ↗</a> : (person.org.website || "—")}</dd></>}
          {points !== null && <><dt>{tr("peoplePoints")}</dt><dd>{points}</dd></>}
          {(prefs.showEmail || self) && <><dt>{tr("peopleEmail")}</dt><dd>{person.email}</dd></>}
          {(prefs.showPhone || self) && person.phone && <><dt>{tr("peoplePhone")}</dt><dd>{person.phone}</dd></>}
          {person.bio && <><dt>{tr("peopleAbout")}</dt><dd>{person.bio}</dd></>}
        </dl>
        {!self && <Btn onClick={write}>{tr("peopleWrite")}</Btn>}
        {self && <Btn kind="secondary" onClick={() => { onClose(); onNavigate(me.role === "organization" ? "organisation-profil" : me.role === "student" ? "parametres" : "admin-parametres"); }}>{tr("peopleEditProfile")}</Btn>}
      </div>
    </Modal>
  );
}

// Barre de recherche de personnes (nom ou e-mail public) : ouvre une fiche de profil.
export default function PeopleSearch({ me, shared, update, onNavigate }: { me: Account; shared: Shared; update: (fn: (s: Shared) => Shared) => void; onNavigate: (p: PageId, ctx?: string) => void }) {
  const { language } = useLanguage();
  const tr = (key: string) => t(key, language);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState("");
  const results = q.trim().length >= 2
    ? shared.accounts.filter((a) => a.status === "Actif" && prefsOf(a).profileVisible && (a.name.toLowerCase().includes(q.toLowerCase()) || (prefsOf(a).showEmail && a.email.toLowerCase().includes(q.toLowerCase())))).slice(0, 7) : [];
  const person = shared.accounts.find((a) => a.id === open);
  return (
    <div className="people-search">
      <label className="search-field"><Sym>search</Sym><input type="search" placeholder={tr("peopleSearchPlaceholder")} aria-label={tr("peopleSearchPlaceholder")} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {results.length > 0 && <div className="people-results" role="listbox">{results.map((a) => <button type="button" key={a.id} onClick={() => { setOpen(a.id); setQ(""); }}><Avatar name={a.name} photo={a.photo} size={32} /><span><strong>{a.name}</strong><small>{roleLabel(a, language)}</small></span></button>)}</div>}
      {q.trim().length >= 2 && results.length === 0 && <div className="people-results"><p className="muted small">{tr("peopleNoResults")}</p></div>}
      {person && <ProfileCard person={person} shared={shared} me={me} update={update} onNavigate={onNavigate} onClose={() => setOpen("")} />}
    </div>
  );
}
