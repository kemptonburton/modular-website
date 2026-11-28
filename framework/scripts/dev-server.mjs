import fs from "node:fs/promises";
import path from "node:path";
import {spawn} from "node:child_process";
import {fileURLToPath, pathToFileURL} from "node:url";
import {randomUUID} from "node:crypto";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const processIsAlive = pid => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code === "EPERM"; }
};

/** Astro servers in one checkout share generated content files, even on
 * different HTTP ports. Own this lock until the child server has stopped.
 */
export async function acquireDevServerLock(root, {isAlive = processIsAlive} = {}) {
  const file = path.join(root, ".astro", "dev-server.lock");
  await fs.mkdir(path.dirname(file), {recursive: true});
  for (let attempt = 0; attempt < 3; attempt++) {
    const identity = {pid: process.pid, token: randomUUID()};
    let handle;
    try { handle = await fs.open(file, "wx"); }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      let previous;
      try { previous = JSON.parse(await fs.readFile(file, "utf8")); }
      catch (readError) {
        if (readError.code === "ENOENT") continue;
        throw new Error("A dev server is starting in this checkout. Wait for it to finish starting before trying again.");
      }
      if (isAlive(previous.pid) || isAlive(previous.serverPid)) {
        throw new Error(`This checkout already has a dev server (PID ${previous.serverPid || previous.pid}${previous.url ? `, ${previous.url}` : ""}). Reuse it or stop it before starting another; different ports still share Astro’s generated content files.`);
      }
      // Only remove the stale record we inspected, preserving a competing owner.
      const current = JSON.parse(await fs.readFile(file, "utf8").catch(() => "null"));
      if (JSON.stringify(current) === JSON.stringify(previous)) await fs.unlink(file).catch(error => {if (error.code !== "ENOENT") throw error;});
      continue;
    }
    try { await handle.writeFile(JSON.stringify(identity)); }
    finally { await handle.close(); }
    return {
      async setServer(pid) {
        identity.serverPid = pid;
        await fs.writeFile(file, JSON.stringify(identity));
      },
      async release() {
        const current = JSON.parse(await fs.readFile(file, "utf8").catch(() => "null"));
        if (current?.token === identity.token) await fs.unlink(file).catch(error => {if (error.code !== "ENOENT") throw error;});
      },
    };
  }
  throw new Error("Another dev server is starting in this checkout. Reuse that server.");
}

export async function startDevServer(args = []) {
  const lock = await acquireDevServerLock(repoRoot);
  const cli = fileURLToPath(new URL("../node_modules/astro/astro.js", import.meta.url));
  let child;
  const forward = signal => { if (child && !child.killed) child.kill(signal); };
  const onInterrupt = () => forward("SIGINT");
  const onTerminate = () => forward("SIGTERM");
  try {
    child = spawn(process.execPath, [cli, "dev", ...args], {cwd: repoRoot, stdio: "inherit", windowsHide: true});
    // Install listeners before awaiting the lock update, including startup errors.
    const finished = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (code, signal) => resolve(code ?? (signal === "SIGINT" ? 130 : 1)));
    });
    process.once("SIGINT", onInterrupt);
    process.once("SIGTERM", onTerminate);
    if (child.pid) await lock.setServer(child.pid);
    process.exitCode = await finished;
  } finally {
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
    if (child && child.exitCode === null && child.signalCode === null) child.kill();
    await lock.release();
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  startDevServer(process.argv.slice(2)).catch(error => {console.error(error.message); process.exitCode = 1;});
}
