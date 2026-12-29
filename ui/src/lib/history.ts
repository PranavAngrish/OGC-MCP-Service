import type { Message } from "../types";

export const HISTORY_KEY = "terra.conversationHistory.v1";
export const MAX_CONVERSATIONS = 30;
const MAX_MESSAGES = 100;
const MAX_TEXT = 40_000;
const MAX_STORAGE_CHARS = 1_500_000;

export type SavedMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  error?: string;
};
export type Conversation = {
  id: string;
  title: string;
  updatedAt: string;
  messages: SavedMessage[];
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function text(value: string): string {
  return value.length > MAX_TEXT
    ? value.slice(0, MAX_TEXT) + "\n[Saved transcript truncated]"
    : value;
}

export function boundedHistory(items: Conversation[]): Conversation[] {
  const result = items.slice(0, MAX_CONVERSATIONS);
  while (result.length && JSON.stringify(result).length > MAX_STORAGE_CHARS) {
    result.pop();
  }
  return result;
}

export function parseHistory(raw: string | null): Conversation[] {
  if (!raw) return [];
  if (raw.length > MAX_STORAGE_CHARS) throw new Error("History exceeds storage limit.");
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("Invalid conversation history.");
  const ids = new Set<string>();
  return boundedHistory(parsed.filter((item): item is Conversation => {
    if (!record(item) || typeof item.id !== "string" || ids.has(item.id)
      || typeof item.title !== "string" || typeof item.updatedAt !== "string"
      || !Array.isArray(item.messages) || item.messages.length > MAX_MESSAGES) return false;
    const valid = item.messages.every((message: unknown) =>
      record(message) && typeof message.id === "string"
      && (message.role === "user" || message.role === "assistant")
      && typeof message.content === "string" && typeof message.createdAt === "string"
      && (message.error === undefined || typeof message.error === "string"));
    if (valid) ids.add(item.id);
    return valid;
  }).map((item) => ({
    id: item.id,
    title: item.title,
    updatedAt: item.updatedAt,
    messages: item.messages.map(({ id, role, content, createdAt, error }) => ({
      id, role, content, createdAt, ...(error ? { error } : {}),
    })),
  })));
}

// Save only the readable transcript. Never persist executable approval challenges,
// tool arguments, remote artifact URLs, background-job state, or map objects.
export function captureConversation(
  history: Conversation[], id: string, messages: Message[], now = new Date().toISOString(),
): Conversation[] {
  if (!messages.some((message) => message.role === "user")) return history;
  const previous = history.find((item) => item.id === id);
  const transcript = messages
    .filter((message) => message.content || message.error)
    .slice(-MAX_MESSAGES)
    .map(({ id, role, content, createdAt, error }): SavedMessage => ({
      id, role, content: text(content), createdAt: createdAt.toISOString(),
      ...(error ? { error: text(error) } : {}),
    }));
  const firstPrompt = messages.find((message) => message.role === "user")?.content || "";
  const title = previous?.title ?? (firstPrompt.trim().replace(/\s+/g, " ").slice(0, 64) || "New conversation");
  // Keep the newest text if a particularly long conversation exceeds the budget.
  while (transcript.length > 1 && JSON.stringify(transcript).length > MAX_STORAGE_CHARS / 2) transcript.shift();
  if (previous && JSON.stringify(previous.messages) === JSON.stringify(transcript)) return history;
  return boundedHistory([{ id, title, updatedAt: now, messages: transcript }, ...history.filter((item) => item.id !== id)]);
}

export function renameConversation(history: Conversation[], id: string, title: string): Conversation[] {
  const clean = title.trim().slice(0, 100);
  if (!clean) return history;
  return history.map((item) => item.id === id ? { ...item, title: clean } : item);
}

export function searchConversations(history: Conversation[], query: string): Conversation[] {
  const needle = query.trim().toLowerCase();
  return needle ? history.filter((item) =>
    item.title.toLowerCase().includes(needle)
    || item.messages.some((message) => message.content.toLowerCase().includes(needle))) : history;
}

export function exportTranscript(item: Conversation): string {
  return [
    item.title,
    "Saved text transcript — live maps and approvals are not included.",
    ...item.messages.map((message) =>
      `[${message.createdAt}] ${message.role === "user" ? "You" : "Terra"}\n${message.content}${message.error ? "\nError: " + message.error : ""}`),
  ].join("\n\n");
}
