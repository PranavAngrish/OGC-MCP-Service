import path from "node:path";

export function defaultMcpPythonPath(repositoryRoot, platform = process.platform) {
  return platform === "win32"
    ? path.win32.join(repositoryRoot, "venv", "Scripts", "python.exe")
    : path.posix.join(repositoryRoot, "venv", "bin", "python");
}
