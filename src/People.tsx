import { useState } from "react";
import { ensureDirectThread, prefsOf, statsFor, totalPoints } from "./accounts";
import type { Account, Shared } from "./accounts";
import type { PageId } from "./types";
import { Avatar, Btn, Modal, Sym } from "./ui";

const roleLabel = (a: Account) => (a.role === "student" ? "Étudiant" : a.role === "organization" ? "Organisation" : a.role === "superadmin" ? "Super administrateur" : "Administrateur");

export function ProfileCard({ person, shared, me, update, onNavigate, onClose }: { person: Account; shared: Shared; me: Account; update: (fn: (s: Shared) => Shared) => void; onNavigate: (p: PageId, ctx?: string) => void; onClose: () => void }) {
  const prefs = prefsOf(person);
  const self = person.id === me.id;
  const points = person.role === "student" ? totalPoints(statsFor(shared, person)) : null;
  function write() {
    let id = "";
    update((s) => { const r = ensureDirectThread(s, me.id, person.id); id = r.threadId; return r.shared; });
    window.setTimeout(() => { onClose(); onNavigate("messages", id); }, 0);
  }
  return (
    <Modal title="Profil" onClose={onClose}>
      <div className="profile-card">
        <Avatar name={person.name} photo={person.photo} size={84} />
        <h3>{person.name}</h3><p className="muted">{roleLabel(person)}</p>
        <dl className="detail-list">
          {person.student && <><dt>Domaine</dt><dd>{person.student.field}{person.student.specialty ? ` · ${person.student.specialty}` : ""}</dd><dt>Établissement</dt><dd>{person.student.university}</dd></>}
          {person.org && <><dt>Organisation</dt><dd>{person.org.type} · {person.org.country}</dd><dt>Site</dt><dd>{person.org.website}</dd></>}
          {points !== null && <><dt>Points</dt><dd>{points}</dd></>}
          {(prefs.showEmail || self) && <><dt>E-mail</dt><dd>{person.email}</dd></>}
          {(prefs.showPhone || self) && person.phone && <><dt>Téléphone</dt><dd>{person.phone}</dd></>}
          {person.bio && <><dt>À propos</dt><dd>{person.bio}</dd></>}
        </dl>
        {!self && <Btn onClick={write}>Écrire</Btn>}
        {self && <Btn kind="secondary" onClick={() => { onClose(); onNavigate("parametres"); }}>Modifier mon profil</Btn>}
      </div>
    </Modal>
  );
}

// Barre de recherche de personnes (nom ou e-mail public) : ouvre une fiche de profil.
export default function PeopleSearch({ me, shared, update, onNavigate }: { me: Account; shared: Shared; update: (fn: (s: Shared) => Shared) => void; onNavigate: (p: PageId, ctx?: string) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState("");
  const results = q.trim().length >= 2
    ? shared.accounts.filter((a) => a.status === "Actif" && prefsOf(a).profileVisible && (a.name.toLowerCase().includes(q.toLowerCase()) || (prefsOf(a).showEmail && a.email.toLowerCase().includes(q.toLowerCase())))).slice(0, 7) : [];
  const person = shared.accounts.find((a) => a.id === open);
  return (
    <div className="people-search">
      <label className="search-field"><Sym>search</Sym><input type="search" placeholder="Rechercher une personne" aria-label="Rechercher une personne" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {results.length > 0 && <div className="people-results" role="listbox">{results.map((a) => <button type="button" key={a.id} onClick={() => { setOpen(a.id); setQ(""); }}><Avatar name={a.name} photo={a.photo} size={32} /><span><strong>{a.name}</strong><small>{roleLabel(a)}</small></span></button>)}</div>}
      {q.trim().length >= 2 && results.length === 0 && <div className="people-results"><p className="muted small">Aucune personne trouvée.</p></div>}
      {person && <ProfileCard person={person} shared={shared} me={me} update={update} onNavigate={onNavigate} onClose={() => setOpen("")} />}
    </div>
  );
}
