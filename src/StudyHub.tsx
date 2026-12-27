import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { makeId, prefsOf } from "./accounts";
import type { Account, LibraryItem, Shared } from "./accounts";
import { sizeLabel } from "./blobs";
import { BUILTIN_CATEGORIES } from "./Library";
import {
  analyzeWeeklySchedule,
  extractLibraryDocumentText,
  extractStudyFile,
  generateCourseKit,
} from "./studyService";
import type {
  AppData,
  CalendarEntry,
  PageId,
  StudyCourse,
  StudyCourseKit,
  StudyMastery,
  StudyScheduleItem,
} from "./types";
import { Btn, Empty, Field, Heading, Modal, Notice, Sym, dateLabel } from "./ui";
import { useLanguage } from "./LanguageContext";
import { toUserErrorMessage } from "./userErrors";

type UpdateData = (update: (current: AppData) => AppData) => void;

type Props = {
  account: Account;
  shared: Shared;
  data: AppData;
  updateData: UpdateData;
  notify: (message: string) => void;
  onNavigate: (page: PageId, context?: string) => void;
  context?: string;
};

const MASTERY_META: Record<StudyMastery, { label: string; labelEn: string; icon: string; tone: string }> = {
  "non-compris": { label: "Pas compris", labelEn: "Need help", icon: "help", tone: "bad" },
  "a-reviser": { label: "À réviser", labelEn: "To review", icon: "schedule", tone: "warn" },
  "en-cours": { label: "En cours", labelEn: "In progress", icon: "pending", tone: "neutral" },
  maitrise: { label: "Maîtrisé", labelEn: "Mastered", icon: "check_circle", tone: "ok" },
};

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function nextWeekdayIso(rawDay: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDay.trim())) return rawDay.trim();
  const normalized = rawDay.toLowerCase();
  const days = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  const targetIdx = days.findIndex((d) => normalized.includes(d));
  const now = new Date();
  if (targetIdx < 0) {
    now.setDate(now.getDate() + 1);
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }
  const diff = (targetIdx - now.getDay() + 7) % 7 || 7;
  now.setDate(now.getDate() + diff);
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function InteractiveConceptGraph({
  kit,
  isFr,
}: {
  kit: StudyCourseKit;
  isFr: boolean;
}) {
  const nodes = kit.graph.nodes;
  const edges = kit.graph.edges;
  const [selectedId, setSelectedId] = useState<string>(nodes[0]?.id ?? "");

  useEffect(() => {
    setSelectedId(nodes[0]?.id ?? "");
  }, [kit]);

  if (!nodes.length) {
    return (
      <Empty
        icon="hub"
        title={isFr ? "Aucun schéma disponible" : "No concept map yet"}
        text={isFr ? "Relance l’analyse du cours pour générer une carte conceptuelle." : "Regenerate the study kit to build a concept map."}
      />
    );
  }

  const width = 680;
  const height = 340;
  const cx = width / 2;
  const cy = height / 2;
  const rx = nodes.length <= 3 ? 170 : 230;
  const ry = nodes.length <= 3 ? 85 : 118;

  const coords = new Map<string, { x: number; y: number }>();
  nodes.forEach((node, idx) => {
    if (idx === 0 && nodes.length >= 4) {
      coords.set(node.id, { x: cx, y: cy });
      return;
    }
    const ringCount = nodes.length >= 4 ? nodes.length - 1 : nodes.length;
    const ringIdx = nodes.length >= 4 ? idx - 1 : idx;
    const angle = (ringIdx / Math.max(1, ringCount)) * Math.PI * 2 - Math.PI / 2;
    coords.set(node.id, {
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
    });
  });

  const activeNode = nodes.find((n) => n.id === selectedId) ?? nodes[0];
  const connected = edges.filter((e) => e.from === activeNode?.id || e.to === activeNode?.id);

  return (
    <div className="study-graph-shell">
      <div className="study-graph-canvas">
        <svg viewBox={`0 0 ${width} ${height}`} className="study-graph-svg" role="img" aria-label={kit.graph.title}>
          <defs>
            <marker id="study-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
            </marker>
          </defs>
          {edges.map((edge, idx) => {
            const p1 = coords.get(edge.from);
            const p2 = coords.get(edge.to);
            if (!p1 || !p2) return null;
            const isHighlighted = edge.from === activeNode?.id || edge.to === activeNode?.id;
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;
            return (
              <g key={`${edge.from}-${edge.to}-${idx}`} className={`study-edge ${isHighlighted ? "is-lit" : ""}`}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  markerEnd="url(#study-arrow)"
                />
                {edge.relation && isHighlighted && (
                  <text x={mx} y={my - 6} textAnchor="middle" className="study-edge-label">
                    {edge.relation.slice(0, 26)}
                  </text>
                )}
              </g>
            );
          })}
          {nodes.map((node, idx) => {
            const pt = coords.get(node.id);
            if (!pt) return null;
            const isSelected = node.id === activeNode?.id;
            const label = node.label.length > 22 ? `${node.label.slice(0, 20)}…` : node.label;
            const boxW = Math.min(168, Math.max(106, label.length * 7.6 + 24));
            return (
              <g
                key={node.id}
                className={`study-node ${isSelected ? "is-active" : ""}`}
                transform={`translate(${pt.x}, ${pt.y})`}
                onClick={() => setSelectedId(node.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(node.id);
                  }
                }}
              >
                <rect x={-boxW / 2} y={-22} width={boxW} height={44} rx={12} />
                <text x={0} y={-4} textAnchor="middle" className="study-node-idx">
                  0{idx + 1}
                </text>
                <text x={0} y={11} textAnchor="middle" className="study-node-title">
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {activeNode && (
        <aside className="study-graph-inspector">
          <p className="eyebrow">{activeNode.group || (isFr ? "Concept sélectionné" : "Selected concept")}</p>
          <h4>{activeNode.label}</h4>
          <p>{activeNode.summary || (isFr ? "Clique sur un autre nœud du graphe pour explorer ses liens." : "Click another node to explore its links.")}</p>
          {activeNode.formula && <code className="study-formula-box">{activeNode.formula}</code>}
          {connected.length > 0 && (
            <div className="study-links-list">
              <strong>{isFr ? "Relations clés :" : "Key links:"}</strong>
              {connected.map((edge, idx) => {
                const otherId = edge.from === activeNode.id ? edge.to : edge.from;
                const other = nodes.find((n) => n.id === otherId);
                return (
                  <button
                    key={`${otherId}-${idx}`}
                    type="button"
                    className="study-link-jump"
                    onClick={() => other && setSelectedId(other.id)}
                  >
                    <span>{edge.relation}</span>
                    <b>→ {other?.label ?? otherId}</b>
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

function InteractiveSimulator({
  kit,
  isFr,
}: {
  kit: StudyCourseKit;
  isFr: boolean;
}) {
  const lab = kit.interactiveLab;
  const [stageIdx, setStageIdx] = useState(0);
  const [paramValue, setParamValue] = useState(lab.parameter?.defaultValue ?? 50);

  useEffect(() => {
    setStageIdx(0);
    setParamValue(lab.parameter?.defaultValue ?? 50);
  }, [kit]);

  const stages = lab.stages;
  const currentStage = stages[stageIdx];
  const param = lab.parameter;
  const ratio = param ? Math.max(0, Math.min(1, (paramValue - param.min) / Math.max(1, param.max - param.min))) : 0.5;

  return (
    <section className="study-lab-box">
      <div className="study-lab-head">
        <div>
          <p className="eyebrow">{isFr ? "Atelier & Manette interactive" : "Interactive Study Lab"}</p>
          <h3>{lab.title}</h3>
          <p className="muted small">{lab.subtitle}</p>
        </div>
        {stages.length > 1 && (
          <div className="study-lab-controls">
            <Btn kind="secondary" disabled={stageIdx <= 0} onClick={() => setStageIdx((i) => Math.max(0, i - 1))}>
              ← {isFr ? "Préc." : "Prev"}
            </Btn>
            <span className="tabular-nums study-step-counter">
              {stageIdx + 1} / {stages.length}
            </span>
            <Btn kind="secondary" disabled={stageIdx >= stages.length - 1} onClick={() => setStageIdx((i) => Math.min(stages.length - 1, i + 1))}>
              {isFr ? "Suiv." : "Next"} →
            </Btn>
          </div>
        )}
      </div>

      {stages.length > 0 && (
        <div className="study-stage-tabs" role="tablist">
          {stages.map((st, idx) => (
            <button
              key={st.title}
              type="button"
              role="tab"
              aria-selected={idx === stageIdx}
              className={`study-stage-tab ${idx === stageIdx ? "is-active" : ""}`}
              onClick={() => setStageIdx(idx)}
            >
              <span>0{idx + 1}</span>
              <strong>{st.title}</strong>
            </button>
          ))}
        </div>
      )}

      {currentStage && (
        <div className="study-stage-panel">
          <p>{currentStage.description}</p>
          {currentStage.equationOrRule && (
            <div className="study-rule-pill">
              <Sym>functions</Sym>
              <code>{currentStage.equationOrRule}</code>
            </div>
          )}
        </div>
      )}

      {param && (
        <div className="study-slider-box">
          <div className="study-slider-top">
            <label htmlFor="study-lab-slider">
              <strong>{param.name}</strong>
            </label>
            <span className="tabular-nums study-slider-readout">
              {paramValue} {param.unit}
            </span>
          </div>
          <input
            id="study-lab-slider"
            type="range"
            min={param.min}
            max={param.max}
            step={param.step}
            value={paramValue}
            onChange={(e) => setParamValue(Number(e.target.value))}
          />
          <div className="study-gauge-track" aria-hidden="true">
            <div
              className="study-gauge-fill"
              style={{
                width: `${Math.round(ratio * 100)}%`,
                background: ratio < 0.35 ? "#2c4a7a" : ratio < 0.72 ? "#0f3d2e" : "#ff7b47",
              }}
            />
          </div>
          <p className="muted small">
            {param.effect} —{" "}
            <strong>
              {ratio < 0.35
                ? isFr ? "Régime faible" : "Low regime"
                : ratio < 0.72
                  ? isFr ? "Zone d’équilibre" : "Equilibrium zone"
                  : isFr ? "Intensité maximale" : "High intensity"}
            </strong>
          </p>
        </div>
      )}
    </section>
  );
}

function InteractiveQuiz({
  course,
  isFr,
  onFinished,
  onRegenerate,
  busy,
}: {
  course: StudyCourse;
  isFr: boolean;
  onFinished: (correct: number, total: number) => void;
  onRegenerate: () => void;
  busy: boolean;
}) {
  const questions = course.kit?.quiz ?? [];
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setIdx(0);
    setPicked(null);
    setAnswers([]);
    setDone(false);
  }, [course.id, course.kit?.quiz.length]);

  if (!questions.length) {
    return (
      <Empty
        icon="quiz"
        title={isFr ? "Aucun QCM généré" : "No quiz yet"}
        text={isFr ? "Clique sur « Générer de nouvelles questions » pour lancer un QCM interactif sur ce cours." : "Generate questions to test your understanding."}
        action={<Btn onClick={onRegenerate} disabled={busy}>{isFr ? "Générer un QCM" : "Generate quiz"}</Btn>}
      />
    );
  }

  function resetQuiz() {
    setIdx(0);
    setPicked(null);
    setAnswers([]);
    setDone(false);
  }

  function chooseOption(optIdx: number) {
    if (picked !== null) return;
    setPicked(optIdx);
    const nextAnswers = [...answers];
    nextAnswers[idx] = optIdx;
    setAnswers(nextAnswers);
  }

  function handleNext() {
    if (picked === null) return;
    if (idx + 1 >= questions.length) {
      const correctCount = questions.reduce(
        (sum, q, i) => (answers[i] === q.correctIndex ? sum + 1 : sum),
        0,
      );
      setDone(true);
      onFinished(correctCount, questions.length);
      return;
    }
    setIdx((v) => v + 1);
    setPicked(null);
  }

  if (done) {
    const score = questions.reduce((sum, q, i) => (answers[i] === q.correctIndex ? sum + 1 : sum), 0);
    const pct = Math.round((score / questions.length) * 100);
    return (
      <div className="study-quiz-summary">
        <div className="study-quiz-scorecard">
          <span className="study-score-ring tabular-nums">{pct}%</span>
          <div>
            <p className="eyebrow">{isFr ? "Résultat du QCM" : "Quiz result"}</p>
            <h3>
              {score} / {questions.length} {isFr ? "bonnes réponses" : "correct answers"}
            </h3>
            <p className="muted small">
              {pct >= 80
                ? isFr ? "Excellent ! Ce chapitre est bien assimilé." : "Great job! You have mastered this chapter."
                : pct >= 50
                  ? isFr ? "Bon progrès ! Revois les points manqués puis retente le quiz." : "Good progress! Review missed questions and try again."
                  : isFr ? "À consolider : relis le résumé et les tableaux récapitulatifs." : "Needs review: read the summary and flashcards again."}
            </p>
          </div>
        </div>

        <div className="study-quiz-review">
          {questions.map((q, qIndex) => {
            const isRight = answers[qIndex] === q.correctIndex;
            return (
              <article key={q.id} className={`study-review-row ${isRight ? "is-ok" : "is-bad"}`}>
                <div className="study-review-head">
                  <Sym>{isRight ? "check_circle" : "cancel"}</Sym>
                  <strong>{qIndex + 1}. {q.question}</strong>
                </div>
                <p className="small">
                  {isFr ? "Bonne réponse :" : "Correct answer:"} <b>{q.options[q.correctIndex]}</b>
                </p>
                <p className="muted small">{q.explanation}</p>
              </article>
            );
          })}
        </div>

        <div className="record-actions">
          <Btn onClick={resetQuiz}><Sym>replay</Sym> {isFr ? "Refaire ce QCM" : "Retry quiz"}</Btn>
          <Btn kind="secondary" disabled={busy} onClick={onRegenerate}>
            <Sym>auto_awesome</Sym> {busy ? (isFr ? "Génération…" : "Generating…") : (isFr ? "Nouvelles questions" : "New questions")}
          </Btn>
        </div>
      </div>
    );
  }

  const current = questions[idx]!;
  const isRevealed = picked !== null;
  const isCorrect = picked === current.correctIndex;

  return (
    <div className="study-quiz-box">
      <div className="study-quiz-progress-head">
        <span className="tabular-nums">
          {isFr ? "Question" : "Question"} {idx + 1} / {questions.length}
        </span>
        <span className="muted small">
          {isFr ? "Clique sur une réponse pour voir la correction" : "Click an option to reveal the answer"}
        </span>
      </div>
      <div className="progress-bar-bg">
        <div className="progress-bar-fill" style={{ width: `${Math.round(((idx + (isRevealed ? 1 : 0)) / questions.length) * 100)}%` }} />
      </div>

      <h3 className="study-quiz-question">{current.question}</h3>

      <div className="study-quiz-options">
        {current.options.map((opt, oIdx) => {
          const isChosen = picked === oIdx;
          const isRightOption = oIdx === current.correctIndex;
          const stateClass = !isRevealed
            ? ""
            : isRightOption
              ? "is-correct"
              : isChosen
                ? "is-wrong"
                : "is-dim";
          return (
            <button
              key={`${current.id}-${oIdx}`}
              type="button"
              disabled={isRevealed}
              className={`study-quiz-option ${stateClass}`}
              onClick={() => chooseOption(oIdx)}
            >
              <span className="study-opt-letter">{String.fromCharCode(65 + oIdx)}</span>
              <span className="study-opt-text">{opt}</span>
              {isRevealed && isRightOption && (
                <span className="study-opt-tag is-ok"><Sym>check_circle</Sym> {isFr ? "Bonne réponse" : "Correct"}</span>
              )}
              {isRevealed && isChosen && !isRightOption && (
                <span className="study-opt-tag is-bad"><Sym>cancel</Sym> {isFr ? "À revoir" : "Incorrect"}</span>
              )}
            </button>
          );
        })}
      </div>

      {isRevealed && (
        <div className={`feedback-box ${isCorrect ? "correct" : "incorrect"}`} role="status">
          <Sym>{isCorrect ? "check_circle" : "lightbulb"}</Sym>
          <div>
            <strong>{isCorrect ? (isFr ? "Bravo, bonne réponse !" : "Well done!") : (isFr ? "Pas tout à fait — voici l’explication :" : "Not quite — explanation:")}</strong>
            <p style={{ margin: "4px 0 0" }}>{current.explanation}</p>
          </div>
        </div>
      )}

      <div className="study-quiz-foot">
        <Btn kind="quiet" onClick={resetQuiz}>{isFr ? "Recommencer" : "Restart"}</Btn>
        <Btn disabled={!isRevealed} onClick={handleNext}>
          {idx + 1 >= questions.length ? (isFr ? "Voir le bilan" : "Finish quiz") : (isFr ? "Question suivante" : "Next question")} →
        </Btn>
      </div>
    </div>
  );
}

export default function StudyHub({ account, shared, data, updateData, notify, onNavigate, context = "" }: Props) {
  const { language } = useLanguage();
  const isFr = language === "fr";
  const [tab, setTab] = useState<"programme" | "cours">("programme");
  const [scheduleFilter, setScheduleFilter] = useState<"all" | "urgent" | "exams" | "done">("all");
  const [scheduleInput, setScheduleInput] = useState("");
  const [scheduleTitle, setScheduleTitle] = useState("");
  const [busySchedule, setBusySchedule] = useState(false);
  const [scheduleAdvice, setScheduleAdvice] = useState("");
  const [showAddTask, setShowAddTask] = useState(false);

  const [courseTitle, setCourseTitle] = useState("");
  const [courseSubject, setCourseSubject] = useState(account.student?.field || "");
  const [courseText, setCourseText] = useState("");
  const [courseSourceName, setCourseSourceName] = useState("");
  const [courseSourceKind, setCourseSourceKind] = useState<"upload" | "library" | "text">("text");
  const [courseLibId, setCourseLibId] = useState<string | undefined>(undefined);
  const [busyCourse, setBusyCourse] = useState(false);
  const [showLibModal, setShowLibModal] = useState(false);
  const [libQuery, setLibQuery] = useState("");

  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [kitTab, setKitTab] = useState<"resume" | "tableaux" | "graphe" | "flashcards" | "qcm">("resume");
  const [flashIdx, setFlashIdx] = useState(0);
  const [flashFlipped, setFlashFlipped] = useState(false);

  const scheduleFileRef = useRef<HTMLInputElement>(null);
  const courseFileRef = useRef<HTMLInputElement>(null);

  const schedule = data.studySchedule ?? [];
  const courses = data.studyCourses ?? [];
  const activeCourse = courses.find((c) => c.id === selectedCourseId) ?? courses[0] ?? null;
  const savedLibIds = prefsOf(account).savedLibraryIds ?? [];

  const urgentItems = useMemo(
    () => schedule.filter((s) => s.mastery === "non-compris" || s.mastery === "a-reviser" || s.kind === "Contrôle" || s.kind === "Examen"),
    [schedule],
  );
  const masteredCount = schedule.filter((s) => s.mastery === "maitrise").length + courses.filter((c) => c.mastery === "maitrise").length;
  const totalTrackables = schedule.length + courses.length;
  const masteryPct = totalTrackables > 0 ? Math.round((masteredCount / totalTrackables) * 100) : 0;

  // Deep-link from Library ("lib:<id>")
  useEffect(() => {
    if (!context.startsWith("lib:")) return;
    const libId = context.slice(4);
    const existing = courses.find((c) => c.libraryItemId === libId);
    if (existing) {
      setSelectedCourseId(existing.id);
      setTab("cours");
      return;
    }
    const libItem = shared.library.find((item) => item.id === libId);
    if (!libItem) return;
    setTab("cours");
    void importLibraryItem(libItem);
  }, [context]);

  async function handleScheduleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusySchedule(true);
    try {
      const extracted = await extractStudyFile(file);
      setScheduleTitle((prev) => prev || file.name.replace(/\.[^.]+$/, ""));
      setScheduleInput(extracted.content);
      notify(isFr ? `Programme « ${extracted.name} » chargé. Clique sur Analyser.` : `Schedule “${extracted.name}” loaded.`);
    } catch (err) {
      notify(toUserErrorMessage(err, language, "upload"));
    } finally {
      setBusySchedule(false);
    }
  }

  async function handleAnalyzeSchedule() {
    if (!scheduleInput.trim()) {
      notify(isFr ? "Dépose un fichier ou colle ton programme de la semaine." : "Upload a file or paste your weekly schedule.");
      return;
    }
    setBusySchedule(true);
    try {
      const result = await analyzeWeeklySchedule({
        title: scheduleTitle || (isFr ? "Programme de la semaine" : "Weekly schedule"),
        content: scheduleInput,
        language,
      });
      if (!result.items.length) {
        notify(isFr ? "Aucun créneau détecté. Ajoute tes matières ligne par ligne." : "No sessions detected.");
        return;
      }
      const createdAt = new Date().toISOString();
      const newItems: StudyScheduleItem[] = result.items.map((item) => ({
        id: makeId(),
        ...item,
        mastery: item.kind === "Contrôle" || item.kind === "Examen" ? "a-reviser" : "en-cours",
        reminderEnabled: true,
        createdAt,
      }));
      const newCalEntries: CalendarEntry[] = newItems
        .filter((i) => i.kind === "Contrôle" || i.kind === "Examen" || /^\d{4}-\d{2}-\d{2}$/.test(i.dayOrDate))
        .map((i) => ({
          id: makeId(),
          title: `${i.kind} · ${i.subject} (${i.topic})`,
          date: nextWeekdayIso(i.dayOrDate),
          notes: i.notes || "Ajouté automatiquement depuis Suivi d’études",
        }));

      updateData((curr) => ({
        ...curr,
        studySchedule: [...newItems, ...(curr.studySchedule ?? [])],
        calendarEntries: [...newCalEntries, ...curr.calendarEntries],
      }));
      setScheduleAdvice(result.advice);
      setScheduleInput("");
      setScheduleTitle("");
      notify(
        isFr
          ? `${newItems.length} élément(s) ajoutés à ton suivi (${newCalEntries.length} échéance(s) synchronisée(s) au calendrier).`
          : `${newItems.length} item(s) added to your tracker.`,
      );
    } catch (err) {
      notify(toUserErrorMessage(err, language, "assistant"));
    } finally {
      setBusySchedule(false);
    }
  }

  function addManualScheduleItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const subject = String(f.get("subject") ?? "").trim();
    const topic = String(f.get("topic") ?? "").trim();
    const dayOrDate = String(f.get("dayOrDate") ?? "").trim() || todayIso();
    const kind = String(f.get("kind") ?? "Cours") as StudyScheduleItem["kind"];
    const mastery = String(f.get("mastery") ?? "a-reviser") as StudyMastery;
    const notes = String(f.get("notes") ?? "").trim();
    if (!subject || !topic) return;

    const item: StudyScheduleItem = {
      id: makeId(),
      subject,
      topic,
      dayOrDate,
      kind,
      mastery,
      reminderEnabled: true,
      notes,
      createdAt: new Date().toISOString(),
    };
    const syncCal = kind === "Contrôle" || kind === "Examen" || /^\d{4}-\d{2}-\d{2}$/.test(dayOrDate);
    updateData((curr) => ({
      ...curr,
      studySchedule: [item, ...(curr.studySchedule ?? [])],
      calendarEntries: syncCal
        ? [{ id: makeId(), title: `${kind} · ${subject} (${topic})`, date: nextWeekdayIso(dayOrDate), notes: notes || "Suivi d’études" }, ...curr.calendarEntries]
        : curr.calendarEntries,
    }));
    setShowAddTask(false);
    notify(isFr ? "Séance ajoutée au programme de la semaine." : "Added to weekly schedule.");
  }

  function setScheduleMastery(id: string, mastery: StudyMastery) {
    updateData((curr) => ({
      ...curr,
      studySchedule: (curr.studySchedule ?? []).map((item) => (item.id === id ? { ...item, mastery } : item)),
    }));
  }

  function removeScheduleItem(id: string) {
    updateData((curr) => ({
      ...curr,
      studySchedule: (curr.studySchedule ?? []).filter((item) => item.id !== id),
    }));
  }

  function syncItemToCalendar(item: StudyScheduleItem) {
    const entry: CalendarEntry = {
      id: makeId(),
      title: `Révision : ${item.subject} — ${item.topic}`,
      date: nextWeekdayIso(item.dayOrDate),
      notes: item.notes || `Statut : ${MASTERY_META[item.mastery].label}`,
    };
    updateData((curr) => ({ ...curr, calendarEntries: [entry, ...curr.calendarEntries] }));
    notify(isFr ? `Échéance ajoutée à Mon calendrier (${entry.date}).` : "Synced to your calendar.");
  }

  async function handleCourseFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusyCourse(true);
    try {
      const extracted = await extractStudyFile(file);
      setCourseTitle((prev) => prev || file.name.replace(/\.[^.]+$/, ""));
      setCourseText(extracted.content);
      setCourseSourceName(extracted.name);
      setCourseSourceKind("upload");
      setCourseLibId(undefined);
      notify(isFr ? `Cours « ${extracted.name} » importé. Lance la génération du kit.` : `Loaded “${extracted.name}”.`);
    } catch (err) {
      notify(toUserErrorMessage(err, language, "upload"));
    } finally {
      setBusyCourse(false);
    }
  }

  async function importLibraryItem(item: LibraryItem) {
    setShowLibModal(false);
    setBusyCourse(true);
    try {
      const text = await extractLibraryDocumentText(item.id, item.fileName, `${item.title} — ${item.subject}. ${item.description}`);
      setCourseTitle(item.title);
      setCourseSubject(item.subject || account.student?.field || "");
      setCourseText(text);
      setCourseSourceName(item.fileName);
      setCourseSourceKind("library");
      setCourseLibId(item.id);
      notify(isFr ? `Document de la bibliothèque « ${item.title} » prêt à être étudié !` : `Imported “${item.title}” from library!`);
    } catch (err) {
      notify(toUserErrorMessage(err, language, "upload"));
    } finally {
      setBusyCourse(false);
    }
  }

  async function handleCreateCourseKit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!courseText.trim() || busyCourse) {
      notify(isFr ? "Dépose un document de cours ou colle le contenu du chapitre." : "Provide course material first.");
      return;
    }
    const cleanTitle = courseTitle.trim() || (isFr ? "Nouveau cours" : "New course");
    const cleanSubject = courseSubject.trim() || account.student?.field || (isFr ? "Général" : "General");
    setBusyCourse(true);
    try {
      const kit = await generateCourseKit({
        title: cleanTitle,
        subject: cleanSubject,
        content: courseText,
        language,
      });
      const course: StudyCourse = {
        id: makeId(),
        title: cleanTitle,
        subject: cleanSubject,
        sourceKind: courseSourceKind,
        ...(courseSourceName ? { sourceName: courseSourceName } : {}),
        ...(courseLibId ? { libraryItemId: courseLibId } : {}),
        excerpt: courseText.trim().slice(0, 4500),
        mastery: "en-cours",
        kit,
        updatedAt: new Date().toISOString(),
      };
      updateData((curr) => ({ ...curr, studyCourses: [course, ...(curr.studyCourses ?? [])] }));
      setSelectedCourseId(course.id);
      setKitTab("resume");
      setFlashIdx(0);
      setFlashFlipped(false);
      setCourseTitle("");
      setCourseText("");
      setCourseSourceName("");
      setCourseLibId(undefined);
      notify(isFr ? "Kit complet généré : résumé, tableaux, graphe, labo et QCM prêts !" : "Study kit generated!");
    } catch (err) {
      notify(toUserErrorMessage(err, language, "assistant"));
    } finally {
      setBusyCourse(false);
    }
  }

  async function handleRegenerateCourseKit(course: StudyCourse) {
    if (busyCourse) return;
    setBusyCourse(true);
    try {
      const kit = await generateCourseKit({
        title: course.title,
        subject: course.subject,
        content: course.excerpt || course.kit?.summary || course.title,
        language,
      });
      updateData((curr) => ({
        ...curr,
        studyCourses: (curr.studyCourses ?? []).map((c) =>
          c.id === course.id ? { ...c, kit, updatedAt: new Date().toISOString() } : c,
        ),
      }));
      notify(isFr ? "Nouvelles questions et schémas générés !" : "Study kit updated!");
    } catch (err) {
      notify(toUserErrorMessage(err, language, "assistant"));
    } finally {
      setBusyCourse(false);
    }
  }

  function setCourseMastery(courseId: string, mastery: StudyMastery) {
    updateData((curr) => ({
      ...curr,
      studyCourses: (curr.studyCourses ?? []).map((c) => (c.id === courseId ? { ...c, mastery } : c)),
    }));
  }

  function deleteCourse(courseId: string) {
    updateData((curr) => ({
      ...curr,
      studyCourses: (curr.studyCourses ?? []).filter((c) => c.id !== courseId),
    }));
    if (selectedCourseId === courseId) setSelectedCourseId("");
  }

  const filteredSchedule = schedule.filter((item) => {
    if (scheduleFilter === "urgent") return item.mastery === "non-compris" || item.mastery === "a-reviser";
    if (scheduleFilter === "exams") return item.kind === "Contrôle" || item.kind === "Examen";
    if (scheduleFilter === "done") return item.mastery === "maitrise";
    return true;
  });

  const sortedLibrary = useMemo(() => {
    const q = libQuery.trim().toLowerCase();
    return [...shared.library]
      .filter((item) => {
        if (!q) return true;
        return `${item.title} ${item.subject} ${item.author} ${item.depositorName}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aSaved = savedLibIds.includes(a.id) ? 1 : 0;
        const bSaved = savedLibIds.includes(b.id) ? 1 : 0;
        if (bSaved !== aSaved) return bSaved - aSaved;
        return b.depositedAt.localeCompare(a.depositedAt);
      });
  }, [shared.library, libQuery, savedLibIds]);

  const flashcards = activeCourse?.kit?.flashcards ?? [];
  const currentCard = flashcards[flashIdx] ?? null;

  return (
    <div className="study-hub">
      <Heading
        eyebrow={`Student World AI · ${isFr ? "Espace de suivi" : "Study Hub"}`}
        title={isFr ? "Suivi d’études & révisions interactives" : "Study Tracker & Interactive Learning"}
        description={
          isFr
            ? "Dépose ton programme de la semaine et tes cours (ou importe depuis la Bibliothèque) pour obtenir rappels, résumés, tableaux, schémas interactifs et QCM."
            : "Drop your weekly schedule and course documents (or import from the Library) for reminders, summaries, tables, interactive graphs, and quizzes."
        }
        action={
          <div className="heading-actions">
            <Btn kind="secondary" onClick={() => onNavigate("bibliotheque")}>
              <Sym>auto_stories</Sym> {isFr ? "Bibliothèque" : "Library"} ({shared.library.length})
            </Btn>
            <Btn kind="secondary" onClick={() => onNavigate("calendrier")}>
              <Sym>calendar_month</Sym> {isFr ? "Calendrier" : "Calendar"}
            </Btn>
            <Btn onClick={() => setShowAddTask(true)}>
              <Sym>add</Sym> {isFr ? "Ajouter au programme" : "Add session"}
            </Btn>
          </div>
        }
      />

      <section className="stats-grid study-kpi-row" aria-label={isFr ? "Statistiques d’étude" : "Study metrics"}>
        <article className="stat-card">
          <span className="stat-icon"><Sym>event_note</Sym></span>
          <span className="stat-label">{isFr ? "Programme semaine" : "Weekly sessions"}</span>
          <strong className="stat-value tabular-nums">{schedule.length}</strong>
          <span className="stat-detail">{isFr ? "séances & contrôles" : "sessions & tests"}</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon"><Sym>notification_important</Sym></span>
          <span className="stat-label">{isFr ? "À réviser / Pas compris" : "Need attention"}</span>
          <strong className="stat-value tabular-nums">{urgentItems.length}</strong>
          <span className="stat-detail">{isFr ? "rappels actifs" : "active reminders"}</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon"><Sym>menu_book</Sym></span>
          <span className="stat-label">{isFr ? "Cours interactifs" : "Course kits"}</span>
          <strong className="stat-value tabular-nums">{courses.length}</strong>
          <span className="stat-detail">{isFr ? "résumés, graphes & QCM" : "summaries & quizzes"}</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon"><Sym>verified</Sym></span>
          <span className="stat-label">{isFr ? "Maîtrise globale" : "Mastery rate"}</span>
          <strong className="stat-value tabular-nums">{masteryPct}%</strong>
          <span className="stat-detail">{masteredCount}/{totalTrackables || 0} {isFr ? "validés" : "mastered"}</span>
        </article>
      </section>

      {urgentItems.length > 0 && (
        <section className="card study-reminder-banner" aria-label={isFr ? "Rappels de révision" : "Revision reminders"}>
          <div className="study-reminder-lead">
            <span className="study-reminder-icon"><Sym>alarm_on</Sym></span>
            <div>
              <strong>
                {isFr
                  ? `Rappel : ${urgentItems.length} notion(s) ou contrôle(s) nécessitent ton attention cette semaine`
                  : `Reminder: ${urgentItems.length} item(s) need your attention this week`}
              </strong>
              <p className="muted small">
                {urgentItems.slice(0, 2).map((u) => `${u.kind} ${u.subject} (${u.topic})`).join(" · ")}
              </p>
            </div>
          </div>
          <div className="record-actions">
            <Btn
              kind="primary"
              onClick={() => {
                const first = urgentItems[0]!;
                setCourseSubject(first.subject);
                setCourseTitle(first.topic);
                setTab("cours");
              }}
            >
              {isFr ? "Préparer un QCM" : "Practice quiz"} →
            </Btn>
            <Btn kind="secondary" onClick={() => onNavigate("communaute")}>
              <Sym>volunteer_activism</Sym> {isFr ? "Entraide" : "Ask peers"}
            </Btn>
          </div>
        </section>
      )}

      <div className="study-mode-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "programme"}
          className={`study-mode-tab ${tab === "programme" ? "is-active" : ""}`}
          onClick={() => setTab("programme")}
        >
          <Sym>calendar_view_week</Sym>
          <span>{isFr ? "Programme de la semaine & Rappels" : "Weekly Schedule & Reminders"}</span>
          <b className="tabular-nums">{schedule.length}</b>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "cours"}
          className={`study-mode-tab ${tab === "cours" ? "is-active" : ""}`}
          onClick={() => setTab("cours")}
        >
          <Sym>psychology</Sym>
          <span>{isFr ? "Cours, Résumés, Graphes & QCM" : "Courses, Graphs & Quizzes"}</span>
          <b className="tabular-nums">{courses.length}</b>
        </button>
      </div>

      {tab === "programme" && (
        <div className="study-split">
          <section className="card study-ingest-card">
            <header className="st-card-head">
              <h3>{isFr ? "Déposer mon programme de la semaine" : "Upload weekly schedule"}</h3>
              <p>
                {isFr
                  ? "Importe ton emploi du temps ou liste tes cours, TD, contrôles et examens : l’espace planifie tes révisions et alimente ton calendrier."
                  : "Upload your timetable or paste your subjects and tests to auto-build revision reminders and calendar events."}
              </p>
            </header>

            <div className="form-stack">
              <div className="study-upload-bar">
                <label className="button button-secondary">
                  <Sym>upload_file</Sym> {isFr ? "Déposer PDF / DOCX / TXT" : "Upload PDF / DOCX / TXT"}
                  <input
                    ref={scheduleFileRef}
                    className="cache"
                    type="file"
                    accept=".pdf,.docx,.txt,.md,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={(e) => { void handleScheduleFile(e); }}
                  />
                </label>
                <Btn kind="quiet" onClick={() => setShowAddTask(true)}>
                  <Sym>add_task</Sym> {isFr ? "Saisie rapide" : "Quick add"}
                </Btn>
              </div>

              <Field label={isFr ? "Intitulé de la semaine (facultatif)" : "Week title (optional)"}>
                <input
                  value={scheduleTitle}
                  onChange={(e) => setScheduleTitle(e.target.value)}
                  placeholder={isFr ? "Ex. Semaine 12 — Partiels & TD" : "e.g. Week 12 — Midterms"}
                  maxLength={120}
                />
              </Field>

              <Field label={isFr ? "Contenu du programme / contrôles à venir" : "Schedule / upcoming tests"}>
                <textarea
                  rows={5}
                  value={scheduleInput}
                  onChange={(e) => setScheduleInput(e.target.value)}
                  maxLength={15000}
                  placeholder={
                    isFr
                      ? "Ex. Lundi 9h : Chimie organique (réactions acide-base, pas compris)\nMercredi : Contrôle d’algèbre linéaire\nVendredi : Exposé d’économie"
                      : "e.g. Mon 9am: Organic Chemistry\nWed: Linear Algebra test"
                  }
                />
              </Field>

              <div className="form-actions">
                <Btn disabled={busySchedule || !scheduleInput.trim()} onClick={() => { void handleAnalyzeSchedule(); }}>
                  <Sym>auto_awesome</Sym>{" "}
                  {busySchedule
                    ? (isFr ? "Analyse du programme…" : "Analyzing…")
                    : (isFr ? "Analyser & planifier les rappels" : "Analyze & schedule reminders")}
                </Btn>
              </div>

              {scheduleAdvice && <Notice>{scheduleAdvice}</Notice>}
            </div>
          </section>

          <section className="card study-list-card">
            <div className="section-title-row">
              <div>
                <p className="eyebrow">{isFr ? "Suivi actif" : "Active tracker"}</p>
                <h2>{isFr ? "Notions, contrôles & révisions" : "Topics, tests & revisions"}</h2>
              </div>
              <div className="filter-row" style={{ marginBottom: 0 }}>
                {([
                  ["all", isFr ? "Tout" : "All"],
                  ["urgent", isFr ? "À revoir" : "Review"],
                  ["exams", isFr ? "Contrôles" : "Tests"],
                  ["done", isFr ? "Maîtrisés" : "Done"],
                ] as const).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    className={`chip-button ${scheduleFilter === id ? "on" : ""}`}
                    onClick={() => setScheduleFilter(id)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {filteredSchedule.length ? (
              <div className="study-task-list">
                {filteredSchedule.map((item) => {
                  const meta = MASTERY_META[item.mastery];
                  return (
                    <article key={item.id} className="study-task-row">
                      <div className="study-task-main">
                        <div className="study-task-meta">
                          <span>{item.kind}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{item.dayOrDate}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.subject}</span>
                        </div>
                        <h4>{item.topic}</h4>
                        {item.notes && <p className="muted small">{item.notes}</p>}
                      </div>

                      <div className="study-task-controls">
                        <select
                          aria-label={isFr ? "Niveau de maîtrise" : "Mastery level"}
                          className={`study-mastery-select is-${meta.tone}`}
                          value={item.mastery}
                          onChange={(e) => setScheduleMastery(item.id, e.target.value as StudyMastery)}
                        >
                          {(Object.keys(MASTERY_META) as StudyMastery[]).map((m) => (
                            <option key={m} value={m}>
                              {isFr ? MASTERY_META[m].label : MASTERY_META[m].labelEn}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          className="icon-button"
                          title={isFr ? "Réviser / QCM sur cette notion" : "Study / Quiz"}
                          onClick={() => {
                            setCourseSubject(item.subject);
                            setCourseTitle(item.topic);
                            setCourseText(`${item.subject} — ${item.topic}\n${item.notes || ""}`);
                            setTab("cours");
                          }}
                        >
                          <Sym>quiz</Sym>
                        </button>

                        <button
                          type="button"
                          className="icon-button"
                          title={isFr ? "Ajouter au Calendrier" : "Add to Calendar"}
                          onClick={() => syncItemToCalendar(item)}
                        >
                          <Sym>event_available</Sym>
                        </button>

                        {item.mastery === "non-compris" && (
                          <button
                            type="button"
                            className="icon-button"
                            title={isFr ? "Demander de l’aide à la communauté" : "Ask community for help"}
                            onClick={() => onNavigate("communaute")}
                          >
                            <Sym>volunteer_activism</Sym>
                          </button>
                        )}

                        <button
                          type="button"
                          className="icon-button danger-icon"
                          title={isFr ? "Supprimer" : "Delete"}
                          onClick={() => removeScheduleItem(item.id)}
                        >
                          <Sym>delete_outline</Sym>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <Empty
                icon="event_note"
                title={isFr ? "Ton programme de suivi est vide" : "Your weekly tracker is empty"}
                text={
                  isFr
                    ? "Dépose ton emploi du temps à gauche ou ajoute manuellement un contrôle ou chapitre à réviser."
                    : "Upload your weekly timetable or add a topic manually to get smart reminders."
                }
                action={<Btn kind="secondary" onClick={() => setShowAddTask(true)}>{isFr ? "Ajouter une séance" : "Add session"}</Btn>}
              />
            )}
          </section>
        </div>
      )}

      {tab === "cours" && (
        <div className="study-courses-layout">
          <aside className="study-courses-rail">
            <section className="card">
              <header className="st-card-head">
                <h3>{isFr ? "Nouveau cours à travailler" : "Analyze a course"}</h3>
                <p>{isFr ? "Dépose un support de cours ou importe depuis la Bibliothèque." : "Upload a file or import directly from the Library."}</p>
              </header>

              <form className="form-stack" onSubmit={(e) => { void handleCreateCourseKit(e); }}>
                <div className="study-upload-bar">
                  <label className="button button-secondary">
                    <Sym>upload_file</Sym> {isFr ? "Fichier cours" : "Course file"}
                    <input
                      ref={courseFileRef}
                      className="cache"
                      type="file"
                      accept=".pdf,.docx,.txt,.md,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={(e) => { void handleCourseFile(e); }}
                    />
                  </label>
                  <Btn kind="secondary" onClick={() => setShowLibModal(true)}>
                    <Sym>auto_stories</Sym> {isFr ? "Bibliothèque" : "Library"}
                  </Btn>
                </div>

                {courseSourceName && (
                  <div className="study-source-line">
                    <Sym>description</Sym>
                    <span>{courseSourceName}</span>
                  </div>
                )}

                <Field label={isFr ? "Titre du chapitre / cours" : "Course title"}>
                  <input
                    value={courseTitle}
                    onChange={(e) => setCourseTitle(e.target.value)}
                    required
                    maxLength={140}
                    placeholder={isFr ? "Ex. Cinétique chimique & catalyse" : "e.g. Chemical Kinetics"}
                  />
                </Field>

                <Field label={isFr ? "Matière" : "Subject"}>
                  <input
                    value={courseSubject}
                    onChange={(e) => setCourseSubject(e.target.value)}
                    maxLength={100}
                    placeholder={isFr ? "Ex. Chimie, Droit, Algèbre…" : "e.g. Chemistry, Law…"}
                  />
                </Field>

                <Field label={isFr ? "Texte ou notes du cours" : "Course content / notes"}>
                  <textarea
                    rows={5}
                    value={courseText}
                    onChange={(e) => setCourseText(e.target.value)}
                    required
                    maxLength={24000}
                    placeholder={isFr ? "Colle le cours ou charge un fichier ci-dessus…" : "Paste course content or load a file above…"}
                  />
                </Field>

                <Btn type="submit" disabled={busyCourse}>
                  <Sym>auto_awesome</Sym>{" "}
                  {busyCourse
                    ? (isFr ? "Création du kit interactif…" : "Building study kit…")
                    : (isFr ? "Générer résumé, graphe & QCM" : "Generate summary, graph & quiz")}
                </Btn>
              </form>
            </section>

            {courses.length > 0 && (
              <section className="card">
                <p className="eyebrow">{isFr ? "Mes cours étudiés" : "Saved course kits"} ({courses.length})</p>
                <div className="study-course-nav">
                  {courses.map((c) => {
                    const isSel = c.id === activeCourse?.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`study-course-pill ${isSel ? "is-active" : ""}`}
                        onClick={() => {
                          setSelectedCourseId(c.id);
                          setFlashIdx(0);
                          setFlashFlipped(false);
                        }}
                      >
                        <strong>{c.title}</strong>
                        <small>
                          {c.subject}
                          {c.lastScore ? ` · QCM ${c.lastScore.correct}/${c.lastScore.total}` : ""}
                        </small>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </aside>

          <section className="card study-workbench">
            {activeCourse && activeCourse.kit ? (
              <>
                <header className="study-wb-head">
                  <div>
                    <p className="eyebrow">
                      {activeCourse.subject}
                      {activeCourse.sourceKind === "library" ? ` · ${isFr ? "Depuis Bibliothèque" : "From Library"}` : ""}
                      {` · ${dateLabel(activeCourse.updatedAt, language)}`}
                    </p>
                    <h2>{activeCourse.title}</h2>
                  </div>
                  <div className="record-actions">
                    <select
                      aria-label={isFr ? "Statut du cours" : "Course mastery"}
                      className={`study-mastery-select is-${MASTERY_META[activeCourse.mastery].tone}`}
                      value={activeCourse.mastery}
                      onChange={(e) => setCourseMastery(activeCourse.id, e.target.value as StudyMastery)}
                    >
                      {(Object.keys(MASTERY_META) as StudyMastery[]).map((m) => (
                        <option key={m} value={m}>
                          {isFr ? MASTERY_META[m].label : MASTERY_META[m].labelEn}
                        </option>
                      ))}
                    </select>
                    <Btn kind="quiet" disabled={busyCourse} onClick={() => { void handleRegenerateCourseKit(activeCourse); }}>
                      <Sym>refresh</Sym> {isFr ? "Actualiser" : "Refresh"}
                    </Btn>
                    <button
                      type="button"
                      className="icon-button danger-icon"
                      aria-label={isFr ? "Supprimer ce cours" : "Delete course"}
                      onClick={() => deleteCourse(activeCourse.id)}
                    >
                      <Sym>delete_outline</Sym>
                    </button>
                  </div>
                </header>

                <div className="study-subtabs" role="tablist">
                  {([
                    ["resume", "summarize", isFr ? "Résumé" : "Summary"],
                    ["tableaux", "table_chart", isFr ? "Tableaux" : "Tables"],
                    ["graphe", "hub", isFr ? "Graphe & Labo" : "Graph & Lab"],
                    ["flashcards", "style", isFr ? "Flashcards" : "Flashcards"],
                    ["qcm", "quiz", isFr ? "QCM interactif" : "Interactive Quiz"],
                  ] as const).map(([id, icon, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={kitTab === id}
                      className={`study-subtab ${kitTab === id ? "is-active" : ""}`}
                      onClick={() => setKitTab(id)}
                    >
                      <Sym>{icon}</Sym>
                      <span>{lbl}</span>
                    </button>
                  ))}
                </div>

                {kitTab === "resume" && (
                  <div className="study-kit-pane">
                    <div className="study-summary-prose">
                      {activeCourse.kit.summary.split(/\n+/).map((para, i) => (
                        <p key={i}>{para}</p>
                      ))}
                    </div>
                    {activeCourse.kit.keyTakeaways.length > 0 && (
                      <div className="study-takeaways">
                        <h4>{isFr ? "Points essentiels pour l’examen" : "Key exam takeaways"}</h4>
                        <ul>
                          {activeCourse.kit.keyTakeaways.map((point, idx) => (
                            <li key={idx}>{point}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="study-cross-actions">
                      <Btn kind="secondary" onClick={() => setKitTab("graphe")}>
                        <Sym>hub</Sym> {isFr ? "Explorer le graphe & la manette" : "Open graph & lab"}
                      </Btn>
                      <Btn onClick={() => setKitTab("qcm")}>
                        <Sym>quiz</Sym> {isFr ? "Passer au QCM interactif" : "Start interactive quiz"} →
                      </Btn>
                    </div>
                  </div>
                )}

                {kitTab === "tableaux" && (
                  <div className="study-kit-pane">
                    {activeCourse.kit.tables.length ? (
                      activeCourse.kit.tables.map((table, tIdx) => (
                        <div key={tIdx} className="study-table-block">
                          <h4>{table.title}</h4>
                          <div className="table-wrap">
                            <table className="data-table">
                              <thead>
                                <tr>
                                  {table.headers.map((h, hi) => (
                                    <th key={hi}>{h}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {table.rows.map((row, ri) => (
                                  <tr key={ri}>
                                    {row.map((cell, ci) => (
                                      <td key={ci}>{cell}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))
                    ) : (
                      <Empty
                        icon="table_chart"
                        title={isFr ? "Aucun tableau généré" : "No comparison table yet"}
                        text={isFr ? "Relance l’analyse pour extraire des tableaux récapitulatifs." : "Regenerate to extract summary tables."}
                      />
                    )}
                  </div>
                )}

                {kitTab === "graphe" && (
                  <div className="study-kit-pane">
                    <div className="study-pane-subhead">
                      <h4>{activeCourse.kit.graph.title}</h4>
                      <span className="muted small">
                        {isFr ? "Clique sur chaque nœud pour afficher la règle, la formule et les liens." : "Click any node to inspect details and formulas."}
                      </span>
                    </div>
                    <InteractiveConceptGraph kit={activeCourse.kit} isFr={isFr} />
                    <InteractiveSimulator kit={activeCourse.kit} isFr={isFr} />
                  </div>
                )}

                {kitTab === "flashcards" && (
                  <div className="study-kit-pane">
                    {currentCard ? (
                      <div className="study-flash-wrap">
                        <div className="study-quiz-progress-head">
                          <span className="tabular-nums">
                            {isFr ? "Carte" : "Card"} {flashIdx + 1} / {flashcards.length}
                          </span>
                          <span className="muted small">
                            {isFr ? "Clique sur la carte pour révéler la réponse" : "Click card to flip"}
                          </span>
                        </div>
                        <button
                          type="button"
                          className={`study-flashcard ${flashFlipped ? "is-flipped" : ""}`}
                          onClick={() => setFlashFlipped((v) => !v)}
                        >
                          <span className="study-flash-side">
                            {flashFlipped ? (isFr ? "Réponse" : "Answer") : (isFr ? "Question" : "Prompt")}
                          </span>
                          <strong>{flashFlipped ? currentCard.back : currentCard.front}</strong>
                          <small>{flashFlipped ? (isFr ? "Cliquer pour masquer" : "Click to flip back") : (isFr ? "Cliquer pour voir la réponse" : "Click to reveal")}</small>
                        </button>
                        <div className="study-flash-nav">
                          <Btn
                            kind="secondary"
                            disabled={flashIdx <= 0}
                            onClick={() => {
                              setFlashIdx((i) => Math.max(0, i - 1));
                              setFlashFlipped(false);
                            }}
                          >
                            ← {isFr ? "Précédente" : "Previous"}
                          </Btn>
                          <Btn
                            disabled={flashIdx >= flashcards.length - 1}
                            onClick={() => {
                              setFlashIdx((i) => Math.min(flashcards.length - 1, i + 1));
                              setFlashFlipped(false);
                            }}
                          >
                            {isFr ? "Suivante" : "Next"} →
                          </Btn>
                        </div>
                      </div>
                    ) : (
                      <Empty icon="style" title={isFr ? "Aucune flashcard" : "No flashcards"} text={isFr ? "Actualise ce cours pour générer des cartes mémoire." : "Refresh to build flashcards."} />
                    )}
                  </div>
                )}

                {kitTab === "qcm" && (
                  <div className="study-kit-pane">
                    <InteractiveQuiz
                      course={activeCourse}
                      isFr={isFr}
                      busy={busyCourse}
                      onRegenerate={() => { void handleRegenerateCourseKit(activeCourse); }}
                      onFinished={(correct, total) => {
                        const mastery: StudyMastery = correct / Math.max(1, total) >= 0.8 ? "maitrise" : "a-reviser";
                        updateData((curr) => ({
                          ...curr,
                          studyCourses: (curr.studyCourses ?? []).map((c) =>
                            c.id === activeCourse.id
                              ? { ...c, mastery, lastScore: { correct, total, at: new Date().toISOString() } }
                              : c,
                          ),
                        }));
                        notify(
                          isFr
                            ? `QCM terminé : ${correct}/${total} bonnes réponses !`
                            : `Quiz complete: ${correct}/${total}!`,
                        );
                      }}
                    />
                  </div>
                )}
              </>
            ) : (
              <Empty
                icon="psychology"
                title={isFr ? "Dépose ton premier cours à gauche" : "Add your first course on the left"}
                text={
                  isFr
                    ? "Tu peux importer un fichier PDF/DOCX, coller tes notes, ou choisir un livre déjà déposé dans la Bibliothèque."
                    : "Upload a PDF/DOCX, paste lecture notes, or pick any resource directly from the Library."
                }
                action={<Btn kind="secondary" onClick={() => setShowLibModal(true)}><Sym>auto_stories</Sym> {isFr ? "Choisir dans la Bibliothèque" : "Pick from Library"}</Btn>}
              />
            )}
          </section>
        </div>
      )}

      {showAddTask && (
        <Modal title={isFr ? "Ajouter au programme de la semaine" : "Add to weekly schedule"} onClose={() => setShowAddTask(false)}>
          <form className="form-stack" onSubmit={addManualScheduleItem}>
            <div className="form-grid">
              <Field label={isFr ? "Matière" : "Subject"}>
                <input name="subject" required maxLength={80} placeholder={isFr ? "Ex. Chimie organique" : "e.g. Organic Chemistry"} />
              </Field>
              <Field label={isFr ? "Type" : "Type"}>
                <select name="kind" defaultValue="Contrôle">
                  <option value="Cours">Cours</option>
                  <option value="Contrôle">Contrôle</option>
                  <option value="Examen">Examen</option>
                  <option value="TD / TP">TD / TP</option>
                  <option value="Révision">Révision</option>
                </select>
              </Field>
            </div>
            <Field label={isFr ? "Chapitre ou notion" : "Topic / Chapter"}>
              <input name="topic" required maxLength={140} placeholder={isFr ? "Ex. Équilibres acido-basiques et pH" : "e.g. Acid-base equilibria"} />
            </Field>
            <div className="form-grid">
              <Field label={isFr ? "Date ou jour" : "Date or day"}>
                <input name="dayOrDate" type="date" defaultValue={todayIso()} />
              </Field>
              <Field label={isFr ? "Compréhension actuelle" : "Understanding"}>
                <select name="mastery" defaultValue="a-reviser">
                  <option value="non-compris">{isFr ? "Pas compris (rappel prioritaire)" : "Not understood"}</option>
                  <option value="a-reviser">{isFr ? "À réviser" : "To review"}</option>
                  <option value="en-cours">{isFr ? "En cours" : "In progress"}</option>
                  <option value="maitrise">{isFr ? "Maîtrisé" : "Mastered"}</option>
                </select>
              </Field>
            </div>
            <Field label={isFr ? "Remarques (facultatif)" : "Notes (optional)"}>
              <textarea name="notes" rows={2} maxLength={300} />
            </Field>
            <div className="form-actions">
              <Btn kind="secondary" onClick={() => setShowAddTask(false)}>{isFr ? "Annuler" : "Cancel"}</Btn>
              <Btn type="submit">{isFr ? "Enregistrer & synchroniser" : "Save & sync"}</Btn>
            </div>
          </form>
        </Modal>
      )}

      {showLibModal && (
        <Modal title={isFr ? "Importer depuis la Bibliothèque" : "Import from Library"} onClose={() => setShowLibModal(false)}>
          <div className="form-stack">
            <label className="search-field" style={{ maxWidth: "100%", marginBottom: 0 }}>
              <Sym>search</Sym>
              <input
                value={libQuery}
                onChange={(e) => setLibQuery(e.target.value)}
                placeholder={isFr ? "Filtrer par titre, matière ou auteur…" : "Filter by title, subject, author…"}
              />
            </label>
            {sortedLibrary.length ? (
              <div className="record-list" style={{ maxHeight: "360px", overflowY: "auto" }}>
                {sortedLibrary.slice(0, 30).map((item) => {
                  const cat = [...BUILTIN_CATEGORIES, ...shared.categories].find((c) => c.id === item.categoryId);
                  return (
                    <article key={item.id} className="record-card">
                      <span className="record-icon"><Sym>{cat?.icon ?? "auto_stories"}</Sym></span>
                      <div className="record-details">
                        <h3>{item.title}</h3>
                        <p>{item.subject || item.author} · {sizeLabel(item.fileSize)}</p>
                        {savedLibIds.includes(item.id) && <small>{isFr ? "Dans ton espace" : "Saved in your workspace"}</small>}
                      </div>
                      <Btn kind="secondary" onClick={() => { void importLibraryItem(item); }}>
                        {isFr ? "Étudier" : "Study"}
                      </Btn>
                    </article>
                  );
                })}
              </div>
            ) : (
              <Empty
                icon="auto_stories"
                title={isFr ? "Aucun document trouvé" : "No documents found"}
                text={isFr ? "Dépose d’abord des supports dans la Bibliothèque ou importe un fichier depuis ton appareil." : "Upload documents to the Library first or upload from your device."}
                action={<Btn onClick={() => { setShowLibModal(false); onNavigate("bibliotheque"); }}>{isFr ? "Ouvrir la Bibliothèque" : "Open Library"}</Btn>}
              />
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
