import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = path.join(root, ".next", "standalone");
const serverDir = path.join(root, "src-tauri", "resources", "server");

function fail(message) {
  console.error(`desktop stage failed: ${message}`);
  process.exit(1);
}

async function readEnvUrl() {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  for (const file of [".env.local", ".env.production", ".env"]) {
    const candidate = path.join(root, file);
    if (!existsSync(candidate)) continue;
    const content = await readFile(candidate, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*NEXT_PUBLIC_API_URL\s*=\s*(.+?)\s*$/);
      if (match) return match[1].replace(/^["']|["']$/g, "");
    }
  }
  return "";
}

if (!existsSync(path.join(standalone, "server.js"))) {
  fail("run `npm run build` first (.next/standalone/server.js is missing)");
}

const apiUrl = (await readEnvUrl()).replace(/\/+$/, "");
if (!/^https?:\/\//.test(apiUrl)) {
  fail("NEXT_PUBLIC_API_URL must be an http(s) URL (set it in the environment or .env.local)");
}

await mkdir(serverDir, { recursive: true });
for (const entry of await readdir(serverDir)) {
  if (entry !== "node.exe") await rm(path.join(serverDir, entry), { recursive: true, force: true });
}

await cp(standalone, serverDir, { recursive: true, dereference: true });
await cp(path.join(root, ".next", "static"), path.join(serverDir, ".next", "static"), {
  recursive: true,
});
if (existsSync(path.join(root, "public"))) {
  await cp(path.join(root, "public"), path.join(serverDir, "public"), { recursive: true });
}

const nodeTarget = path.join(serverDir, "node.exe");
const nodeSource = process.execPath;
const sameSize =
  existsSync(nodeTarget) &&
  (await stat(nodeTarget)).size === (await stat(nodeSource)).size;
if (!sameSize) await cp(nodeSource, nodeTarget);

await writeFile(path.join(serverDir, "api-url.txt"), `${apiUrl}\n`, "utf8");

console.log(`staged desktop server from ${standalone}`);
console.log(`backend: ${apiUrl}`);
console.log(`node: ${nodeSource}`);
