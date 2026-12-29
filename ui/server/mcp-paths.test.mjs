import assert from "node:assert/strict";
import test from "node:test";
import { defaultMcpPythonPath } from "./mcp-paths.mjs";

test("uses the Windows virtual environment executable", () => {
  assert.equal(
    defaultMcpPythonPath("C:\\Users\\developer\\OGC MCP", "win32"),
    "C:\\Users\\developer\\OGC MCP\\venv\\Scripts\\python.exe",
  );
});

test("preserves the POSIX virtual environment executable", () => {
  for (const platform of ["linux", "darwin"]) {
    assert.equal(
      defaultMcpPythonPath("/home/developer/OGC MCP", platform),
      "/home/developer/OGC MCP/venv/bin/python",
    );
  }
});
