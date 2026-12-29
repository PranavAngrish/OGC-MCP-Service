import assert from "node:assert/strict";
import test from "node:test";
import { streamChat } from "../src/lib/chat.ts";

async function readChunks(t, chunks) {
  const encoder = new TextEncoder();
  const events = [];
  t.mock.method(globalThis, "fetch", async () =>
    new Response(new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    })),
  );
  await streamChat("hello", "session", "response", (event) => events.push(event));
  return events;
}

const expected = [
  { event: "message", data: { text: "hello" } },
  { event: "done", data: {} },
];

test("dispatches LF-separated events", async (t) => {
  assert.deepEqual(await readChunks(t, [
    'event: message\ndata: {"text":"hello"}\n\n',
    'event: done\ndata: {}\n\n',
  ]), expected);
});

test("dispatches CRLF even when split across network chunks", async (t) => {
  assert.deepEqual(await readChunks(t, [
    'event: message\r\ndata: {"text":"hello"}\r',
    '\n\r',
    '\nevent: done\r\ndata: {}\r\n\r\n',
  ]), expected);
});

test("dispatches CR-only line endings", async (t) => {
  assert.deepEqual(await readChunks(t, [
    'event: message\rdata: {"text":"hello"}\r\r',
    'event: done\rdata: {}\r\r',
  ]), expected);
});

test("accepts a terminal event without a final blank line", async (t) => {
  assert.deepEqual(await readChunks(t, [
    'event: message\n',
    'data: {"text":"hello"}\n\n',
    'event: done\ndata: {}',
  ]), expected);
});

test("rejects a stream without a terminal event", async (t) => {
  await assert.rejects(
    readChunks(t, ['event: message\ndata: {"text":"hello"}\n\n']),
    /ended before the gateway sent a completion event/,
  );
});
