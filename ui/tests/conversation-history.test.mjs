import test from "node:test";
import assert from "node:assert/strict";
import {
  captureConversation, parseHistory, renameConversation, searchConversations,
  exportTranscript, boundedHistory, MAX_CONVERSATIONS,
} from "../src/lib/history.ts";

const createdAt = new Date("2026-12-29T10:00:00Z");
const user = { id: "u", role: "user", content: "Find rivers in Delhi", createdAt };
const assistant = {
  id: "a", role: "assistant", content: "Found rivers.", createdAt,
  pending: true, approvalRequests: [{ challengeId: "secret-challenge" }],
  maps: [{ href: "https://example.org/private-artifact" }],
  activities: [{ arguments: { token: "not-for-history" } }],
};
const saved = () => captureConversation([], "session", [user, assistant]);

test("saves a readable transcript without live artifacts or approvals", () => {
  const history = saved();
  assert.equal(history[0].title, user.content);
  assert.equal(history[0].messages.length, 2);
  const stored = JSON.stringify(history);
  assert.doesNotMatch(stored, /secret-challenge|private-artifact|not-for-history|pending/);
  assert.deepEqual(parseHistory(stored), history);
});

test("does not rewrite history for progress-only events or blank sessions", () => {
  const history = saved();
  assert.equal(captureConversation(history, "session", [user, { ...assistant, pending: false }]), history);
  assert.equal(captureConversation(history, "new", []), history);
});

test("updates response text and preserves renamed title", () => {
  const renamed = renameConversation(saved(), "session", "  Delhi waterways  ");
  const updated = captureConversation(renamed, "session", [user, { ...assistant, content: "Updated answer" }]);
  assert.equal(updated[0].title, "Delhi waterways");
  assert.equal(updated[0].messages[1].content, "Updated answer");
  assert.equal(searchConversations(updated, "DELHI").length, 1);
  assert.equal(searchConversations(updated, "updated answer").length, 1);
  assert.equal(searchConversations(updated, "missing").length, 0);
  assert.match(exportTranscript(updated[0]), /Updated answer/);
  assert.equal(renameConversation(updated, "session", "   "), updated);
});

test("separate sessions retain independent transcripts", () => {
  const history = captureConversation(saved(), "second", [{ ...user, content: "Weather" }]);
  assert.equal(history.length, 2);
  assert.equal(history[0].id, "second");
  assert.equal(history[1].messages[1].content, assistant.content);
});

test("handles malformed storage and strips unexpected fields on reload", () => {
  assert.throws(() => parseHistory("{broken"));
  assert.throws(() => parseHistory("{}"));
  const [item] = saved();
  assert.equal(parseHistory(JSON.stringify([{ ...item, messages: [{ ...item.messages[0], approvalRequests: ["unsafe"] }] }]))[0].messages[0].approvalRequests, undefined);
  assert.deepEqual(parseHistory(JSON.stringify([{ ...item, messages: [null] }])), []);
});

test("keeps a bounded number of conversations, newest first", () => {
  const items = Array.from({ length: 40 }, (_, index) => ({ ...saved()[0], id: String(index) }));
  const kept = boundedHistory(items);
  assert.equal(kept.length, MAX_CONVERSATIONS);
  assert.equal(kept[0].id, "0");
  assert.equal(kept.at(-1).id, "29");
});

test("bounds long messages and total stored size", () => {
  const huge = Array.from({ length: 100 }, (_, index) => ({ ...assistant, id: String(index), content: "x".repeat(50_000) }));
  const history = captureConversation([], "long", [user, ...huge]);
  assert.ok(JSON.stringify(history).length < 1_500_000);
  assert.match(history[0].messages.at(-1).content, /Saved transcript truncated/);
  assert.deepEqual(parseHistory(JSON.stringify(history)), history);
});
