import { useEffect, useState } from "react";
import type { AppData, PageId } from "./types";
import { Sym } from "./ui";
import {
  CORE_LANGUAGES,
  DAILY_LESSON_COUNT,
  getDailyLessons,
  loadLangState,
  saveLangState,
  todayKey,
  type LangCode,
  type LangState,
} from "./languageCurriculum";

export default function LangueHub({
  ownerId,
  data,
  updateData,
  navigate,
}: {
  ownerId?: string;
  data: AppData;
  updateData: (update: (current: AppData) => AppData) => void;
  navigate: (page: PageId, contextId?: string) => void;
}) {
  const uid = ownerId ?? "anon";
  const [state, setState] = useState<LangState>(() => loadLangState(uid));

  useEffect(() => {
    setState(loadLangState(uid));
  }, [uid]);

  const lang = CORE_LANGUAGES.find((l) => l.code === state.selectedLang) ?? CORE_LANGUAGES[0]!;
  const today = todayKey();
  const dailyLessons = getDailyLessons(lang.code, today);
  const dailyDoneCount = dailyLessons.filter((l) => state.completedLessonIds.includes(l.id)).length;

  const updateState = (fn: (s: LangState) => LangState) => {
    setState((curr) => {
      const next = fn(curr);
      saveLangState(uid, next);
      return next;
    });
  };

  const selectLanguage = (code: LangCode) => {
    updateState((s) => ({ ...s, selectedLang: code }));
    updateData((prev) => ({
      ...prev,
      languageLearning: { ...prev.languageLearning, targetLanguage: code },
    }));
  };

  const startLesson = (lessonId: string) => {
    updateState((s) => ({ ...s, activeLessonId: lessonId, selectedLang: lang.code }));
    updateData((prev) => ({
      ...prev,
      languageLearning: { ...prev.languageLearning, targetLanguage: lang.code },
    }));
    navigate("lecon-langue", lessonId);
  };

  const units = Array.from(new Set(lang.lessons.map((l) => l.unit))).map((unitNum) => ({
    num: unitNum,
    title: lang.lessons.find((l) => l.unit === unitNum)?.unitTitle ?? `Unité ${unitNum}`,
    lessons: lang.lessons.filter((l) => l.unit === unitNum),
  }));

  const completedCountInLang = lang.lessons.filter((l) => state.completedLessonIds.includes(l.id)).length;
  const pct = Math.round((completedCountInLang / Math.max(1, lang.lessons.length)) * 100);
  const nextDaily = dailyLessons.find((l) => !state.completedLessonIds.includes(l.id)) ?? dailyLessons[0]!;

  return (
    <div className="duo-hub">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Student World AI · Langues</p>
          <h1>Parcours de langues</h1>
          <p className="page-description">
            {DAILY_LESSON_COUNT} leçons progressives chaque jour : commence par les bases et débloque la suite étape par étape.
          </p>
        </div>
      </div>

      <section className="duo-stats-strip" aria-label="Tes statistiques de langues">
        <div className="duo-stat">
          <Sym>local_fire_department</Sym>
          <div>
            <strong className="tabular-nums">{state.streak} j</strong>
            <small>Série active</small>
          </div>
        </div>
        <div className="duo-stat">
          <Sym>bolt</Sym>
          <div>
            <strong className="tabular-nums">{state.xp} XP</strong>
            <small>Points gagnés</small>
          </div>
        </div>
        <div className="duo-stat">
          <Sym>favorite</Sym>
          <div>
            <strong className="tabular-nums">{state.hearts}/5</strong>
            <small>Vies restantes</small>
          </div>
        </div>
        <div className="duo-stat">
          <Sym>today</Sym>
          <div>
            <strong className="tabular-nums">{dailyDoneCount}/{DAILY_LESSON_COUNT}</strong>
            <small>Leçons du jour</small>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="section-title-row">
          <div>
            <p className="eyebrow">6 langues essentielles</p>
            <h2>Choisis ta langue d’entraînement</h2>
          </div>
        </div>
        <div className="duo-lang-tabs" role="tablist" aria-label="Langues disponibles">
          {CORE_LANGUAGES.map((l) => {
            const done = l.lessons.filter((ls) => state.completedLessonIds.includes(ls.id)).length;
            const active = l.code === lang.code;
            return (
              <button
                key={l.code}
                type="button"
                role="tab"
                aria-selected={active}
                className={`duo-lang-tab ${active ? "on" : ""}`}
                onClick={() => selectLanguage(l.code)}
              >
                <span className="duo-flag" aria-hidden="true">{l.flag}</span>
                <span className="duo-lang-tab-meta">
                  <strong>{l.name}</strong>
                  <small className="tabular-nums">{done}/{l.lessons.length} unités</small>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Daily 12 progressive lessons (unlocked strictly 1 -> 12) */}
      <section className="card duo-daily-card">
        <div className="duo-path-head">
          <div>
            <p className="eyebrow">{lang.flag} Progression automatique</p>
            <h2>Programme du jour · {DAILY_LESSON_COUNT} leçons</h2>
            <p className="muted small">
              Avance étape par étape : des mots simples aux phrases complètes. Chaque leçon débloque la suivante.
            </p>
          </div>
          <button type="button" className="button button-primary" onClick={() => startLesson(nextDaily.id)}>
            <Sym>play_arrow</Sym> {dailyDoneCount === DAILY_LESSON_COUNT ? "Rejouer une leçon" : `Continuer (${dailyDoneCount + 1}/${DAILY_LESSON_COUNT})`}
          </button>
        </div>

        <div className="duo-daily-grid">
          {dailyLessons.map((lesson, idx) => {
            const done = state.completedLessonIds.includes(lesson.id);
            const unlocked = done || idx === 0 || state.completedLessonIds.includes(dailyLessons[idx - 1]!.id);
            const isCurrent = unlocked && !done;
            return (
              <button
                key={lesson.id}
                type="button"
                disabled={!unlocked}
                className={`duo-daily-item ${done ? "is-done" : isCurrent ? "is-current" : "is-locked"}`}
                onClick={() => startLesson(lesson.id)}
              >
                <span className="duo-daily-num tabular-nums">
                  {done ? <Sym>check</Sym> : unlocked ? String(idx + 1).padStart(2, "0") : <Sym>lock</Sym>}
                </span>
                <span className="duo-daily-copy">
                  <strong>{lesson.title}</strong>
                  <small>
                    {done
                      ? "Terminée · Rejouer"
                      : unlocked
                        ? `Étape suivante · +${lesson.xp} XP`
                        : "Termine d’abord la leçon précédente"}
                  </small>
                </span>
                <Sym>{done ? "replay" : unlocked ? "play_arrow" : "lock"}</Sym>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card duo-path-card">
        <div className="duo-path-head">
          <div>
            <p className="eyebrow">{lang.flag} {lang.nativeName}</p>
            <h2>Parcours guidé · {lang.name}</h2>
            <p className="muted">{lang.tagline}</p>
          </div>
          <div className="duo-lang-progress">
            <strong className="tabular-nums">{pct}%</strong>
            <div className="duo-bar"><i style={{ width: `${pct}%` }} /></div>
            <small className="tabular-nums">{completedCountInLang} / {lang.lessons.length} terminées</small>
          </div>
        </div>

        <div className="duo-units">
          {units.map((unit) => (
            <div className="duo-unit" key={unit.num}>
              <div className="duo-unit-banner">
                <strong>{unit.title}</strong>
                <span className="tabular-nums">
                  {unit.lessons.filter((l) => state.completedLessonIds.includes(l.id)).length}/{unit.lessons.length}
                </span>
              </div>
              <div className="duo-nodes">
                {unit.lessons.map((lesson) => {
                  const globalIdx = lang.lessons.findIndex((x) => x.id === lesson.id);
                  const done = state.completedLessonIds.includes(lesson.id);
                  const prevDone = globalIdx === 0 || state.completedLessonIds.includes(lang.lessons[globalIdx - 1]!.id);
                  const unlocked = done || prevDone;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      className={`duo-node ${done ? "is-done" : unlocked ? "is-current" : "is-locked"} ${globalIdx % 2 === 1 ? "offset-r" : "offset-l"}`}
                      onClick={() => startLesson(lesson.id)}
                      disabled={!unlocked}
                    >
                      <span className="duo-node-circle">
                        <Sym>{done ? "check" : unlocked ? "play_arrow" : "lock"}</Sym>
                      </span>
                      <span className="duo-node-body">
                        <strong>{lesson.title}</strong>
                        <small>
                          {done ? "Terminée · Rejouer" : unlocked ? `Démarrer · +${lesson.xp} XP` : "Termine la leçon précédente"}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <p className="muted small" style={{ marginTop: 12 }}>
          Langue de référence active : {data.languageLearning.referenceLanguage === "en" ? "Anglais" : "Français"} · Progression enregistrée localement.
        </p>
      </section>
    </div>
  );
}