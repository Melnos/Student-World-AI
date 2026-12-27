import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { makeId, prefsOf } from "./accounts";
import type { Account, LibraryItem, Shared } from "./accounts";
import { sizeLabel } from "./blobs";
import { BUILTIN_CATEGORIES } from "./Library";
import {
  analyzeWeeklySchedule,
  extractLibraryDocumentText,
  extractStudyFiles,
  generateCourseKit,
} from "./studyService";
import type { StudyFocus } from "./studyService";
import type {
  AppData,
  CalendarEntry,
  PageId,
  StudyCourse,
  StudyCourseKit,
  StudyCourseSource,
  StudyMastery,
  StudyScheduleItem,
} from "./types";
import { Btn, Empty, Field, Modal, Notice, Sym, dateLabel } from "./ui";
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

type SelectedPhoto = {
  id: string;
  name: string;
  previewUrl: string;
  base64: string;
  mimeType: string;
};

type CourseFileAttachment = {
  id: string;
  name: string;
  kind: "upload" | "library";
  text: string;
  libraryItemId?: string;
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
        text={isFr ? "Actualise le cours pour générer une carte conceptuelle." : "Refresh the course kit to generate a concept map."}
      />
    );
  }

  const width = 660;
  const height = 330;
  const cx = width / 2;
  const cy = height / 2;
  const rx = nodes.length <= 3 ? 165 : 225;
  const ry = nodes.length <= 3 ? 82 : 114;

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
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} markerEnd="url(#study-arrow)" />
                {edge.relation && isHighlighted && (
                  <text x={mx} y={my - 6} textAnchor="middle" className="study-edge-label">
                    {edge.relation.slice(0, 24)}
                  </text>
                )}
              </g>
            );
          })}
          {nodes.map((node, idx) => {
            const pt = coords.get(node.id);
            if (!pt) return null;
            const isSelected = node.id === activeNode?.id;
            const label = node.label.length > 20 ? `${node.label.slice(0, 18)}…` : node.label;
            const boxW = Math.min(164, Math.max(104, label.length * 7.5 + 24));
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
                <text x={0} y={-4} textAnchor="middle" className="study-node-idx">0{idx + 1}</text>
                <text x={0} y={11} textAnchor="middle" className="study-node-title">{label}</text>
              </g>
            );
          })}
        </svg>
      </div>

      {activeNode && (
        <aside className="study-graph-inspector">
          <p className="eyebrow">{activeNode.group || (isFr ? "Notion" : "Concept")}</p>
          <h4>{activeNode.label}</h4>
          <p>{activeNode.summary || (isFr ? "Touche un autre nœud du schéma pour voir ses liens." : "Tap another node to inspect its connections.")}</p>
          {activeNode.formula && <code className="study-formula-box">{activeNode.formula}</code>}
          {connected.length > 0 && (
            <div className="study-links-list">
              <strong>{isFr ? "Liens clés" : "Key links"}</strong>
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

function InteractiveSimulator({ kit, isFr }: { kit: StudyCourseKit; isFr: boolean }) {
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
          <p className="eyebrow">{isFr ? "Manette interactive" : "Interactive Lab"}</p>
          <h3>{lab.title}</h3>
          <p className="muted small">{lab.subtitle}</p>
        </div>
        {stages.length > 1 && (
          <div className="study-lab-controls">
            <Btn kind="secondary" disabled={stageIdx <= 0} onClick={() => setStageIdx((i) => Math.max(0, i - 1))}>←</Btn>
            <span className="tabular-nums study-step-counter">{stageIdx + 1} / {stages.length}</span>
            <Btn kind="secondary" disabled={stageIdx >= stages.length - 1} onClick={() => setStageIdx((i) => Math.min(stages.length - 1, i + 1))}>→</Btn>
          </div>
        )}
      </div>

      {stages.length > 0 && (
        <div className="study-stage-tabs" role="tablist">
          {stages.map((st, idx) => (
            <button
              key={`${st.title}-${idx}`}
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
            <label htmlFor="study-lab-slider"><strong>{param.name}</strong></label>
            <span className="tabular-nums study-slider-readout">{paramValue} {param.unit}</span>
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
                  ? isFr ? "Zone d’équilibre" : "Equilibrium"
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
        text={isFr ? "Génère des questions interactives à partir de ce cours." : "Generate interactive questions from this course."}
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
      const correctCount = questions.reduce((sum, q, i) => (answers[i] === q.correctIndex ? sum + 1 : sum), 0);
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
            <p className="eyebrow">{isFr ? "Bilan du QCM" : "Quiz result"}</p>
            <h3>{score} / {questions.length} {isFr ? "bonnes réponses" : "correct"}</h3>
            <p className="muted small">
              {pct >= 80
                ? isFr ? "Très bien assimilé." : "Well mastered."
                : pct >= 50
                  ? isFr ? "Bon progrès ! Revois les points manqués." : "Good progress!"
                  : isFr ? "Relis le résumé et réessaie." : "Review the summary and retry."}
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
                <p className="small">{isFr ? "Réponse :" : "Answer:"} <b>{q.options[q.correctIndex]}</b></p>
                <p className="muted small">{q.explanation}</p>
              </article>
            );
          })}
        </div>

        <div className="record-actions">
          <Btn onClick={resetQuiz}><Sym>replay</Sym> {isFr ? "Refaire" : "Retry"}</Btn>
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
        <span className="tabular-nums">{isFr ? "Question" : "Question"} {idx + 1} / {questions.length}</span>
        <span className="muted small">{isFr ? "Touche une option pour vérifier" : "Tap an option"}</span>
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
              {isRevealed && isRightOption && <span className="study-opt-tag is-ok"><Sym>check_circle</Sym></span>}
              {isRevealed && isChosen && !isRightOption && <span className="study-opt-tag is-bad"><Sym>cancel</Sym></span>}
            </button>
          );
        })}
      </div>

      {isRevealed && (
        <div className={`feedback-box ${isCorrect ? "correct" : "incorrect"}`} role="status">
          <Sym>{isCorrect ? "check_circle" : "lightbulb"}</Sym>
          <div>
            <strong>{isCorrect ? (isFr ? "Exact !" : "Correct!") : (isFr ? "Explication :" : "Explanation:")}</strong>
            <p style={{ margin: "4px 0 0" }}>{current.explanation}</p>
          </div>
        </div>
      )}

      <div className="study-quiz-foot">
        <Btn kind="quiet" onClick={resetQuiz}>{isFr ? "Recommencer" : "Restart"}</Btn>
        <Btn disabled={!isRevealed} onClick={handleNext}>
          {idx + 1 >= questions.length ? (isFr ? "Voir le bilan" : "Results") : (isFr ? "Suivante" : "Next")} →
        </Btn>
      </div>
    </div>
  );
}

export default function StudyHub({ account, shared, data, updateData, notify, onNavigate, context = "" }: Props) {
  const { language } = useLanguage();
  const isFr = language === "fr";
  // Open directly on courses & summaries for a clearer, calmer learning space
  const [tab, setTab] = useState<"cours" | "programme">("cours");
  const [scheduleFilter, setScheduleFilter] = useState<"all" | "urgent" | "exams" | "done">("all");

  // Schedule uploader state (modal-based with inline progress/error & multi-photo support)
  const [showScheduleImporter, setShowScheduleImporter] = useState(false);
  const [scheduleTitle, setScheduleTitle] = useState("");
  const [scheduleInput, setScheduleInput] = useState("");
  const [schedulePhotos, setSchedulePhotos] = useState<SelectedPhoto[]>([]);
  const [scheduleAdvice, setScheduleAdvice] = useState("");
  const [scheduleStatus, setScheduleStatus] = useState("");
  const [scheduleError, setScheduleError] = useState("");
  const [busySchedule, setBusySchedule] = useState(false);
  const [showAddTask, setShowAddTask] = useState(false);

  // Course composer state (supports multiple files + multiple photos + library + user notes/instructions)
  const [showCourseImporter, setShowCourseImporter] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseTitle, setCourseTitle] = useState("");
  const [courseSubject, setCourseSubject] = useState(account.student?.field || "");
  const [courseNotes, setCourseNotes] = useState("");
  const [courseFiles, setCourseFiles] = useState<CourseFileAttachment[]>([]);
  const [coursePhotos, setCoursePhotos] = useState<SelectedPhoto[]>([]);
  const [courseFocus, setCourseFocus] = useState<StudyFocus>("full");
  const [courseStatus, setCourseStatus] = useState("");
  const [courseError, setCourseError] = useState("");
  const [busyCourse, setBusyCourse] = useState(false);
  const [showLibModal, setShowLibModal] = useState(false);
  const [libQuery, setLibQuery] = useState("");

  // Active workbench state
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [kitTab, setKitTab] = useState<"resume" | "tableaux" | "graphe" | "flashcards" | "qcm">("resume");
  const [flashIdx, setFlashIdx] = useState(0);
  const [flashFlipped, setFlashFlipped] = useState(false);

  const scheduleFileRef = useRef<HTMLInputElement>(null);
  const scheduleCameraRef = useRef<HTMLInputElement>(null);
  const scheduleFolderRef = useRef<HTMLInputElement>(null);
  const courseFileRef = useRef<HTMLInputElement>(null);
  const courseCameraRef = useRef<HTMLInputElement>(null);
  const courseFolderRef = useRef<HTMLInputElement>(null);
  const handledContextRef = useRef<string>("");

  const schedule = data.studySchedule ?? [];
  const courses = data.studyCourses ?? [];
  const activeCourse = courses.find((c) => c.id === selectedCourseId) ?? courses[0] ?? null;
  const savedLibIds = prefsOf(account).savedLibraryIds ?? [];

  const subjectSuggestions = useMemo(() => {
    const set = new Set<string>();
    if (account.student?.field) set.add(account.student.field);
    courses.forEach((c) => { if (c.subject) set.add(c.subject); });
    schedule.forEach((s) => { if (s.subject) set.add(s.subject); });
    return Array.from(set).slice(0, 12);
  }, [account.student?.field, courses, schedule]);

  const urgentItems = useMemo(
    () => schedule.filter((s) => s.mastery === "non-compris" || s.mastery === "a-reviser" || s.kind === "Contrôle" || s.kind === "Examen"),
    [schedule],
  );
  const masteredCount = schedule.filter((s) => s.mastery === "maitrise").length + courses.filter((c) => c.mastery === "maitrise").length;
  const totalTrackables = schedule.length + courses.length;
  const masteryPct = totalTrackables > 0 ? Math.round((masteredCount / totalTrackables) * 100) : 0;

  function resetCourseComposer() {
    setEditingCourseId(null);
    setCourseTitle("");
    setCourseSubject(account.student?.field || "");
    setCourseNotes("");
    setCourseFiles([]);
    setCoursePhotos([]);
    setCourseFocus("full");
    setCourseError("");
    setCourseStatus("");
  }

  function openNewCourseComposer(prefill?: { subject?: string; title?: string; notes?: string }) {
    resetCourseComposer();
    if (prefill?.subject) setCourseSubject(prefill.subject);
    if (prefill?.title) setCourseTitle(prefill.title);
    if (prefill?.notes) setCourseNotes(prefill.notes);
    setShowCourseImporter(true);
  }

  function openEnrichCourseComposer(course: StudyCourse) {
    setEditingCourseId(course.id);
    setCourseTitle(course.title);
    setCourseSubject(course.subject);
    setCourseNotes(course.instructions || "");
    setCourseFiles(
      course.excerpt.trim()
        ? [{ id: makeId(), name: isFr ? "Contenu précédent du cours" : "Previous course content", kind: course.libraryItemId ? "library" : "upload", text: course.excerpt, ...(course.libraryItemId ? { libraryItemId: course.libraryItemId } : {}) }]
        : [],
    );
    setCoursePhotos([]);
    setCourseFocus("full");
    setCourseError("");
    setCourseStatus("");
    setShowCourseImporter(true);
  }

  useEffect(() => {
    if (!context.startsWith("lib:")) {
      handledContextRef.current = "";
      return;
    }
    if (handledContextRef.current === context) return;
    handledContextRef.current = context;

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
    void importLibraryItem(libItem, true);
  }, [context]);

  async function handleScheduleFile(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (!files.length) return;
    setBusySchedule(true);
    setScheduleError("");
    setScheduleStatus(isFr ? "Lecture de vos fichiers…" : "Reading your files…");
    try {
      const result = await extractStudyFiles(files);
      if (result.photos.length) {
        setSchedulePhotos((prev) => {
          const next = [...prev, ...result.photos.map((p) => ({ ...p, id: makeId() }))].slice(0, 4);
          return next;
        });
      }
      setScheduleTitle((prev) => prev || result.label);
      if (result.text) {
        setScheduleInput((prev) => (prev.trim() ? `${prev.trim()}\n\n${result.text}` : result.text));
      }
      notify(
        result.photos.length && !result.text
          ? (isFr ? `${result.photos.length} photo(s) ajoutée(s) !` : `${result.photos.length} photo(s) added!`)
          : (isFr ? `${result.fileCount} document(s) chargé(s).` : `Loaded ${result.fileCount} file(s).`),
      );
    } catch (err) {
      const msg = toUserErrorMessage(err, language, "upload");
      setScheduleError(msg);
      notify(msg);
    } finally {
      setBusySchedule(false);
      setScheduleStatus("");
    }
  }

  async function handleAnalyzeSchedule() {
    if (!scheduleInput.trim() && !schedulePhotos.length) {
      setScheduleError(isFr ? "Ajoute au moins une photo, un fichier ou du texte." : "Add a photo, file, or text schedule.");
      return;
    }
    setBusySchedule(true);
    setScheduleError("");
    setScheduleStatus(isFr ? "Analyse de votre emploi du temps…" : "Analyzing your schedule…");
    try {
      const result = await analyzeWeeklySchedule({
        title: scheduleTitle || (isFr ? "Programme de la semaine" : "Weekly schedule"),
        content: scheduleInput,
        language,
        ...(schedulePhotos.length
          ? { images: schedulePhotos.map((p) => ({ base64: p.base64, mimeType: p.mimeType })) }
          : {}),
      });
      if (!result.items.length) {
        setScheduleError(isFr ? "Aucun créneau détecté sur ce support. Ajoute plus de détails ou une photo plus nette." : "No sessions detected.");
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
          notes: i.notes || "Suivi d’études",
        }));

      updateData((curr) => ({
        ...curr,
        studySchedule: [...newItems, ...(curr.studySchedule ?? [])],
        calendarEntries: [...newCalEntries, ...curr.calendarEntries],
      }));
      setScheduleAdvice(result.advice);
      setScheduleInput("");
      setScheduleTitle("");
      setSchedulePhotos([]);
      setScheduleError("");
      setShowScheduleImporter(false);
      notify(
        isFr
          ? `${newItems.length} séance(s) ajoutées (${newCalEntries.length} échéance(s) au calendrier).`
          : `${newItems.length} session(s) added.`,
      );
    } catch (err) {
      const msg = toUserErrorMessage(err, language, "assistant");
      setScheduleError(msg);
      notify(msg);
    } finally {
      setBusySchedule(false);
      setScheduleStatus("");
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
    notify(isFr ? "Séance ajoutée au programme." : "Added to weekly schedule.");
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
    notify(isFr ? `Ajouté à Mon calendrier (${entry.date}).` : "Synced to your calendar.");
  }

  async function handleCourseFile(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (!files.length) return;
    setBusyCourse(true);
    setCourseError("");
    setCourseStatus(isFr ? "Préparation des photos et lecture des documents…" : "Preparing photos and reading documents…");
    try {
      const result = await extractStudyFiles(files);
      if (result.photos.length) {
        setCoursePhotos((prev) => {
          const room = Math.max(0, 4 - prev.length);
          const toAdd = result.photos.slice(0, room).map((p) => ({ ...p, id: makeId() }));
          return [...prev, ...toAdd];
        });
      }
      if (result.files.length) {
        setCourseFiles((prev) => [
          ...prev,
          ...result.files.map((f) => ({ id: makeId(), name: f.name, kind: "upload" as const, text: f.text })),
        ]);
      } else if (result.text) {
        setCourseFiles((prev) => [
          ...prev,
          { id: makeId(), name: result.label, kind: "upload", text: result.text },
        ]);
      }
      setCourseTitle((prev) => prev || result.label);
      const addedCount = result.photos.length + result.files.length;
      if (result.skippedCount > 0) {
        notify(isFr ? `${addedCount} ajouté(s) (${result.skippedCount} ignoré(s)).` : `${addedCount} added.`);
      } else {
        notify(isFr ? `${addedCount} élément(s) ajouté(s) à ce cours.` : `${addedCount} item(s) added.`);
      }
    } catch (err) {
      const msg = toUserErrorMessage(err, language, "upload");
      setCourseError(msg);
      notify(msg);
    } finally {
      setBusyCourse(false);
      setCourseStatus("");
    }
  }

  async function importLibraryItem(item: LibraryItem, startFresh = false) {
    setShowLibModal(false);
    if (startFresh) resetCourseComposer();
    setShowCourseImporter(true);
    setBusyCourse(true);
    setCourseError("");
    setCourseStatus(isFr ? `Ouverture de « ${item.title} »…` : `Loading “${item.title}”…`);
    try {
      const text = await extractLibraryDocumentText(item.id, item.fileName, `${item.title} — ${item.subject}. ${item.description}`);
      setCourseFiles((prev) => {
        if (prev.some((f) => f.libraryItemId === item.id)) return prev;
        return [...prev, { id: makeId(), name: item.title, kind: "library", text, libraryItemId: item.id }];
      });
      setCourseTitle((prev) => prev || item.title);
      setCourseSubject((prev) => prev || item.subject || account.student?.field || "");
      notify(isFr ? `« ${item.title} » ajouté ! Tu peux encore ajouter d’autres notes ou photos.` : `Added “${item.title}”! You can add more notes or photos.`);
    } catch (err) {
      const msg = toUserErrorMessage(err, language, "upload");
      setCourseError(msg);
      notify(msg);
    } finally {
      setBusyCourse(false);
      setCourseStatus("");
    }
  }

  async function handleCreateCourseKit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busyCourse) return;
    setCourseError("");

    const filesText = courseFiles
      .map((f) => `=== ${f.name} ===\n${f.text.trim()}`)
      .filter(Boolean)
      .join("\n\n");
    const notesTrimmed = courseNotes.trim();
    const combinedContent = [filesText, notesTrimmed ? `=== Notes personnelles ===\n${notesTrimmed}` : ""]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 20000);

    if (!combinedContent.trim() && !coursePhotos.length) {
      setCourseError(
        isFr
          ? "Ajoute au moins une photo, un document (PDF/DOCX/TXT), un fichier de la Bibliothèque ou écris quelques notes."
          : "Add at least one photo, document, library item, or some notes.",
      );
      return;
    }

    const fallbackTitle =
      courseFiles[0]?.name.replace(/\.[^.]+$/, "") ||
      coursePhotos[0]?.name.replace(/\.[^.]+$/, "") ||
      courseSubject.trim() ||
      (isFr ? "Nouveau cours" : "New course");
    const cleanTitle = courseTitle.trim() || fallbackTitle;
    const cleanSubject = courseSubject.trim() || account.student?.field || (isFr ? "Général" : "General");

    setBusyCourse(true);
    setCourseStatus(
      coursePhotos.length
        ? (isFr ? `Analyse de ${coursePhotos.length} photo(s) et de vos notes…` : `Analyzing ${coursePhotos.length} photo(s) and notes…`)
        : (isFr ? "Génération du résumé et des exercices en cours…" : "Generating summary and exercises…"),
    );

    try {
      const kit = await generateCourseKit({
        title: cleanTitle,
        subject: cleanSubject,
        content: combinedContent,
        language,
        focus: courseFocus,
        ...(notesTrimmed ? { instructions: notesTrimmed } : {}),
        ...(coursePhotos.length
          ? { images: coursePhotos.map((p) => ({ base64: p.base64, mimeType: p.mimeType })) }
          : {}),
      });

      setCourseStatus(isFr ? "Enregistrement dans votre espace…" : "Saving to your space…");

      const sources: StudyCourseSource[] = [
        ...courseFiles.map((f) => ({ id: f.id, name: f.name, kind: f.kind })),
        ...coursePhotos.map((p) => ({ id: p.id, name: p.name, kind: "photo" as const })),
        ...(notesTrimmed ? [{ id: makeId(), name: isFr ? "Mes notes & consignes" : "My notes", kind: "note" as const }] : []),
      ];

      const primarySourceKind: StudyCourse["sourceKind"] = courseFiles.some((f) => f.kind === "library")
        ? "library"
        : courseFiles.length
          ? "upload"
          : coursePhotos.length
            ? "photo"
            : "text";

      const firstLibId = courseFiles.find((f) => f.libraryItemId)?.libraryItemId;
      const sourceName =
        courseFiles[0]?.name || coursePhotos[0]?.name || (notesTrimmed ? (isFr ? "Notes personnelles" : "Personal notes") : undefined);

      const existingCourse = editingCourseId ? courses.find((c) => c.id === editingCourseId) : undefined;
      const mergedThumbs = [
        ...coursePhotos.map((p) => p.previewUrl),
        ...(existingCourse?.photoPreview ? [existingCourse.photoPreview] : []),
        ...(existingCourse?.extraPhotos ?? []),
      ].slice(0, 3);

      const course: StudyCourse = {
        id: existingCourse?.id ?? makeId(),
        title: cleanTitle,
        subject: cleanSubject,
        sourceKind: primarySourceKind,
        ...(sourceName ? { sourceName } : {}),
        ...(firstLibId ? { libraryItemId: firstLibId } : existingCourse?.libraryItemId ? { libraryItemId: existingCourse.libraryItemId } : {}),
        ...(mergedThumbs[0] ? { photoPreview: mergedThumbs[0] } : {}),
        ...(mergedThumbs.length > 1 ? { extraPhotos: mergedThumbs.slice(1) } : {}),
        ...(sources.length ? { sources } : {}),
        ...(notesTrimmed ? { instructions: notesTrimmed } : {}),
        excerpt: combinedContent.slice(0, 5000),
        mastery: existingCourse?.mastery ?? "en-cours",
        ...(existingCourse?.lastScore ? { lastScore: existingCourse.lastScore } : {}),
        kit,
        updatedAt: new Date().toISOString(),
      };

      updateData((curr) => {
        const list = curr.studyCourses ?? [];
        const without = list.filter((c) => c.id !== course.id);
        return { ...curr, studyCourses: [course, ...without] };
      });

      // Always land visibly on the generated course inside the Courses tab
      setTab("cours");
      setSelectedCourseId(course.id);
      setKitTab(courseFocus === "quiz" ? "qcm" : "resume");
      setFlashIdx(0);
      setFlashFlipped(false);
      resetCourseComposer();
      setShowCourseImporter(false);
      notify(
        existingCourse
          ? (isFr ? `Cours « ${course.title} » mis à jour !` : `Updated “${course.title}”!`)
          : (isFr ? `Cours « ${course.title} » prêt dans Mes cours !` : `“${course.title}” is ready!`),
      );
    } catch (err) {
      const msg = toUserErrorMessage(err, language, "assistant");
      setCourseError(msg);
      notify(msg);
    } finally {
      setBusyCourse(false);
      setCourseStatus("");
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
        ...(course.instructions ? { instructions: course.instructions } : {}),
      });
      updateData((curr) => ({
        ...curr,
        studyCourses: (curr.studyCourses ?? []).map((c) =>
          c.id === course.id ? { ...c, kit, updatedAt: new Date().toISOString() } : c,
        ),
      }));
      notify(isFr ? "Cours actualisé avec de nouvelles questions !" : "Study kit updated!");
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
    <div className="study-hub-v2">
      <header className="study-compact-head">
        <div>
          <p className="eyebrow">Student World AI · {isFr ? "Espace d’étude" : "Study Space"}</p>
          <h1>{isFr ? "Suivi d’études" : "Study Tracker"}</h1>
          <p className="study-compact-meta">
            <span className="tabular-nums">{urgentItems.length} {isFr ? "à revoir" : "to review"}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{courses.length} {isFr ? "cours" : "courses"}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{masteryPct}% {isFr ? "maîtrisé" : "mastered"}</span>
          </p>
        </div>

        <div className="study-head-links">
          <button type="button" className="study-link-chip" onClick={() => onNavigate("bibliotheque")}>
            <Sym>auto_stories</Sym> {isFr ? "Bibliothèque" : "Library"}
          </button>
          <button type="button" className="study-link-chip" onClick={() => onNavigate("calendrier")}>
            <Sym>calendar_month</Sym> {isFr ? "Calendrier" : "Calendar"}
          </button>
        </div>
      </header>

      <div className="study-toolbar">
        <div className="study-mode-tabs is-clean" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "cours"}
            className={`study-mode-tab ${tab === "cours" ? "is-active" : ""}`}
            onClick={() => setTab("cours")}
          >
            <Sym>menu_book</Sym>
            <span>{isFr ? "Mes cours" : "My courses"}</span>
            <b className="tabular-nums">{courses.length}</b>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "programme"}
            className={`study-mode-tab ${tab === "programme" ? "is-active" : ""}`}
            onClick={() => setTab("programme")}
          >
            <Sym>calendar_view_week</Sym>
            <span>{isFr ? "Programme" : "Schedule"}</span>
            <b className="tabular-nums">{schedule.length}</b>
          </button>
        </div>

        <div className="study-toolbar-actions">
          {tab === "programme" ? (
            <>
              <Btn kind="secondary" onClick={() => setShowAddTask(true)}>
                <Sym>add</Sym> {isFr ? "Séance" : "Session"}
              </Btn>
              <Btn onClick={() => { setScheduleError(""); setScheduleStatus(""); setShowScheduleImporter(true); }}>
                <Sym>add_a_photo</Sym> {isFr ? "Importer" : "Import"}
              </Btn>
            </>
          ) : (
            <Btn onClick={() => openNewCourseComposer()}>
              <Sym>add</Sym> {isFr ? "Résumer un cours" : "Summarize a course"}
            </Btn>
          )}
        </div>
      </div>

      {tab === "programme" && (
        <section className="card study-clean-panel">
          {urgentItems.length > 0 && (
            <div className="study-focus-strip" role="region" aria-label={isFr ? "Priorités de la semaine" : "Weekly priorities"}>
              <div className="study-focus-copy">
                <Sym>alarm_on</Sym>
                <span>
                  <strong>{urgentItems.length} {isFr ? "priorité(s)" : "priority"} :</strong>{" "}
                  {urgentItems.slice(0, 2).map((u) => `${u.subject} (${u.topic})`).join(" · ")}
                </span>
              </div>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  const first = urgentItems[0]!;
                  setTab("cours");
                  openNewCourseComposer({ subject: first.subject, title: first.topic });
                }}
              >
                {isFr ? "Créer un résumé →" : "Build summary →"}
              </button>
            </div>
          )}

          {scheduleAdvice && <Notice>{scheduleAdvice}</Notice>}

          <div className="study-filter-head">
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
                  <article key={item.id} className="study-task-row is-clean">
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
                        title={isFr ? "Préparer un QCM" : "Quiz this topic"}
                        onClick={() => {
                          setTab("cours");
                          openNewCourseComposer({
                            subject: item.subject,
                            title: item.topic,
                            notes: `${item.subject} — ${item.topic}${item.notes ? `\n${item.notes}` : ""}`,
                          });
                        }}
                      >
                        <Sym>quiz</Sym>
                      </button>

                      <button
                        type="button"
                        className="icon-button"
                        title={isFr ? "Ajouter au calendrier" : "Sync to calendar"}
                        onClick={() => syncItemToCalendar(item)}
                      >
                        <Sym>event_available</Sym>
                      </button>

                      {item.mastery === "non-compris" && (
                        <button
                          type="button"
                          className="icon-button"
                          title={isFr ? "Demander de l’aide" : "Ask peers"}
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
              title={isFr ? "Dépose ton programme de la semaine" : "Add your weekly schedule"}
              text={
                isFr
                  ? "Prends en photo ton emploi du temps, importe un fichier ou saisis tes prochains contrôles pour recevoir tes rappels."
                  : "Snap a photo of your timetable, upload a file, or add upcoming tests."
              }
              action={
                <div className="record-actions">
                  <Btn onClick={() => setShowScheduleImporter(true)}>
                    <Sym>add_a_photo</Sym> {isFr ? "Photo / Fichier" : "Photo / File"}
                  </Btn>
                  <Btn kind="secondary" onClick={() => setShowAddTask(true)}>
                    <Sym>add</Sym> {isFr ? "Saisir une séance" : "Add manually"}
                  </Btn>
                </div>
              }
            />
          )}
        </section>
      )}

      {tab === "cours" && (
        <div className="study-courses-v2">
          {courses.length > 0 && (
            <div className="study-course-strip" role="tablist" aria-label={isFr ? "Mes cours" : "My courses"}>
              {courses.map((c) => {
                const isSel = c.id === activeCourse?.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={isSel}
                    className={`study-course-chip ${isSel ? "is-active" : ""}`}
                    onClick={() => {
                      setSelectedCourseId(c.id);
                      setFlashIdx(0);
                      setFlashFlipped(false);
                    }}
                  >
                    <strong>{c.title}</strong>
                    <small>{c.subject}{c.lastScore ? ` · ${c.lastScore.correct}/${c.lastScore.total}` : ""}</small>
                  </button>
                );
              })}
            </div>
          )}

          <section className="card study-workbench is-clean">
            {activeCourse && activeCourse.kit ? (
              <>
                <header className="study-wb-head">
                  <div className="study-wb-title-row">
                    {(activeCourse.photoPreview || (activeCourse.extraPhotos && activeCourse.extraPhotos.length > 0)) && (
                      <div className="study-course-thumbs">
                        {activeCourse.photoPreview && (
                          <img src={activeCourse.photoPreview} alt={activeCourse.title} className="study-course-thumb" />
                        )}
                      </div>
                    )}
                    <div>
                      <p className="eyebrow">
                        {activeCourse.subject} · {dateLabel(activeCourse.updatedAt, language)}
                      </p>
                      <h2>{activeCourse.title}</h2>
                      {activeCourse.sources && activeCourse.sources.length > 0 && (
                        <div className="study-course-sources">
                          {activeCourse.sources.slice(0, 4).map((src) => (
                            <span key={src.id} className="study-source-tag">
                              <Sym>{src.kind === "photo" ? "image" : src.kind === "library" ? "auto_stories" : src.kind === "note" ? "edit_note" : "description"}</Sym>
                              {src.name}
                            </span>
                          ))}
                          {activeCourse.sources.length > 4 && (
                            <span className="study-source-tag">+{activeCourse.sources.length - 4}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="record-actions">
                    <Btn kind="secondary" disabled={busyCourse} onClick={() => openEnrichCourseComposer(activeCourse)}>
                      <Sym>note_add</Sym> {isFr ? "Ajouter notes / photos" : "Add notes / photos"}
                    </Btn>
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
                    <button
                      type="button"
                      className="icon-button"
                      disabled={busyCourse}
                      aria-label={isFr ? "Actualiser le cours" : "Refresh course"}
                      title={isFr ? "Regénérer résumé & QCM" : "Regenerate summary & quiz"}
                      onClick={() => { void handleRegenerateCourseKit(activeCourse); }}
                    >
                      <Sym>refresh</Sym>
                    </button>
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

                {activeCourse.instructions && (
                  <div className="study-note-callout">
                    <strong>{isFr ? "Tes consignes :" : "Your notes:"}</strong> {activeCourse.instructions}
                  </div>
                )}

                <div className="study-subtabs" role="tablist">
                  {([
                    ["resume", "summarize", isFr ? "Résumé" : "Summary"],
                    ["tableaux", "table_chart", isFr ? "Tableaux" : "Tables"],
                    ["graphe", "hub", isFr ? "Schéma & Labo" : "Graph & Lab"],
                    ["flashcards", "style", isFr ? "Cartes" : "Cards"],
                    ["qcm", "quiz", "QCM"],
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
                        <h4>{isFr ? "À retenir pour l’examen" : "Key takeaways"}</h4>
                        <ul>
                          {activeCourse.kit.keyTakeaways.map((point, idx) => (
                            <li key={idx}>{point}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="study-cross-actions">
                      <Btn kind="secondary" onClick={() => setKitTab("graphe")}>
                        <Sym>hub</Sym> {isFr ? "Schéma & manette" : "Graph & lab"}
                      </Btn>
                      <Btn onClick={() => setKitTab("qcm")}>
                        <Sym>quiz</Sym> {isFr ? "Lancer le QCM" : "Start quiz"} →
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
                                  {table.headers.map((h, hi) => <th key={hi}>{h}</th>)}
                                </tr>
                              </thead>
                              <tbody>
                                {table.rows.map((row, ri) => (
                                  <tr key={ri}>
                                    {row.map((cell, ci) => <td key={ci}>{cell}</td>)}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))
                    ) : (
                      <Empty icon="table_chart" title={isFr ? "Aucun tableau" : "No tables"} text={isFr ? "Actualise le cours pour extraire des tableaux." : "Refresh to generate tables."} />
                    )}
                  </div>
                )}

                {kitTab === "graphe" && (
                  <div className="study-kit-pane">
                    <div className="study-pane-subhead">
                      <h4>{activeCourse.kit.graph.title}</h4>
                      <span className="muted small">{isFr ? "Touche un concept pour afficher ses liens." : "Tap any concept."}</span>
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
                          <span className="tabular-nums">{flashIdx + 1} / {flashcards.length}</span>
                          <span className="muted small">{isFr ? "Touche la carte pour retourner" : "Tap to flip"}</span>
                        </div>
                        <button
                          type="button"
                          className={`study-flashcard ${flashFlipped ? "is-flipped" : ""}`}
                          onClick={() => setFlashFlipped((v) => !v)}
                        >
                          <span className="study-flash-side">{flashFlipped ? (isFr ? "Réponse" : "Answer") : (isFr ? "Question" : "Prompt")}</span>
                          <strong>{flashFlipped ? currentCard.back : currentCard.front}</strong>
                          <small>{flashFlipped ? (isFr ? "Masquer" : "Flip back") : (isFr ? "Voir la réponse" : "Reveal")}</small>
                        </button>
                        <div className="study-flash-nav">
                          <Btn kind="secondary" disabled={flashIdx <= 0} onClick={() => { setFlashIdx((i) => Math.max(0, i - 1)); setFlashFlipped(false); }}>
                            ← {isFr ? "Précédente" : "Prev"}
                          </Btn>
                          <Btn disabled={flashIdx >= flashcards.length - 1} onClick={() => { setFlashIdx((i) => Math.min(flashcards.length - 1, i + 1)); setFlashFlipped(false); }}>
                            {isFr ? "Suivante" : "Next"} →
                          </Btn>
                        </div>
                      </div>
                    ) : (
                      <Empty icon="style" title={isFr ? "Aucune flashcard" : "No flashcards"} text={isFr ? "Actualise ce cours pour générer des cartes." : "Refresh to generate cards."} />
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
                            c.id === activeCourse.id ? { ...c, mastery, lastScore: { correct, total, at: new Date().toISOString() } } : c,
                          ),
                        }));
                        notify(isFr ? `QCM terminé : ${correct}/${total} !` : `Quiz finished: ${correct}/${total}!`);
                      }}
                    />
                  </div>
                )}
              </>
            ) : (
              <Empty
                icon="menu_book"
                title={isFr ? "Résume ton premier cours" : "Summarize your first course"}
                text={
                  isFr
                    ? "Combine plusieurs photos de ton cahier, fichiers (PDF/DOCX), documents de la Bibliothèque et tes propres notes pour guider le résumé et les QCM."
                    : "Combine photos, PDF/DOCX files, Library documents, and your own notes to guide summaries and quizzes."
                }
                action={
                  <div className="record-actions">
                    <Btn onClick={() => openNewCourseComposer()}>
                      <Sym>add</Sym> {isFr ? "Résumer un cours" : "Summarize a course"}
                    </Btn>
                    <Btn kind="secondary" onClick={() => setShowLibModal(true)}>
                      <Sym>auto_stories</Sym> {isFr ? "Depuis la Bibliothèque" : "From Library"}
                    </Btn>
                  </div>
                }
              />
            )}
          </section>
        </div>
      )}

      {showScheduleImporter && (
        <Modal
          title={isFr ? "Déposer mon programme / emploi du temps" : "Upload weekly schedule"}
          onClose={() => { if (!busySchedule) setShowScheduleImporter(false); }}
        >
          <div className="form-stack">
            <div className="study-upload-bar">
              <button type="button" className="button button-primary" onClick={() => scheduleCameraRef.current?.click()} disabled={busySchedule}>
                <Sym>photo_camera</Sym> {isFr ? "Photo / Galerie" : "Photo / Gallery"}
              </button>
              <button type="button" className="button button-secondary" onClick={() => scheduleFileRef.current?.click()} disabled={busySchedule}>
                <Sym>upload_file</Sym> {isFr ? "Fichier(s)" : "File(s)"}
              </button>
              <button type="button" className="button button-secondary" onClick={() => scheduleFolderRef.current?.click()} disabled={busySchedule}>
                <Sym>folder_open</Sym> {isFr ? "Dossier" : "Folder"}
              </button>
              <input ref={scheduleCameraRef} className="cache" type="file" accept="image/*" capture="environment" multiple onChange={(e) => { void handleScheduleFile(e); }} />
              <input ref={scheduleFileRef} className="cache" type="file" accept="image/*,.pdf,.docx,.txt,.md" multiple onChange={(e) => { void handleScheduleFile(e); }} />
              <input ref={scheduleFolderRef} className="cache" type="file" multiple {...({ webkitdirectory: "" } as Record<string, string>)} onChange={(e) => { void handleScheduleFile(e); }} />
            </div>

            {schedulePhotos.length > 0 && (
              <div className="study-photo-grid">
                {schedulePhotos.map((photo) => (
                  <div key={photo.id} className="study-photo-tile">
                    <img src={photo.previewUrl} alt={photo.name} />
                    <span className="study-photo-tile-caption">{photo.name}</span>
                    <button
                      type="button"
                      className="study-attach-remove"
                      aria-label={isFr ? "Retirer la photo" : "Remove photo"}
                      disabled={busySchedule}
                      onClick={() => setSchedulePhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            <Field label={isFr ? "Intitulé (facultatif)" : "Title (optional)"}>
              <input value={scheduleTitle} onChange={(e) => setScheduleTitle(e.target.value)} placeholder={isFr ? "Ex. Semaine 12" : "e.g. Week 12"} maxLength={120} />
            </Field>

            <Field label={isFr ? "Ou écris ton programme / précisions" : "Or paste schedule / details"}>
              <textarea
                rows={4}
                value={scheduleInput}
                onChange={(e) => setScheduleInput(e.target.value)}
                maxLength={15000}
                placeholder={isFr ? "Ex. Lundi 9h Chimie (pas compris), Mercredi Contrôle Maths…" : "e.g. Mon 9am Chemistry, Wed Math test…"}
              />
            </Field>

            {scheduleStatus && (
              <div className="study-modal-status is-loading" role="status">
                <Sym>hourglass_top</Sym>
                <span>{scheduleStatus}</span>
              </div>
            )}

            {scheduleError && (
              <div className="study-modal-status is-error" role="alert">
                <Sym>error_outline</Sym>
                <span>{scheduleError}</span>
              </div>
            )}

            <div className="form-actions">
              <Btn kind="secondary" disabled={busySchedule} onClick={() => setShowScheduleImporter(false)}>{isFr ? "Annuler" : "Cancel"}</Btn>
              <Btn disabled={busySchedule || (!scheduleInput.trim() && !schedulePhotos.length)} onClick={() => { void handleAnalyzeSchedule(); }}>
                <Sym>auto_awesome</Sym> {busySchedule ? (isFr ? "Analyse…" : "Analyzing…") : (isFr ? "Analyser le programme" : "Analyze schedule")}
              </Btn>
            </div>
          </div>
        </Modal>
      )}

      {showCourseImporter && (
        <Modal
          title={editingCourseId ? (isFr ? "Enrichir ce cours" : "Add to this course") : (isFr ? "Résumer un cours" : "Summarize a course")}
          onClose={() => { if (!busyCourse) setShowCourseImporter(false); }}
        >
          <form className="form-stack" noValidate onSubmit={(e) => { void handleCreateCourseKit(e); }}>
            <div className="study-composer-section">
              <div className="study-composer-label">
                <span>{isFr ? "1. Ajoute tes supports (plusieurs possibles)" : "1. Add sources (multiple allowed)"}</span>
                <small>{courseFiles.length + coursePhotos.length} {isFr ? "ajouté(s)" : "added"}</small>
              </div>
              <div className="study-upload-bar">
                <button type="button" className="button button-primary" onClick={() => courseCameraRef.current?.click()} disabled={busyCourse || coursePhotos.length >= 4}>
                  <Sym>photo_camera</Sym> {isFr ? "Photo" : "Photo"}
                </button>
                <button type="button" className="button button-secondary" onClick={() => courseFileRef.current?.click()} disabled={busyCourse}>
                  <Sym>upload_file</Sym> {isFr ? "Fichier(s)" : "File(s)"}
                </button>
                <button type="button" className="button button-secondary" onClick={() => courseFolderRef.current?.click()} disabled={busyCourse}>
                  <Sym>folder_open</Sym> {isFr ? "Dossier" : "Folder"}
                </button>
                <button type="button" className="button button-secondary" onClick={() => setShowLibModal(true)} disabled={busyCourse}>
                  <Sym>auto_stories</Sym> {isFr ? "Bibliothèque" : "Library"}
                </button>
                <input ref={courseCameraRef} className="cache" type="file" accept="image/*" multiple onChange={(e) => { void handleCourseFile(e); }} />
                <input ref={courseFileRef} className="cache" type="file" accept="image/*,.pdf,.docx,.txt,.md" multiple onChange={(e) => { void handleCourseFile(e); }} />
                <input ref={courseFolderRef} className="cache" type="file" multiple {...({ webkitdirectory: "" } as Record<string, string>)} onChange={(e) => { void handleCourseFile(e); }} />
              </div>

              {(coursePhotos.length > 0 || courseFiles.length > 0) && (
                <div className="study-attach-grid">
                  {coursePhotos.length > 0 && (
                    <div className="study-photo-grid">
                      {coursePhotos.map((photo) => (
                        <div key={photo.id} className="study-photo-tile">
                          <img src={photo.previewUrl} alt={photo.name} />
                          <span className="study-photo-tile-caption">{photo.name}</span>
                          <button
                            type="button"
                            className="study-attach-remove"
                            disabled={busyCourse}
                            aria-label={isFr ? "Retirer cette photo" : "Remove photo"}
                            onClick={() => setCoursePhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {courseFiles.length > 0 && (
                    <div className="study-attach-chips">
                      {courseFiles.map((file) => (
                        <div key={file.id} className="study-attach-chip">
                          <Sym>{file.kind === "library" ? "auto_stories" : "description"}</Sym>
                          <div className="study-attach-chip-copy">
                            <strong>{file.name}</strong>
                            <small>{file.kind === "library" ? (isFr ? "Bibliothèque" : "Library") : (isFr ? "Document" : "Document")} · {Math.max(1, Math.round(file.text.length / 1000))}k car.</small>
                          </div>
                          <button
                            type="button"
                            className="icon-button"
                            disabled={busyCourse}
                            aria-label={isFr ? "Retirer ce fichier" : "Remove file"}
                            onClick={() => setCourseFiles((prev) => prev.filter((f) => f.id !== file.id))}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="form-grid">
              <Field label={isFr ? "Titre (auto si vide)" : "Title (auto if blank)"}>
                <input value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} maxLength={140} placeholder={isFr ? "Ex. Cinétique chimique" : "e.g. Kinetics"} />
              </Field>
              <Field label={isFr ? "Matière" : "Subject"}>
                <input
                  list="study-subject-list"
                  value={courseSubject}
                  onChange={(e) => setCourseSubject(e.target.value)}
                  maxLength={100}
                  placeholder={isFr ? "Ex. Chimie" : "e.g. Chemistry"}
                />
                <datalist id="study-subject-list">
                  {subjectSuggestions.map((subj) => <option key={subj} value={subj} />)}
                </datalist>
              </Field>
            </div>

            <Field label={isFr ? "2. Tes notes & consignes pour l’IA" : "2. Your notes & instructions for AI"}>
              <textarea
                rows={4}
                value={courseNotes}
                onChange={(e) => setCourseNotes(e.target.value)}
                maxLength={12000}
                placeholder={
                  isFr
                    ? "Écris tes notes de cours ou guide la génération : ex. « Résume simplement », « Insiste sur les formules », « Prépare des questions type examen »…"
                    : "Write notes or tell the AI how to focus (e.g. simple summary, focus on formulas, exam-style quiz)…"
                }
              />
            </Field>

            <div className="study-composer-section">
              <div className="study-composer-label">
                <span>{isFr ? "3. Que veux-tu générer ?" : "3. What to generate?"}</span>
              </div>
              <div className="study-focus-pills" role="radiogroup" aria-label={isFr ? "Type de génération" : "Generation goal"}>
                {([
                  ["full", "auto_awesome", isFr ? "Kit complet" : "Full kit"],
                  ["summary", "summarize", isFr ? "Résumé clair" : "Summary"],
                  ["quiz", "quiz", isFr ? "QCM & cartes" : "Quiz & cards"],
                ] as const).map(([id, icon, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={courseFocus === id}
                    disabled={busyCourse}
                    className={`study-focus-pill ${courseFocus === id ? "is-active" : ""}`}
                    onClick={() => setCourseFocus(id)}
                  >
                    <Sym>{icon}</Sym>
                    <span>{lbl}</span>
                  </button>
                ))}
              </div>
            </div>

            {courseStatus && (
              <div className="study-modal-status is-loading" role="status">
                <Sym>hourglass_top</Sym>
                <span>{courseStatus}</span>
              </div>
            )}

            {courseError && (
              <div className="study-modal-status is-error" role="alert">
                <Sym>error_outline</Sym>
                <span>{courseError}</span>
              </div>
            )}

            <div className="form-actions">
              <Btn kind="secondary" disabled={busyCourse} onClick={() => setShowCourseImporter(false)}>{isFr ? "Fermer" : "Close"}</Btn>
              <Btn type="submit" disabled={busyCourse || (!courseFiles.length && !coursePhotos.length && !courseNotes.trim())}>
                <Sym>auto_awesome</Sym>{" "}
                {busyCourse
                  ? (isFr ? "Génération en cours…" : "Generating…")
                  : editingCourseId
                    ? (isFr ? "Mettre à jour le cours" : "Update course")
                    : courseFocus === "summary"
                      ? (isFr ? "Générer le résumé" : "Generate summary")
                      : courseFocus === "quiz"
                        ? (isFr ? "Générer le QCM" : "Generate quiz")
                        : (isFr ? "Générer résumé & QCM" : "Generate kit")}
              </Btn>
            </div>
          </form>
        </Modal>
      )}

      {showAddTask && (
        <Modal title={isFr ? "Ajouter une séance" : "Add session"} onClose={() => setShowAddTask(false)}>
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
            <Field label={isFr ? "Chapitre ou notion" : "Topic"}>
              <input name="topic" required maxLength={140} placeholder={isFr ? "Ex. Équilibres acido-basiques" : "e.g. Acid-base"} />
            </Field>
            <div className="form-grid">
              <Field label={isFr ? "Date" : "Date"}>
                <input name="dayOrDate" type="date" defaultValue={todayIso()} />
              </Field>
              <Field label={isFr ? "Niveau" : "Level"}>
                <select name="mastery" defaultValue="a-reviser">
                  <option value="non-compris">{isFr ? "Pas compris" : "Need help"}</option>
                  <option value="a-reviser">{isFr ? "À réviser" : "To review"}</option>
                  <option value="en-cours">{isFr ? "En cours" : "In progress"}</option>
                  <option value="maitrise">{isFr ? "Maîtrisé" : "Mastered"}</option>
                </select>
              </Field>
            </div>
            <Field label={isFr ? "Remarques (facultatif)" : "Notes"}>
              <textarea name="notes" rows={2} maxLength={300} />
            </Field>
            <div className="form-actions">
              <Btn kind="secondary" onClick={() => setShowAddTask(false)}>{isFr ? "Annuler" : "Cancel"}</Btn>
              <Btn type="submit">{isFr ? "Enregistrer" : "Save"}</Btn>
            </div>
          </form>
        </Modal>
      )}

      {showLibModal && (
        <Modal title={isFr ? "Importer depuis la Bibliothèque" : "Import from Library"} onClose={() => setShowLibModal(false)}>
          <div className="form-stack">
            <label className="search-field" style={{ maxWidth: "100%", marginBottom: 0 }}>
              <Sym>search</Sym>
              <input value={libQuery} onChange={(e) => setLibQuery(e.target.value)} placeholder={isFr ? "Titre, matière ou auteur…" : "Filter…"} />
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
                        {savedLibIds.includes(item.id) && <small>{isFr ? "Dans ton espace" : "Saved"}</small>}
                      </div>
                      <Btn kind="secondary" onClick={() => { void importLibraryItem(item); }}>{isFr ? "Étudier" : "Study"}</Btn>
                    </article>
                  );
                })}
              </div>
            ) : (
              <Empty
                icon="auto_stories"
                title={isFr ? "Aucun document trouvé" : "No documents found"}
                text={isFr ? "Dépose d’abord un cours dans la Bibliothèque ou prends une photo directement." : "Upload documents to the Library first."}
                action={<Btn onClick={() => { setShowLibModal(false); onNavigate("bibliotheque"); }}>{isFr ? "Ouvrir la Bibliothèque" : "Open Library"}</Btn>}
              />
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
