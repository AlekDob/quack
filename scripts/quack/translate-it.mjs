#!/usr/bin/env node
// Fills apps/{web,desktop,mobile} it.json from en.json with the local Claude Code CLI (no GT API key).
// Default: translate only keys missing from it.json. `--all`: retranslate everything.
// Options: --app web|desktop|mobile (repeatable, default all), --limit-batches N (pilot runs).
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

const ROOT = NodePath.resolve(import.meta.dirname, "../..");
const APPS = { web: "apps/web", desktop: "apps/desktop", mobile: "apps/mobile" };
const BATCH_SIZE = 150;
const CONCURRENCY = 4;
const MODEL = process.env.QUACK_TRANSLATE_MODEL ?? "claude-sonnet-5-5";

// Style guide for Quack: Italian-first product for beginners.
const SYSTEM_PROMPT = `You translate UI strings of a desktop code editor from English to Italian.
Input: a JSON object {key: value}. Output: ONLY the same JSON object with every value translated. No prose, no code fences.
Rules:
- Same keys, same order. Never change keys.
- A value is either a string or an array of parts. In an array, translate only the plain string items. Keep every non-string part byte-identical: a variable like ["count"], a plural or select like ["n", "plural", {"one": ..., "other": ...}] (keep the variable name, the word plural/select and the case keys such as one, other, =0, yes; translate only the strings in the case values, which are strings or arrays of parts), and objects like {"t": "code", "i": 1, "c": "..."}. You may move non-string parts to fit Italian word order. Inside objects, translate only string values under "c" (child text) and under "b" (branch labels); keep all other fields as is.
- Never invent placeholders and never turn a variable into text.
- Never translate URLs, file paths, code, commands, CLI flags, env vars, keyboard shortcuts (Cmd+K, Ctrl, Shift, Enter...), model or package names.
- Keep leading/trailing spaces and punctuation the way the source has them.
Style: simple, friendly Italian for beginners. Use the "tu" form. Short UI labels (imperative for buttons: "Salva", "Apri"). Avoid jargon when a common Italian word works.
Keep these well-known dev terms in English: commit, branch, push, pull, pull request, merge, worktree, diff, token, prompt, provider, repository, thread, chat, log, plugin, debug. "terminal" becomes "terminale".
Product name: the app is "Quack". Treat "Quack" as masculine (e.g. "Quack è aperto", "a Quack"). Replace every "T3 Code" with "Quack", and "T3" when it means this app. Keep "T3 Connect" and "T3 Chat" unchanged: they are separate services. Do not change URLs or package names (e.g. t3code, @t3tools, t3@1.2).`;

const readJson = (file) => JSON.parse(NodeFS.readFileSync(file, "utf8"));
const parseArgs = (argv) => ({
  all: argv.includes("--all"),
  check: argv.includes("--check"),
  apps: argv.flatMap((a, i) => (argv[i - 1] === "--app" ? [a] : [])),
  limitBatches: Number(argv[argv.indexOf("--limit-batches") + 1]) || Infinity,
});

// General Translation v12 entries: a string, or an array of parts. A part is text (a string),
// a variable ["name"], a plural/select ["name", "plural", {case: string | parts}], or a rich-text
// element {t, i, c, b} whose children "c" and branch labels "b" are text.
// One walker for both uses: `text` handles a text string, `part` handles any non-text part.
const walkValue = (v, text, part) =>
  typeof v === "string"
    ? text(v)
    : Array.isArray(v)
      ? v.map((x) => (typeof x === "string" ? text(x) : part(x)))
      : part(v);
const mapEntries = (obj, fn) => Object.fromEntries(Object.entries(obj).map(([k, x]) => [k, fn(x)]));
const mapPart = (x, text, part) => {
  const sub = (y) => walkValue(y, text, part);
  if (Array.isArray(x)) {
    const [name, kind, cases] = x;
    return cases && typeof cases === "object" ? [name, kind, mapEntries(cases, sub)] : x;
  }
  if (x && typeof x === "object")
    return Object.fromEntries(
      Object.entries(x).map(([k, y]) => [
        k,
        k === "c"
          ? sub(y)
          : k === "b"
            ? mapEntries(y, sub)
            : k === "d"
              ? mapPart(y, text, part)
              : y,
      ]),
    );
  return x;
};

const textLeaves = (v) => {
  const out = [];
  const part = (x) => mapPart(x, text, part);
  const text = (s) => (out.push(s), s);
  walkValue(v, text, part);
  return out;
};

// JSON with sorted object keys: key order carries no meaning in a catalog entry.
const stableJson = (v) =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)))
      : x,
  );

// Structure with text removed. Parts are sorted at every level since Italian may reorder them: in
// the walked tree a parts array starts with null/array/object, a variable or plural with its name.
const skeleton = (v) => {
  const text = () => null;
  const part = (x) => mapPart(x, text, part);
  const norm = (x) => {
    if (Array.isArray(x) && typeof x[0] !== "string")
      return x
        .filter((y) => y !== null)
        .map((y) => stableJson(norm(y)))
        .sort();
    if (Array.isArray(x)) return x.length > 2 && x[2] ? [x[0], x[1], norm(x[2])] : x;
    if (x && typeof x === "object") return mapEntries(x, norm);
    return x;
  };
  return norm(walkValue(v, text, part));
};

// Other T3 service names must survive translation (placeholders are checked by the skeleton).
const placeholderSignature = (v) => {
  const all = textLeaves(v).join("\u0000");
  // Other T3 services keep their name; only "T3 Code" becomes "Quack".
  return String(all.match(/T3 (Connect|Chat)/g)?.length ?? 0);
};

const entryProblem = (source, target) => {
  if (Array.isArray(source) !== Array.isArray(target) || typeof source !== typeof target)
    return "type changed";
  if (stableJson(skeleton(source)) !== stableJson(skeleton(target))) return "structure changed";
  if (placeholderSignature(source) !== placeholderSignature(target)) return "placeholders changed";
  return null;
};

const batchProblems = (batch, result) => {
  if (!result || typeof result !== "object" || Array.isArray(result)) return ["not a JSON object"];
  const keys = Object.keys(batch);
  const extra = Object.keys(result).filter((k) => !(k in batch));
  const problems = extra.map((k) => `${k}: unexpected key`);
  for (const k of keys) {
    const p = k in result ? entryProblem(batch[k], result[k]) : "missing";
    if (p) problems.push(`${k}: ${p}`);
  }
  return problems;
};

// One headless CLI call, no tools, no MCP, no saved session: it only has to return JSON.
const runClaude = (input) =>
  new Promise((resolve, reject) => {
    const args = [
      "-p",
      "--model",
      MODEL,
      "--output-format",
      "json",
      "--system-prompt",
      SYSTEM_PROMPT,
      "--tools",
      "",
      "--strict-mcp-config",
      "--no-session-persistence",
    ];
    const child = NodeChildProcess.spawn("claude", args, {
      cwd: NodeOS.tmpdir(),
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`claude exited ${code}: ${err || out}`)),
    );
    child.stdin.end(JSON.stringify(input, null, 1));
  });

const parseReply = (raw) => {
  const reply = JSON.parse(raw);
  if (reply.is_error) throw new Error(`claude error: ${reply.result}`);
  const text = String(reply.result)
    .trim()
    .replace(/^```(?:json)?\s*/, "")
    .replace(/\s*```$/, "");
  return JSON.parse(text);
};

// Keep the entries that pass and retry only the bad ones (smaller each time): one slip must not
// throw away a whole batch of 150.
const translateBatch = async (batch, label) => {
  const done = {};
  let pending = Object.keys(batch);
  for (let attempt = 1; attempt <= 3 && pending.length > 0; attempt++) {
    const part = Object.fromEntries(pending.map((k) => [k, batch[k]]));
    let problems = [];
    try {
      const result = parseReply(await runClaude(part));
      problems = batchProblems(part, result);
      const bad = new Set(problems.map((p) => p.split(":")[0]));
      for (const k of pending) if (!bad.has(k) && k in result) done[k] = result[k];
    } catch (error) {
      problems = [String(error.message ?? error).slice(0, 500)];
    }
    pending = pending.filter((k) => !(k in done));
    if (pending.length > 0)
      console.warn(
        `${label} attempt ${attempt}: ${pending.length} left\n  ${problems.slice(0, 5).join("\n  ")}`,
      );
  }
  if (pending.length > 0) console.warn(`${label}: gave up on ${pending.length} keys`);
  return done;
};

const chunk = (list, size) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, i * size + size),
  );

// Small worker pool: CLI calls are slow, but too many at once hit rate limits.
const runPool = async (tasks, limit) => {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
};

// Keys in en.json order; keys en.json no longer has are dropped (i18n-check requires parity).
const writeCatalog = (file, source, target) => {
  const ordered = Object.fromEntries(
    Object.keys(source)
      .filter((k) => k in target)
      .map((k) => [k, target[k]]),
  );
  NodeFS.writeFileSync(file, `${JSON.stringify(ordered, null, 2)}\n`);
  return Object.keys(ordered).length;
};

const translateApp = async (name, options) => {
  const dir = NodePath.join(ROOT, APPS[name], "src/i18n/translations");
  const source = readJson(NodePath.join(dir, "en.json"));
  const file = NodePath.join(dir, "it.json");
  const target = !options.all && NodeFS.existsSync(file) ? readJson(file) : {};
  const todo = Object.keys(source).filter((k) => !(k in target));
  const batches = chunk(todo, BATCH_SIZE).slice(0, options.limitBatches);
  console.log(`${name}: ${todo.length} keys to translate, running ${batches.length} batches`);
  const failed = [];
  await runPool(
    batches.map((keys, i) => async () => {
      const label = `${name} batch ${i + 1}/${batches.length}`;
      try {
        Object.assign(
          target,
          await translateBatch(Object.fromEntries(keys.map((k) => [k, source[k]])), label),
        );
        writeCatalog(file, source, target); // save progress so a crash does not lose finished batches
        console.log(`${label} ok`);
      } catch (error) {
        failed.push(label);
        console.error(error.message);
      }
    }),
    CONCURRENCY,
  );
  const total = writeCatalog(file, source, target);
  console.log(`${name}: it.json has ${total}/${Object.keys(source).length} keys`);
  return failed;
};

// --check: offline validation of it.json against en.json (key parity + entry rules). `--fix` drops bad
// entries so the next run retranslates them.
const checkApp = (name, fix) => {
  const dir = NodePath.join(ROOT, APPS[name], "src/i18n/translations");
  const source = readJson(NodePath.join(dir, "en.json"));
  const file = NodePath.join(dir, "it.json");
  const target = readJson(file);
  const problems = batchProblems(source, target);
  if (fix) {
    for (const p of problems) delete target[p.split(":")[0]];
    writeCatalog(file, source, target);
  }
  console.log(`${name}: ${problems.length} problems${fix ? " (bad entries removed)" : ""}`);
  for (const p of problems.slice(0, 20)) console.log(`  ${p}`);
  return problems.length;
};

const main = async () => {
  const options = parseArgs(process.argv.slice(2));
  const apps = options.apps.length ? options.apps : Object.keys(APPS);
  if (options.check) {
    const fix = process.argv.includes("--fix");
    if (apps.map((app) => checkApp(app, fix)).some((n) => n > 0)) process.exitCode = 1;
    return;
  }
  const failed = [];
  for (const app of apps) failed.push(...(await translateApp(app, options)));
  if (failed.length) {
    console.error(`Failed batches: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
};

await main();
