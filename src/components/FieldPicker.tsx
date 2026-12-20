import { useId, useMemo, useState } from "react";
import { OTHER_FAMILY, OTHER_SPECIALTY, familyByName, searchFamilies } from "../categories";

export type FieldValue = { field: string; specialty: string };

/** Choix d'une famille d'études (recherchable), d'une spécialité et d'un texte libre pour « Autre ». */
export default function FieldPicker({ value, onChange }: { value: FieldValue; onChange: (value: FieldValue) => void }) {
  const [query, setQuery] = useState("");
  const listId = useId();
  const matches = useMemo(() => searchFamilies(query), [query]);
  const family = familyByName(value.field);
  const legacy = value.field && !family; // anciennes valeurs (ex. « Santé »)
  const options = legacy ? [{ id: "legacy", name: value.field, specialties: [] }, ...matches] : matches;
  const needsFreeText = value.field === OTHER_FAMILY || value.specialty === OTHER_SPECIALTY;

  return (
    <fieldset className="field-picker">
      <legend>Domaine d’études</legend>
      <label className="field">
        <span>Rechercher une filière</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ex. droit, agronomie, infirmier…" aria-controls={listId} />
        <small aria-live="polite">{matches.length} famille{matches.length > 1 ? "s" : ""} correspondante{matches.length > 1 ? "s" : ""}</small>
      </label>
      <label className="field">
        <span>Grande famille</span>
        <select id={listId} value={value.field} required onChange={(e) => onChange({ field: e.target.value, specialty: "" })}>
          <option value="" disabled>Choisir une famille</option>
          {options.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
        </select>
      </label>
      {family && family.specialties.length > 0 && (
        <label className="field">
          <span>Spécialité ou filière</span>
          <select value={value.specialty} onChange={(e) => onChange({ field: value.field, specialty: e.target.value })}>
            <option value="">Je préciserai plus tard</option>
            {family.specialties.map((s) => <option key={s}>{s}</option>)}
            <option>{OTHER_SPECIALTY}</option>
          </select>
        </label>
      )}
      {needsFreeText && (
        <label className="field">
          <span>Ta filière</span>
          <input value={value.specialty === OTHER_SPECIALTY ? "" : value.specialty} onChange={(e) => onChange({ field: value.field, specialty: e.target.value })} maxLength={80} placeholder="Nom de ta filière" required />
        </label>
      )}
    </fieldset>
  );
}
