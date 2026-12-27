import { useEffect, useMemo, useState } from "react";
import type { AppData, PageId } from "./types";
import { Btn, Sym } from "./ui";
import {
  applyLessonCompletion,
  buildExercises,
  consumeHeart,
  findLang,
  findLessonById,
  getDailyLessons,
  loadLangState,
  normalizeAnswer,
  saveLangState,
  todayKey,
  type Exercise,
  type LangState,
} from "./languageCurriculum";
import { askAssistant } from "./assistant";

export default function LearningPage({
  ownerId,
  lessonId,
  audioRate = 0.95,
  data,
  updateData,
  navigate,
}: {
  ownerId?: string;
  lessonId?: string;
  audioRate?: number;
  data: AppData;
  updateData: (update: (current: AppData) => AppData) => void;
  navigate: (page: PageId, contextId?: string) => void;
}) {
  const uid = ownerId ?? "anon";
  const [langState, setLangState] = useState<LangState>(() => loadLangState(uid));

  const resolved = useMemo(() => {
    const id = lessonId || langState.activeLessonId;
    const found = id ? findLessonById(id) : null;
    if (found) return found;
    const lang = findLang(data.languageLearning.targetLanguage || langState.selectedLang);
    return { lang, lesson: lang.lessons[0]!, index: 0 };
  }, [lessonId, langState.activeLessonId, langState.selectedLang, data.languageLearning.targetLanguage]);

  const { lang, lesson, index: lessonIndex } = resolved;
  const [variantSeed, setVariantSeed] = useState(0);
  const exercises = useMemo(
    () => buildExercises(lang, lesson, langState.completedLessonIds.length + variantSeed),
    [lang, lesson, langState.completedLessonIds.length, variantSeed],
  );

  const [step, setStep] = useState<"intro" | "play" | "done">("intro");
  const [exIndex, setExIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState("");
  const [builtTokens, setBuiltTokens] = useState<number[]>([]);
  const [typed, setTyped] = useState("");
  const [matchLeft, setMatchLeft] = useState<string | null>(null);
  const [matchedKeys, setMatchedKeys] = useState<string[]>([]);
  const [matchError, setMatchError] = useState(false);
  const [status, setStatus] = useState<"idle" | "correct" | "wrong">("idle");
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [correctCount, setCorrectCount] = useState(0);
  const [earnedXp, setEarnedXp] = useState(0);
  const [aiNote, setAiNote] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  const current: Exercise | undefined = exercises[exIndex];

  useEffect(() => {
    setStep("intro");
    setExIndex(0);
    setSelectedChoice("");
    setBuiltTokens([]);
    setTyped("");
    setMatchLeft(null);
    setMatchedKeys([]);
    setMatchError(false);
    setStatus("idle");
    setFeedbackMsg("");
    setCorrectCount(0);
    setEarnedXp(0);
    setAiNote("");
  }, [lesson.id]);

  const persist = (fn: (s: LangState) => LangState) => {
    setLangState((curr) => {
      const next = fn(curr);
      saveLangState(uid, next);
      return next;
    });
  };

  const speak = (text: string, slow = false) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang.speechLang;
    u.rate = slow ? 0.65 : audioRate;
    window.speechSynthesis.speak(u);
  };

  const shuffledRight = useMemo(() => {
    if (!current || current.kind !== "match") return [];
    const list = current.pairs.map((p) => p.translation);
    return [...list.slice(1), list[0]!];
  }, [current]);

  const canCheck = (() => {
    if (!current) return false;
    if (current.kind === "mcq" || current.kind === "listen") return Boolean(selectedChoice);
    if (current.kind === "build") return builtTokens.length > 0;
    if (current.kind === "type") return typed.trim().length > 0;
    if (current.kind === "match") return matchedKeys.length === current.pairs.length;
    return false;
  })();

  const handleCheck = () => {
    if (!current || status !== "idle") return;
    let isRight = false;
    if (current.kind === "mcq" || current.kind === "listen") {
      isRight = selectedChoice === current.answer;
    } else if (current.kind === "build") {
      const built = builtTokens.map((idx) => current.tokens[idx]).join(" ");
      isRight = normalizeAnswer(built) === normalizeAnswer(current.answer);
    } else if (current.kind === "type") {
      isRight = normalizeAnswer(typed) === normalizeAnswer(current.answer);
    } else if (current.kind === "match") {
      isRight = matchedKeys.length === current.pairs.length;
    }

    if (isRight) {
      setStatus("correct");
      setCorrectCount((c) => c + 1);
      setFeedbackMsg(current.explain);
    } else {
      setStatus("wrong");
      setFeedbackMsg(current.explain);
      persist(consumeHeart);
    }
  };

  const handleNext = () => {
    if (exIndex + 1 < exercises.length) {
      setExIndex((i) => i + 1);
      setSelectedChoice("");
      setBuiltTokens([]);
      setTyped("");
      setMatchLeft(null);
      setMatchedKeys([]);
      setMatchError(false);
      setStatus("idle");
      setFeedbackMsg("");
      return;
    }
    const accuracyBonus = correctCount === exercises.length ? 10 : 0;
    const totalXp = lesson.xp + accuracyBonus;
    setEarnedXp(totalXp);
    persist((s) => applyLessonCompletion(s, lesson.id, totalXp));
    updateData((prev) => {
      const now = new Date().toISOString();
      const exists = prev.languageLearning.progress.find((p) => p.languageCode === lang.code);
      const nextProgress = exists
        ? prev.languageLearning.progress.map((p) =>
            p.languageCode === lang.code
              ? { ...p, lessonsCompleted: Math.min(lang.lessons.length, p.lessonsCompleted + 1), totalLessons: lang.lessons.length, lastPracticed: now }
              : p,
          )
        : [...prev.languageLearning.progress, { languageCode: lang.code, level: "Actif", lessonsCompleted: 1, totalLessons: lang.lessons.length, lastPracticed: now }];
      return { ...prev, languageLearning: { ...prev.languageLearning, progress: nextProgress } };
    });
    setStep("done");
  };

  const handleMatchRight = (translation: string) => {
    if (!current || current.kind !== "match" || !matchLeft) return;
    const pair = current.pairs.find((p) => p.target === matchLeft);
    if (pair && pair.translation === translation) {
      setMatchedKeys((m) => (m.includes(matchLeft) ? m : [...m, matchLeft]));
      setMatchLeft(null);
      setMatchError(false);
    } else {
      setMatchError(true);
      setTimeout(() => setMatchError(false), 500);
    }
  };

  const askBonusExplanation = async () => {
    setAiLoading(true);
    setAiNote("");
    try {
      const res = await askAssistant([
        { role: "user", content: `Donne une explication très courte (3 lignes max) et 1 exemple naturel pour cette leçon de ${lang.name} : "${lesson.title}" avec les mots ${lesson.vocab.map((v) => v.target).join(", ")}.` },
      ]);
      setAiNote(res.reply);
    } catch {
      setAiNote("Le tuteur IA n’est pas connecté pour l’instant. Tu peux continuer l’ensemble des leçons interactives hors ligne !");
    } finally {
      setAiLoading(false);
    }
  };

  const progressPct =
    step === "intro" ? 6 : step === "done" ? 100 : Math.round(((exIndex + (status !== "idle" ? 1 : 0)) / Math.max(1, exercises.length)) * 100);

  const nextLesson = lesson.isDaily
    ? getDailyLessons(lang.code, todayKey())[lessonIndex + 1]
    : lang.lessons[lessonIndex + 1];

  return (
    <div className="duo-lesson">
      <header className="duo-lesson-top">
        <button type="button" className="icon-button" aria-label="Quitter la leçon" onClick={() => navigate("apprentissage-langues")}>
          <Sym>close</Sym>
        </button>
        <div className="duo-bar duo-bar-lg" aria-label={`Progression ${progressPct}%`}>
          <i style={{ width: `${progressPct}%` }} />
        </div>
        <span className="duo-hearts" aria-label={`${langState.hearts} vies`}>
          <Sym>favorite</Sym> <strong className="tabular-nums">{langState.hearts}</strong>
        </span>
      </header>

      {step === "intro" && (
        <section className="card duo-stage">
          <p className="eyebrow">{lang.flag} {lesson.unitTitle}</p>
          <h1>{lesson.title}</h1>
          <p className="duo-tip">{lesson.tip}</p>

          <div className="duo-vocab-list">
            {lesson.vocab.map((v) => (
              <button key={v.target} type="button" className="duo-vocab-card" onClick={() => speak(v.target)}>
                <div>
                  <strong lang={lang.speechLang} translate="no">{v.target}</strong>
                  {v.phonetic && <span className="duo-phonetic" translate="no">{v.phonetic}</span>}
                  <small>{v.translation}</small>
                </div>
                <span className="duo-speak-icon" aria-hidden="true"><Sym>volume_up</Sym></span>
              </button>
            ))}
          </div>

          {lesson.dialogue.length > 0 && (
            <div className="duo-dialogue">
              <p className="eyebrow">Mini-dialogue</p>
              {lesson.dialogue.map((d, i) => (
                <div className="duo-dialogue-row" key={i}>
                  <span className="duo-speaker">{d.speaker}</span>
                  <div>
                    <strong lang={lang.speechLang} translate="no">{d.line}</strong>
                    <small>{d.translation}</small>
                  </div>
                  <button type="button" className="icon-button" aria-label="Écouter" onClick={() => speak(d.line)}>
                    <Sym>volume_up</Sym>
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="duo-stage-actions">
            <Btn onClick={() => setStep("play")}>
              Commencer les exercices ({exercises.length})
            </Btn>
            <Btn kind="secondary" onClick={() => { void askBonusExplanation(); }} disabled={aiLoading}>
              {aiLoading ? "Chargement…" : "Explication IA (optionnel)"}
            </Btn>
          </div>
          {aiNote && <div className="notice notice-info" style={{ marginTop: 12 }}><Sym>info</Sym><span>{aiNote}</span></div>}
        </section>
      )}

      {step === "play" && current && (
        <section className="card duo-stage">
          {langState.hearts === 0 ? (
            <div className="duo-empty-hearts">
              <Sym>heart_broken</Sym>
              <h2>Plus de vies pour l’instant</h2>
              <p className="muted">Elles se rechargent toutes les 30 min, ou révise tes cartes pour en regagner 3 immédiatement.</p>
              <div className="duo-stage-actions">
                <Btn onClick={() => persist((s) => ({ ...s, hearts: 3, lastHeartLossAt: Date.now() }))}>
                  Recharger 3 vies (révision)
                </Btn>
                <Btn kind="secondary" onClick={() => navigate("apprentissage-langues")}>Retour au parcours</Btn>
              </div>
            </div>
          ) : (
            <>
              <p className="eyebrow">Exercice {exIndex + 1} / {exercises.length}</p>
              <h2 className="duo-prompt">
                {current.prompt}
                {current.kind === "mcq" && current.targetTerm && (
                  <>
                    {" "}
                    <span lang={lang.speechLang} translate="no">« {current.targetTerm} »</span>
                  </>
                )}
              </h2>

              {"speakText" in current && current.speakText && (
                <div className="duo-audio-row">
                  <button type="button" className="duo-audio-btn" onClick={() => speak(current.speakText!, false)}>
                    <Sym>volume_up</Sym> Écouter
                  </button>
                  <button type="button" className="duo-audio-btn is-slow" onClick={() => speak(current.speakText!, true)}>
                    <Sym>slow_motion_video</Sym> Lentement
                  </button>
                </div>
              )}

              {(current.kind === "mcq" || current.kind === "listen") && (
                <div className="duo-options">
                  {current.options.map((opt, idx) => (
                    <button
                      key={opt}
                      type="button"
                      disabled={status !== "idle"}
                      className={`duo-option ${selectedChoice === opt ? "is-picked" : ""} ${status !== "idle" && opt === current.answer ? "is-correct" : ""} ${status === "wrong" && selectedChoice === opt && opt !== current.answer ? "is-wrong" : ""}`}
                      onClick={() => setSelectedChoice(opt)}
                    >
                      <span className="duo-option-key">{idx + 1}</span>
                      {current.kind === "mcq" && current.optionsAreTarget ? (
                        <span lang={lang.speechLang} translate="no">{opt}</span>
                      ) : (
                        <span>{opt}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {current.kind === "build" && (
                <div className="duo-build">
                  <div className="duo-build-tray" aria-label="Ta phrase">
                    {builtTokens.length === 0 ? (
                      <span className="muted small">Clique sur les mots ci-dessous pour former la phrase</span>
                    ) : (
                      builtTokens.map((tokIdx, pos) => (
                        <button
                          key={`${tokIdx}-${pos}`}
                          type="button"
                          className="duo-token is-placed"
                          disabled={status !== "idle"}
                          onClick={() => setBuiltTokens((list) => list.filter((_, i) => i !== pos))}
                        >
                          <span lang={lang.speechLang} translate="no">{current.tokens[tokIdx]}</span>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="duo-build-bank">
                    {current.tokens.map((word, idx) => {
                      const used = builtTokens.includes(idx);
                      return (
                        <button
                          key={`${word}-${idx}`}
                          type="button"
                          className={`duo-token ${used ? "is-used" : ""}`}
                          disabled={used || status !== "idle"}
                          onClick={() => setBuiltTokens((list) => [...list, idx])}
                        >
                          <span lang={lang.speechLang} translate="no">{word}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {current.kind === "match" && (
                <div className={`duo-match ${matchError ? "has-error" : ""}`}>
                  <div className="duo-match-col">
                    {current.pairs.map((p) => {
                      const matched = matchedKeys.includes(p.target);
                      return (
                        <button
                          key={p.target}
                          type="button"
                          disabled={matched || status !== "idle"}
                          className={`duo-option ${matchLeft === p.target ? "is-picked" : ""} ${matched ? "is-correct" : ""}`}
                          onClick={() => { setMatchLeft(p.target); speak(p.target); }}
                        >
                          <span lang={lang.speechLang} translate="no">{p.target}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="duo-match-col">
                    {shuffledRight.map((tr) => {
                      const pair = current.pairs.find((p) => p.translation === tr);
                      const matched = pair ? matchedKeys.includes(pair.target) : false;
                      return (
                        <button
                          key={tr}
                          type="button"
                          disabled={matched || !matchLeft || status !== "idle"}
                          className={`duo-option ${matched ? "is-correct" : ""}`}
                          onClick={() => handleMatchRight(tr)}
                        >
                          <span>{tr}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {current.kind === "type" && (
                <div className="duo-type-wrap">
                  {current.hint && <p className="muted small">{current.hint}</p>}
                  <input
                    type="text"
                    className="duo-type-input"
                    value={typed}
                    disabled={status !== "idle"}
                    placeholder="Tape la traduction exacte…"
                    onChange={(e) => setTyped(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && canCheck && status === "idle") handleCheck(); }}
                    autoFocus
                  />
                </div>
              )}

              {status !== "idle" && (
                <div className={`duo-feedback ${status === "correct" ? "is-correct" : "is-wrong"}`} role="status">
                  <Sym>{status === "correct" ? "check_circle" : "cancel"}</Sym>
                  <div>
                    <strong>{status === "correct" ? "Bravo !" : "Pas tout à fait"}</strong>
                    <p>{feedbackMsg}</p>
                  </div>
                </div>
              )}

              <div className="duo-stage-actions">
                {status === "idle" ? (
                  <Btn onClick={handleCheck} disabled={!canCheck}>Vérifier</Btn>
                ) : (
                  <Btn onClick={handleNext}>
                    {exIndex + 1 < exercises.length ? "Continuer" : "Voir mon résultat"}
                  </Btn>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {step === "done" && (
        <section className="card duo-stage duo-done">
          <span className="duo-done-icon"><Sym>emoji_events</Sym></span>
          <p className="eyebrow">{lang.flag} {lesson.title}</p>
          <h1>Leçon terminée !</h1>
          <div className="duo-done-stats">
            <div><strong className="tabular-nums">+{earnedXp} XP</strong><small>Gagnés</small></div>
            <div><strong className="tabular-nums">{Math.round((correctCount / Math.max(1, exercises.length)) * 100)}%</strong><small>Précision</small></div>
            <div><strong className="tabular-nums">{langState.streak} j</strong><small>Série</small></div>
          </div>
          <div className="duo-stage-actions">
            {nextLesson && (
              <Btn onClick={() => navigate("lecon-langue", nextLesson.id)}>
                Leçon suivante : {nextLesson.title}
              </Btn>
            )}
            <Btn kind="secondary" onClick={() => { setVariantSeed((v) => v + 1); setStep("play"); setExIndex(0); setSelectedChoice(""); setBuiltTokens([]); setTyped(""); setMatchLeft(null); setMatchedKeys([]); setStatus("idle"); setCorrectCount(0); }}>
              Nouvelle variante
            </Btn>
            <Btn kind="secondary" onClick={() => navigate("apprentissage-langues")}>
              Retour au parcours
            </Btn>
          </div>
        </section>
      )}
    </div>
  );
}