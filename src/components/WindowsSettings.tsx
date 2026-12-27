import React, { useState } from "react";
import { Sym } from "../ui";

type SettingsSection =
  | "compte"
  | "apparence"
  | "notifications"
  | "confidentialite"
  | "stockage"
  | "aide";

export type SettingsUser = {
  name: string;
  email: string;
  phone?: string;
  domain?: string;
  avatar?: string;
  totalPoints?: number;
  availablePoints?: number;
};

export function WindowsSettings({
  user,
  onUpdateUser,
}: {
  user: SettingsUser;
  onUpdateUser: (patch: Partial<SettingsUser>) => void;
}) {
  const [section, setSection] = useState<SettingsSection>("compte");
  const [dragging, setDragging] = useState(false);

  const handleDropAvatar = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => onUpdateUser({ avatar: String(reader.result) });
    reader.readAsDataURL(file);
  };

  const navItems: { id: SettingsSection; label: string; icon: string }[] = [
    { id: "compte", label: "Compte & Profil", icon: "person" },
    { id: "apparence", label: "Apparence & Animations", icon: "auto_awesome" },
    { id: "notifications", label: "Notifications & Entraide", icon: "notifications" },
    { id: "confidentialite", label: "Confidentialité & Sécurité", icon: "lock" },
    { id: "stockage", label: "Stockage & Compression", icon: "compress" },
    { id: "aide", label: "Points & Avantages", icon: "workspace_premium" },
  ];

  return (
    <div className="win-settings">
      <aside className="win-settings-nav">
        <div className="win-settings-user">
          <div className="win-avatar-sm">
            {user.avatar ? (
              <img src={user.avatar} alt={user.name} referrerPolicy="no-referrer" />
            ) : (
              (user.name || "SW").slice(0, 2).toUpperCase()
            )}
          </div>
          <div>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
        </div>
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`win-nav-item ${section === item.id ? "active" : ""}`}
            onClick={() => setSection(item.id)}
          >
            <span><Sym>{item.icon}</Sym></span>
            <span>{item.label}</span>
          </button>
        ))}
      </aside>

      <main className="win-settings-panel">
        {section === "compte" && (
          <div className="win-card">
            <h3>Compte & Informations personnelles</h3>
            <div
              className={`avatar-dropzone ${dragging ? "dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDropAvatar}
            >
              {user.avatar ? (
                <img src={user.avatar} alt="Avatar" referrerPolicy="no-referrer" />
              ) : (
                <span>Glisse-dépose ta photo de profil ici</span>
              )}
            </div>
            <div className="win-form-grid">
              <label>
                Nom complet
                <input
                  value={user.name}
                  onChange={(e) => onUpdateUser({ name: e.target.value })}
                />
              </label>
              <label>
                Gmail / Email
                <input
                  type="email"
                  value={user.email}
                  onChange={(e) => onUpdateUser({ email: e.target.value })}
                />
              </label>
              <label>
                Téléphone
                <input
                  value={user.phone || ""}
                  onChange={(e) => onUpdateUser({ phone: e.target.value })}
                />
              </label>
              <label>
                Domaine / Filière
                <input
                  value={user.domain || ""}
                  onChange={(e) => onUpdateUser({ domain: e.target.value })}
                />
              </label>
            </div>
          </div>
        )}

        {section === "stockage" && (
          <div className="win-card">
            <h3>Stockage & Compression</h3>
            <label className="win-toggle">
              <input type="checkbox" defaultChecked />
              <span>
                Compresser automatiquement les fichiers déposés dans l'espace de
                travail (Gzip)
              </span>
            </label>
          </div>
        )}

        {section === "apparence" && (
          <div className="win-card">
            <h3>Apparence & Animations</h3>
            <label className="win-toggle">
              <input type="checkbox" defaultChecked />
              <span>Activer les animations fluides sur tout l'espace</span>
            </label>
          </div>
        )}

        {section === "notifications" && (
          <div className="win-card">
            <h3>Notifications & Entraide</h3>
            <label className="win-toggle">
              <input type="checkbox" defaultChecked />
              <span>
                Alertes prioritaires pour les demandes d'entraide de mon domaine
              </span>
            </label>
          </div>
        )}

        {section === "confidentialite" && (
          <div className="win-card">
            <h3>Confidentialité & Sécurité</h3>
            <label className="win-toggle">
              <input type="checkbox" defaultChecked />
              <span>Rendre mon profil visible dans la recherche de membres</span>
            </label>
          </div>
        )}

        {section === "aide" && (
          <div className="win-card">
            <h3>Points & Conversion</h3>
            <p>
              <strong>Points totaux cumulés :</strong> {user.totalPoints ?? 0} pts
              (reste affiché sur ton profil)
            </p>
            <p>
              <strong>Points disponibles :</strong> {user.availablePoints ?? 0} pts
            </p>
            <button type="button" className="btn-primary" disabled>
              Convertir en Premium (bientôt disponible)
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
