import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Account, Shared } from "./accounts";
import { makeId } from "./accounts";
import { askAssistant } from "./assistant";
import { buildSiteContext } from "./assistantContext";
import type { AssistantAction } from "./assistantContext";
import {
  extractAssistantFiles,
  MAX_ASSISTANT_FILES,
  MAX_ASSISTANT_FILES_SIZE,
  MAX_EXTRACTED_TEXT,
} from "./assistantFiles";
import type { AssistantAttachment } from "./assistantFiles";
import type { AppData, AssistantMessage, PageId } from "./types";
import { SiteLogo, Sym } from "./ui";
import { toUserErrorMessage } from "./userErrors";

type UpdateData = (update: (current: AppData) => AppData) => void;

type ThreadMessage = AssistantMessage & {
  actions?: AssistantAction[];
};

type AssistantThread = {
  id: string;
  title: string;
  updatedAt: string;
  messages: ThreadMessage[];
};

const STORAGE_PREFIX = "student-world-ai.aithreads.v1.";
const MAX_THREADS = 40;

function loadThreads(accountId: string, fallbackMessages: AssistantMessage[]): AssistantThread[] {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${accountId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (item): item is AssistantThread =>
            Boolean(
              item &&
                typeof item === "object" &&
                typeof (item as AssistantThread).id === "string" &&
                typeof (item as AssistantThread).title === "string" &&
                Array.isArray((item as AssistantThread).messages),
            ),
        );
        if (valid.length) return valid;
      }
    }
  } catch {
    // ignore storage errors
  }

  if (fallbackMessages.length) {
    const firstUser = fallbackMessages.find((m) => m.role === "student")?.text ?? "Conversation précédente";
    return [
      {
        id: makeId(),
        title: titleFromText(firstUser),
        updatedAt: fallbackMessages[fallbackMessages.length - 1]?.sentAt || new Date().toISOString(),
        messages: fallbackMessages,
      },
    ];
  }
  return [];
}

function saveThreads(accountId: string, threads: AssistantThread[]): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${accountId}`, JSON.stringify(threads.slice(0, MAX_THREADS)));
  } catch {
    // ignore quota issues
  }
}

function titleFromText(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "Nouvelle conversation";
  return clean.length > 42 ? `${clean.slice(0, 42).trim()}…` : clean;
}

function groupLabel(iso: string): string {
  const now = new Date();
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Récent";
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;
  const startWeek = startToday - 6 * 86_400_000;
  const ts = date.getTime();
  if (ts >= startToday) return "Aujourd’hui";
  if (ts >= startYesterday) return "Hier";
  if (ts >= startWeek) return "7 derniers jours";
  return "Plus ancien";
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*|https?:\/\/[^\s)]+)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(<strong key={`${keyPrefix}-b-${index}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(<code className="ai-inline-code" key={`${keyPrefix}-c-${index}`}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(<em key={`${keyPrefix}-i-${index}`}>{token.slice(1, -1)}</em>);
    } else if (/^https?:\/\//.test(token)) {
      parts.push(
        <a
          key={`${keyPrefix}-a-${index}`}
          className="ai-md-link"
          href={token}
          target="_blank"
          rel="noopener noreferrer"
        >
          {token}
        </a>,
      );
    } else {
      parts.push(token);
    }
    lastIndex = match.index + token.length;
    index += 1;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function MarkdownText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const segments = text.split(/```/);

  segments.forEach((segment, segIdx) => {
    if (segIdx % 2 === 1) {
      const firstNewline = segment.indexOf("\n");
      const code = firstNewline >= 0 ? segment.slice(firstNewline + 1) : segment;
      blocks.push(
        <pre className="ai-code-block" key={`code-${segIdx}`}>
          <code>{code.replace(/\n$/, "")}</code>
        </pre>,
      );
      return;
    }

    const lines = segment.split("\n");
    let listItems: { ordered: boolean; text: string }[] = [];
    let paragraph: string[] = [];

    const flushParagraph = (key: string) => {
      if (!paragraph.length) return;
      blocks.push(
        <p key={key}>
          {renderInline(paragraph.join(" "), key)}
        </p>,
      );
      paragraph = [];
    };

    const flushList = (key: string) => {
      if (!listItems.length) return;
      const ordered = listItems[0]!.ordered;
      const Tag = ordered ? "ol" : "ul";
      blocks.push(
        <Tag className="ai-md-list" key={key}>
          {listItems.map((entry, idx) => (
            <li key={`${key}-${idx}`}>{renderInline(entry.text, `${key}-${idx}`)}</li>
          ))}
        </Tag>,
      );
      listItems = [];
    };

    lines.forEach((rawLine, lineIdx) => {
      const line = rawLine.trim();
      const key = `s${segIdx}-l${lineIdx}`;
      if (!line) {
        flushParagraph(`${key}-p`);
        flushList(`${key}-l`);
        return;
      }

      const heading = line.match(/^(#{1,3})\s+(.*)$/);
      if (heading) {
        flushParagraph(`${key}-p`);
        flushList(`${key}-l`);
        blocks.push(
          <h4 className="ai-md-heading" key={key}>
            {renderInline(heading[2]!, key)}
          </h4>,
        );
        return;
      }

      const bullet = line.match(/^[-*•]\s+(.*)$/);
      if (bullet) {
        flushParagraph(`${key}-p`);
        if (listItems.length && listItems[0]!.ordered) flushList(`${key}-lo`);
        listItems.push({ ordered: false, text: bullet[1]! });
        return;
      }

      const numbered = line.match(/^\d+[.)]\s+(.*)$/);
      if (numbered) {
        flushParagraph(`${key}-p`);
        if (listItems.length && !listItems[0]!.ordered) flushList(`${key}-lu`);
        listItems.push({ ordered: true, text: numbered[1]! });
        return;
      }

      flushList(`${key}-l`);
      paragraph.push(line);
    });

    flushParagraph(`s${segIdx}-pend`);
    flushList(`s${segIdx}-lend`);
  });

  return <div className="ai-md-root">{blocks}</div>;
}

const STARTER_PROMPTS = [
  { icon: "auto_stories", label: "Cherche un cours dans la bibliothèque", prompt: "Quels documents sont disponibles dans la bibliothèque ?" },
  { icon: "calendar_month", label: "Mes prochaines échéances", prompt: "Résume mes prochaines échéances et mon planning de révision." },
  { icon: "psychology", label: "Planifie ma semaine de révision", prompt: "Prépare un plan de révision clair et efficace pour ma semaine." },
  { icon: "edit_note", label: "Aide-moi sur une lettre de motivation", prompt: "Aide-moi à structurer une lettre de motivation percutante pour une bourse." },
];

export default function AssistantHub({
  account,
  shared,
  data,
  updateData,
  onNavigate,
}: {
  account: Account;
  shared: Shared;
  data: AppData;
  updateData: UpdateData;
  onNavigate: (page: PageId, context?: string) => void;
}) {
  const [threads, setThreads] = useState<AssistantThread[]>(() => loadThreads(account.id, data.assistantMessages));
  const [activeId, setActiveId] = useState<string>(() => {
    const initial = loadThreads(account.id, data.assistantMessages);
    return initial[0]?.id ?? "";
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [assistantFiles, setAssistantFiles] = useState<AssistantAttachment[]>([]);
  const [processingFiles, setProcessingFiles] = useState(false);
  const [assistantError, setAssistantError] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [revealingId, setRevealingId] = useState("");
  const [revealedText, setRevealedText] = useState("");

  const logRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const lastPromptRef = useRef<string>("");
  const replyCacheRef = useRef<Map<string, string>>(new Map());

  const activeThread = useMemo(
    () => threads.find((thread) => thread.id === activeId) ?? null,
    [threads, activeId],
  );
  const activeMessages = activeThread?.messages ?? [];

  // Reload threads when account changes
  useEffect(() => {
    const next = loadThreads(account.id, data.assistantMessages);
    setThreads(next);
    setActiveId(next[0]?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id]);

  // Persist threads locally whenever changed
  useEffect(() => {
    saveThreads(account.id, threads);
  }, [account.id, threads]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (revealTimerRef.current) window.clearInterval(revealTimerRef.current);
    };
  }, []);

  // Auto-grow composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [message]);

  // Auto-scroll chat body
  useEffect(() => {
    const node = logRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: sending || revealingId ? "auto" : "smooth" });
  }, [activeMessages.length, sending, revealedText.length, revealingId]);

  function startNewConversation() {
    abortRef.current?.abort();
    abortRef.current = null;
    if (revealTimerRef.current) {
      window.clearInterval(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setSending(false);
    setRevealingId("");
    setRevealedText("");
    setActiveId("");
    setMessage("");
    setAssistantFiles([]);
    setAssistantError("");
    setDrawerOpen(false);
    updateData((current) => ({ ...current, assistantMessages: [] }));
    window.setTimeout(() => textareaRef.current?.focus(), 60);
  }

  function selectThread(thread: AssistantThread) {
    abortRef.current?.abort();
    abortRef.current = null;
    if (revealTimerRef.current) {
      window.clearInterval(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setSending(false);
    setRevealingId("");
    setRevealedText("");
    setActiveId(thread.id);
    setAssistantError("");
    setDrawerOpen(false);
    updateData((current) => ({
      ...current,
      assistantMessages: thread.messages.map(({ actions: _actions, ...rest }) => rest),
    }));
  }

  function deleteThread(threadId: string) {
    setThreads((prev) => {
      const next = prev.filter((item) => item.id !== threadId);
      if (threadId === activeId) {
        const fallback = next[0] ?? null;
        setActiveId(fallback?.id ?? "");
        updateData((current) => ({
          ...current,
          assistantMessages: fallback ? fallback.messages.map(({ actions: _actions, ...rest }) => rest) : [],
        }));
      }
      return next;
    });
  }

  function stopGeneration() {
    abortRef.current?.abort();
    abortRef.current = null;
    if (revealTimerRef.current) {
      window.clearInterval(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setSending(false);
    setRevealingId("");
    setRevealedText("");
  }

  function revealReplySmoothly(messageId: string, fullText: string) {
    if (revealTimerRef.current) {
      window.clearInterval(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    if (fullText.length < 180) {
      setRevealingId("");
      setRevealedText("");
      return;
    }
    const total = fullText.length;
    const chunk = Math.max(18, Math.ceil(total / 26));
    let cursor = chunk;
    setRevealingId(messageId);
    setRevealedText(fullText.slice(0, cursor));
    revealTimerRef.current = window.setInterval(() => {
      cursor += chunk;
      if (cursor >= total) {
        if (revealTimerRef.current) {
          window.clearInterval(revealTimerRef.current);
          revealTimerRef.current = null;
        }
        setRevealingId("");
        setRevealedText("");
      } else {
        setRevealedText(fullText.slice(0, cursor));
      }
    }, 22);
  }

  async function sendMessage(text = message) {
    const content = text.trim();
    if ((!content && assistantFiles.length === 0) || sending || processingFiles) return;

    const now = new Date().toISOString();
    const userMessage: ThreadMessage = {
      id: makeId(),
      role: "student",
      text: content || "Analyse les fichiers joints.",
      sentAt: now,
      ...(assistantFiles.length ? { attachments: assistantFiles } : {}),
    };

    const isNewThread = !activeThread;
    const targetThreadId = activeThread?.id ?? makeId();
    const prevMessages = activeThread?.messages ?? [];
    const updatedMessages = [...prevMessages, userMessage];

    const newThread: AssistantThread = {
      id: targetThreadId,
      title: isNewThread ? titleFromText(userMessage.text) : activeThread.title,
      updatedAt: now,
      messages: updatedMessages,
    };

    setThreads((prev) => [newThread, ...prev.filter((item) => item.id !== targetThreadId)]);
    setActiveId(targetThreadId);
    updateData((current) => ({
      ...current,
      assistantMessages: updatedMessages.map(({ actions: _actions, ...rest }) => rest),
    }));

    lastPromptRef.current = userMessage.text;
    setMessage("");
    setAssistantFiles([]);
    setSending(true);
    setAssistantError("");

    const controller = new AbortController();
    abortRef.current = controller;

    // Build lean query-aware context from the live site (Library, Offers, Calendar, Studies, Projects)
    const { contextPrompt, matchedActions, directReply } = buildSiteContext(account, shared, data, userMessage.text);

    // Zero-token instant local answer for greetings and simple library listings
    if (directReply && assistantFiles.length === 0) {
      const localReply: ThreadMessage = {
        id: makeId(),
        role: "system",
        text: directReply,
        sentAt: new Date().toISOString(),
        ...(matchedActions.length ? { actions: matchedActions } : {}),
      };
      const finalMessages = [...updatedMessages, localReply];
      setThreads((prev) => [
        { ...newThread, updatedAt: localReply.sentAt, messages: finalMessages },
        ...prev.filter((item) => item.id !== targetThreadId),
      ]);
      updateData((current) => ({
        ...current,
        assistantMessages: finalMessages.map(({ actions: _actions, ...rest }) => rest),
      }));
      setSending(false);
      abortRef.current = null;
      return;
    }

    // Client-side session cache for repeated identical standalone questions (0 tokens)
    const normalizedKey = updatedMessages.length === 1 && !assistantFiles.length
      ? `${userMessage.text.toLowerCase().trim()}|${contextPrompt.length}`
      : "";
    if (normalizedKey) {
      const cachedText = replyCacheRef.current.get(normalizedKey);
      if (cachedText) {
        const cachedMsg: ThreadMessage = {
          id: makeId(),
          role: "system",
          text: cachedText,
          sentAt: new Date().toISOString(),
          ...(matchedActions.length ? { actions: matchedActions } : {}),
        };
        const finalMessages = [...updatedMessages, cachedMsg];
        setThreads((prev) => [
          { ...newThread, updatedAt: cachedMsg.sentAt, messages: finalMessages },
          ...prev.filter((item) => item.id !== targetThreadId),
        ]);
        updateData((current) => ({
          ...current,
          assistantMessages: finalMessages.map(({ actions: _actions, ...rest }) => rest),
        }));
        setSending(false);
        abortRef.current = null;
        return;
      }
    }

    const conversation = updatedMessages.slice(-8).map((item, idx, arr) => ({
      role: item.role === "student" ? ("user" as const) : ("assistant" as const),
      content: [
        item.role === "system" && idx < arr.length - 1 ? item.text.slice(0, 1200) : item.text,
        ...(item.attachments ?? []).map((attachment) => `Fichier joint : ${attachment.name}\n${attachment.content}`),
      ].join("\n\n"),
    }));

    try {
      const result = await askAssistant(conversation, {
        signal: controller.signal,
        siteContext: contextPrompt,
      });
      if (controller.signal.aborted) return;

      if (normalizedKey) {
        if (replyCacheRef.current.size >= 40) {
          const oldest = replyCacheRef.current.keys().next().value;
          if (oldest !== undefined) replyCacheRef.current.delete(oldest);
        }
        replyCacheRef.current.set(normalizedKey, result.reply);
      }

      const replyMessage: ThreadMessage = {
        id: makeId(),
        role: "system",
        text: result.reply,
        sentAt: new Date().toISOString(),
        ...(matchedActions.length ? { actions: matchedActions } : {}),
      };

      const finalMessages = [...updatedMessages, replyMessage];
      setThreads((prev) => [
        { ...newThread, updatedAt: replyMessage.sentAt, messages: finalMessages },
        ...prev.filter((item) => item.id !== targetThreadId),
      ]);
      updateData((current) => ({
        ...current,
        assistantMessages: finalMessages.map(({ actions: _actions, ...rest }) => rest),
      }));
      revealReplySmoothly(replyMessage.id, result.reply);
    } catch (error) {
      if ((error as { name?: string })?.name === "AbortError") {
        return;
      }
      setAssistantError(toUserErrorMessage(error, "fr", "assistant"));
      // Still surface helpful direct site shortcuts if user was searching the Library/Offers!
      if (matchedActions.length) {
        const helperMessage: ThreadMessage = {
          id: makeId(),
          role: "system",
          text: "Je n’ai pas pu contacter l’IA à l’instant, mais voici les éléments trouvés directement sur le site :",
          sentAt: new Date().toISOString(),
          actions: matchedActions,
        };
        const finalMessages = [...updatedMessages, helperMessage];
        setThreads((prev) => [
          { ...newThread, updatedAt: helperMessage.sentAt, messages: finalMessages },
          ...prev.filter((item) => item.id !== targetThreadId),
        ]);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setSending(false);
    }
  }

  function copyReply(id: string, text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? "" : curr)), 1600);
    }).catch(() => undefined);
  }

  const groupedThreads = useMemo(() => {
    const groups: { label: string; items: AssistantThread[] }[] = [];
    for (const thread of threads) {
      const label = groupLabel(thread.updatedAt);
      let group = groups.find((entry) => entry.label === label);
      if (!group) {
        group = { label, items: [] };
        groups.push(group);
      }
      group.items.push(thread);
    }
    return groups;
  }, [threads]);

  const libCount = shared.library?.length ?? 0;

  return (
    <div className={`ai-app-shell ${sidebarCollapsed ? "is-sidebar-collapsed" : ""}`}>
      {drawerOpen && (
        <button
          type="button"
          className="ai-drawer-backdrop"
          aria-label="Fermer l’historique"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside className={`ai-sidebar ${drawerOpen ? "is-open" : ""}`} aria-label="Historique des conversations">
        <div className="ai-sidebar-head">
          <button type="button" className="ai-new-chat-btn" onClick={startNewConversation}>
            <Sym>edit_square</Sym>
            <span>Nouvelle conversation</span>
          </button>
          <button
            type="button"
            className="ai-icon-btn ai-drawer-close"
            aria-label="Fermer"
            onClick={() => setDrawerOpen(false)}
          >
            <Sym>close</Sym>
          </button>
        </div>

        <div className="ai-thread-list">
          {!groupedThreads.length ? (
            <p className="ai-thread-empty">Tes conversations s’afficheront ici.</p>
          ) : (
            groupedThreads.map((group) => (
              <div className="ai-thread-group" key={group.label}>
                <span className="ai-thread-group-label">{group.label}</span>
                {group.items.map((thread) => (
                  <div
                    className={`ai-thread-row ${thread.id === activeId ? "is-active" : ""}`}
                    key={thread.id}
                  >
                    <button
                      type="button"
                      className="ai-thread-select"
                      onClick={() => selectThread(thread)}
                      title={thread.title}
                    >
                      <Sym>chat_bubble_outline</Sym>
                      <span>{thread.title}</span>
                    </button>
                    <button
                      type="button"
                      className="ai-thread-delete"
                      aria-label={`Supprimer ${thread.title}`}
                      onClick={() => deleteThread(thread.id)}
                    >
                      <Sym>delete_outline</Sym>
                    </button>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>

        <div className="ai-sidebar-foot">
          <Sym>auto_stories</Sym>
          <span>Connecté au site · {libCount} doc{libCount > 1 ? "s" : ""}</span>
        </div>
      </aside>

      <section className="ai-main-pane">
        <header className="ai-pane-head">
          <button
            type="button"
            className="ai-icon-btn ai-mobile-history-btn"
            aria-label="Conversations"
            onClick={() => setDrawerOpen(true)}
          >
            <Sym>menu</Sym>
          </button>
          <button
            type="button"
            className="ai-icon-btn ai-desktop-toggle-btn"
            aria-label={sidebarCollapsed ? "Afficher l’historique" : "Masquer l’historique"}
            onClick={() => setSidebarCollapsed((curr) => !curr)}
          >
            <Sym>left_panel_open</Sym>
          </button>

          <div className="ai-pane-title">
            <span className="ai-mark"><SiteLogo size={24} /></span>
            <strong>{activeThread ? activeThread.title : "Assistant Student World AI"}</strong>
          </div>

          <button
            type="button"
            className="ai-icon-btn ai-head-new-btn"
            aria-label="Nouvelle conversation"
            title="Nouvelle conversation"
            onClick={startNewConversation}
          >
            <Sym>edit_square</Sym>
          </button>
        </header>

        <div className="ai-stream" aria-live="polite" ref={logRef}>
          {!activeMessages.length ? (
            <div className="ai-welcome">
              <span className="ai-mark is-lg"><SiteLogo size={42} /></span>
              <h2>Comment puis-je t’aider ?</h2>
              <p>
                J’accède à la bibliothèque ({libCount} document{libCount > 1 ? "s" : ""}), à tes offres, ton planning et tes cours.
              </p>
              <div className="ai-starter-grid">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className="ai-starter-card"
                    onClick={() => {
                      void sendMessage(item.prompt);
                    }}
                  >
                    <Sym>{item.icon}</Sym>
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="ai-messages-wrap">
              {activeMessages.map((item) => {
                const isMe = item.role === "student";
                const displayText = item.id === revealingId ? revealedText : item.text;
                return (
                  <article className={`ai-turn ${isMe ? "is-me" : "is-ai"}`} key={item.id}>
                    {!isMe && (
                      <span className="ai-turn-avatar">
                        <SiteLogo size={24} />
                      </span>
                    )}
                    <div className="ai-turn-body">
                      {isMe ? (
                        <div className="ai-user-bubble">
                          <p>{item.text}</p>
                          {item.attachments?.map((attachment, index) => (
                            <span className="ai-file-tag" key={`${attachment.name}-${index}`}>
                              <Sym>attach_file</Sym> {attachment.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <>
                          <div className="ai-ai-content">
                            <MarkdownText text={displayText} />
                            {item.id === revealingId && <span className="ai-cursor" aria-hidden="true" />}
                          </div>

                          {item.actions && item.actions.length > 0 && item.id !== revealingId && (
                            <div className="ai-action-grid">
                              {item.actions.map((action) => (
                                <button
                                  key={action.id}
                                  type="button"
                                  className="ai-action-card"
                                  onClick={() => onNavigate(action.page, action.context)}
                                >
                                  <span className="ai-action-icon">
                                    <Sym>
                                      {action.kind === "library"
                                        ? "auto_stories"
                                        : action.kind === "study"
                                          ? "quiz"
                                          : action.kind === "offer"
                                            ? "work_outline"
                                            : "open_in_new"}
                                    </Sym>
                                  </span>
                                  <span className="ai-action-text">
                                    <strong>{action.title}</strong>
                                    <small>{action.subtitle}</small>
                                  </span>
                                  <span className="ai-action-cta">{action.label}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          {item.id !== revealingId && (
                            <div className="ai-turn-tools">
                              <button
                                type="button"
                                className="ai-tool-btn"
                                onClick={() => copyReply(item.id, item.text)}
                                aria-label="Copier la réponse"
                              >
                                <Sym>{copiedId === item.id ? "check" : "content_copy"}</Sym>
                                <span>{copiedId === item.id ? "Copié" : "Copier"}</span>
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}

              {sending && (
                <article className="ai-turn is-ai">
                  <span className="ai-turn-avatar">
                    <SiteLogo size={24} />
                  </span>
                  <div className="ai-turn-body">
                    <div className="ai-thinking" aria-label="Réflexion en cours">
                      <span className="ai-dot" />
                      <span className="ai-dot" />
                      <span className="ai-dot" />
                    </div>
                  </div>
                </article>
              )}
            </div>
          )}
        </div>

        <div className="ai-composer-dock">
          {assistantError && (
            <div className="ai-error-bar" role="alert">
              <Sym>info</Sym>
              <span>{assistantError}</span>
              {lastPromptRef.current && (
                <button
                  type="button"
                  className="ai-retry-btn"
                  onClick={() => {
                    setAssistantError("");
                    void sendMessage(lastPromptRef.current);
                  }}
                >
                  Réessayer
                </button>
              )}
            </div>
          )}

          {assistantFiles.length > 0 && (
            <div className="ai-pending-files">
              {assistantFiles.map((file, index) => (
                <span className="ai-file-tag" key={`${file.name}-${index}`}>
                  <Sym>attach_file</Sym> {file.name}
                  <button
                    type="button"
                    onClick={() => setAssistantFiles((current) => current.filter((_, idx) => idx !== index))}
                    aria-label={`Retirer ${file.name}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          <form
            className="ai-composer-box"
            onSubmit={(event) => {
              event.preventDefault();
              void sendMessage();
            }}
          >
            <label className="ai-attach-trigger" title="Joindre TXT, MD, PDF ou DOCX" aria-label="Joindre un fichier">
              <Sym>attach_file</Sym>
              <input
                ref={fileRef}
                className="cache"
                type="file"
                accept=".txt,.md,.pdf,.docx,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                multiple
                disabled={processingFiles || sending}
                onChange={(event) => {
                  const selected = Array.from(event.target.files ?? []);
                  event.target.value = "";
                  if (!selected.length) return;
                  if (assistantFiles.length + selected.length > MAX_ASSISTANT_FILES) {
                    setAssistantError(`Tu peux joindre jusqu’à ${MAX_ASSISTANT_FILES} fichiers à la fois.`);
                    return;
                  }
                  if (
                    assistantFiles.reduce((size, file) => size + file.size, 0) +
                      selected.reduce((size, file) => size + file.size, 0) >
                    MAX_ASSISTANT_FILES_SIZE
                  ) {
                    setAssistantError("La taille totale des fichiers ne peut pas dépasser 10 Mo.");
                    return;
                  }
                  setProcessingFiles(true);
                  setAssistantError("");
                  void extractAssistantFiles(selected)
                    .then((newFiles) => {
                      const allFiles = [...assistantFiles, ...newFiles];
                      if (allFiles.reduce((size, file) => size + file.content.length, 0) > MAX_EXTRACTED_TEXT) {
                        throw new Error(`Le texte extrait ne peut pas dépasser ${MAX_EXTRACTED_TEXT.toLocaleString("fr-FR")} caractères.`);
                      }
                      setAssistantFiles(allFiles);
                    })
                    .catch((error: unknown) =>
                      setAssistantError(error instanceof Error ? error.message : "Le fichier n’a pas pu être lu."),
                    )
                    .finally(() => setProcessingFiles(false));
                }}
              />
            </label>

            <textarea
              ref={textareaRef}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={1}
              maxLength={4000}
              placeholder={processingFiles ? "Lecture du fichier…" : "Pose ta question ou cherche un document…"}
              aria-label="Ta question pour l’assistant"
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />

            {sending ? (
              <button
                type="button"
                className="ai-send-trigger is-stop"
                aria-label="Arrêter"
                onClick={stopGeneration}
              >
                <Sym>stop</Sym>
              </button>
            ) : (
              <button
                type="submit"
                className="ai-send-trigger"
                aria-label="Envoyer"
                disabled={(!message.trim() && assistantFiles.length === 0) || processingFiles}
              >
                <Sym>arrow_upward</Sym>
              </button>
            )}
          </form>
        </div>
      </section>
    </div>
  );
}
