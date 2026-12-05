#!/usr/bin/env node
// Fetches docs/ from the product repository and converts plain GitHub Markdown
// into the content tree Fumadocs expects. Generated output is never committed.
//
//   DOCS_SOURCE_DIR   local docs directory (or a repository root containing docs/)
//   DOCS_REF          branch, tag or commit to fetch (default: docs.config.json)
//   DOCS_SOURCE_REPO  override the source repository (owner/name)
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function globToRegExp(glob) {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\u0000")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0000/g, ".*");
  return new RegExp(`^${escaped}$`);
}

export function isExcluded(file, patterns) {
  return patterns.some((pattern) => globToRegExp(pattern).test(file));
}

// Applies `transform` to prose only: fenced code blocks are left untouched.
export function mapProse(markdown, transform) {
  const lines = markdown.split("\n");
  let fence = null;
  return lines
    .map((line) => {
      const marker = line.match(/^\s*(`{3,}|~{3,})/);
      if (marker) {
        if (!fence) fence = marker[1][0];
        else if (marker[1][0] === fence) fence = null;
        return line;
      }
      return fence ? line : transform(line);
    })
    .join("\n");
}

export function extractTitle(markdown) {
  const lines = markdown.split("\n");
  let fence = false;
  for (let index = 0; index < lines.length; index += 1) {
    if (/^\s*(```|~~~)/.test(lines[index])) fence = !fence;
    const match = !fence && lines[index].match(/^#\s+(.+?)\s*#*\s*$/);
    if (match) {
      const rest = [...lines.slice(0, index), ...lines.slice(index + 1)].join("\n").replace(/^\s+/, "");
      return { title: stripInline(match[1]), body: rest };
    }
  }
  return { title: null, body: markdown };
}

export function stripInline(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[`*_]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Finds the first plain paragraph. `whole` is true when the description is that
// paragraph unchanged (not shortened), which makes it safe to move out of the body.
function findSummary(body) {
  const blocks = body.split(/\n\s*\n/);
  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed || /^(#|>|[-*+]\s|\d+\.\s|\||```|~~~|<)/.test(trimmed)) continue;
    const text = stripInline(trimmed);
    if (text.length < 20) continue;
    if (text.length <= 200) return { block, text, whole: true };
    const cut = text.slice(0, 200);
    const sentence = cut.match(/^(.*[.!?])\s/);
    return { block, text: sentence ? sentence[1] : `${cut.replace(/\s+\S*$/, "")}...`, whole: false };
  }
  return undefined;
}

export function extractDescription(body) {
  return findSummary(body)?.text;
}

// The page header already shows the description, so a summary paragraph that is
// reproduced verbatim as the description (no links or code) is removed from the body.
// Otherwise the paragraph stays and the header description is hidden.
export function splitSummary(body) {
  const summary = findSummary(body);
  if (!summary) return { description: undefined, body, inBody: false };
  const plain = summary.whole && summary.text === summary.block.replace(/\s+/g, " ").trim();
  if (plain) return { description: summary.text, body: body.replace(summary.block, "").replace(/^\s+/, ""), inBody: false };
  return { description: summary.text, body, inBody: true };
}

// Resolves a relative link found in `fromFile` (docs-relative path).
export function rewriteLinks(markdown, { fromFile, routes, blobBase, treeBase, docsPrefix }) {
  const resolveTarget = (target) => {
    if (/^([a-z][a-z0-9+.-]*:|\/\/|#|mailto:)/i.test(target)) return target;
    const [pathPart, ...hashParts] = target.split("#");
    const hash = hashParts.length ? `#${hashParts.join("#")}` : "";
    if (!pathPart) return target;
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), decodeURI(pathPart)));
    if (routes.has(resolved)) return `${routes.get(resolved)}${hash}`;
    const insideDocs = !resolved.startsWith("..");
    const repoPath = insideDocs ? path.posix.join(docsPrefix, resolved) : path.posix.normalize(path.posix.join(docsPrefix, resolved));
    const isDirectory = pathPart.endsWith("/") || !path.posix.extname(repoPath);
    return `${isDirectory ? treeBase : blobBase}/${repoPath}${hash}`;
  };

  return mapProse(markdown, (line) =>
    line
      .replace(/(\]\()(<?)([^)\s>]+)(>?)((?:\s+"[^"]*")?\))/g, (_all, open, lt, target, gt, close) => `${open}${lt}${resolveTarget(target)}${gt}${close}`)
      .replace(/^(\s*\[[^\]]+\]:\s*)(\S+)/, (_all, head, target) => `${head}${resolveTarget(target)}`),
  );
}

function yamlString(value) {
  return JSON.stringify(value);
}

export function listMarkdown(directory, base = directory) {
  const found = [];
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) found.push(...listMarkdown(full, base));
    else if (entry.endsWith(".md")) found.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return found.sort();
}

export function buildPlan(files, config) {
  const mapped = new Map();
  for (const group of config.groups) {
    for (const page of group.pages) {
      const index = page.slug === "index";
      mapped.set(page.source, { group, page, index, route: index ? `/${group.slug}` : `/${group.slug}/${page.slug}` });
    }
  }
  const included = [];
  const skipped = [];
  const unmapped = [];
  for (const file of files) {
    if (mapped.has(file)) included.push({ file, ...mapped.get(file) });
    else if (isExcluded(file, config.exclude)) skipped.push(file);
    else unmapped.push(file);
  }
  const missing = [...mapped.keys()].filter((source) => !files.includes(source));
  const fallback = config.fallbackGroup;
  const fallbackPages = unmapped.map((file) => ({
    file,
    group: fallback,
    index: false,
    page: { source: file, slug: path.posix.basename(file, ".md").toLowerCase() },
    route: `/${fallback.slug}/${path.posix.basename(file, ".md").toLowerCase()}`,
  }));
  // Keep the order declared in docs.config.json; fallback pages follow.
  const order = [...mapped.keys()];
  included.sort((a, b) => order.indexOf(a.file) - order.indexOf(b.file));
  return { included: [...included, ...fallbackPages], skipped, unmapped, missing };
}

function resolveDocsDirectory(config) {
  const local = process.env.DOCS_SOURCE_DIR;
  if (local) {
    const absolute = path.resolve(local);
    const nested = path.join(absolute, config.source.docsPath);
    const directory = existsSync(nested) && statSync(nested).isDirectory() ? nested : absolute;
    let sha = "local";
    try {
      sha = execFileSync("git", ["-C", directory, "rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {}
    return { directory, sha, cleanup: () => {} };
  }

  const repository = process.env.DOCS_SOURCE_REPO || config.source.repository;
  const ref = process.env.DOCS_REF || config.source.defaultRef;
  const workdir = mkdtempSync(path.join(tmpdir(), "pb-docs-"));
  const git = (...args) => execFileSync("git", args, { cwd: workdir, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
  git("init", "-q");
  git("remote", "add", "origin", `https://github.com/${repository}.git`);
  git("sparse-checkout", "set", config.source.docsPath);
  git("fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", ref);
  git("checkout", "-q", "FETCH_HEAD");
  const sha = git("rev-parse", "HEAD");
  return { directory: path.join(workdir, config.source.docsPath), sha, cleanup: () => rmSync(workdir, { recursive: true, force: true }) };
}

function main() {
  const config = JSON.parse(readFileSync(path.join(root, "docs.config.json"), "utf8"));
  const repository = process.env.DOCS_SOURCE_REPO || config.source.repository;
  const ref = process.env.DOCS_REF || config.source.defaultRef;
  const { directory, sha, cleanup } = resolveDocsDirectory(config);

  try {
    const files = listMarkdown(directory);
    const plan = buildPlan(files, config);
    if (plan.missing.length) {
      console.warn(`warning: mapped in docs.config.json but absent from the source: ${plan.missing.join(", ")}`);
    }
    if (plan.unmapped.length) {
      console.warn(`warning: unmapped pages placed in "${config.fallbackGroup.title}": ${plan.unmapped.join(", ")}`);
    }

    const routes = new Map(plan.included.map((entry) => [entry.file, entry.route]));
    const linkContext = {
      routes,
      blobBase: `https://github.com/${repository}/blob/${ref}`,
      treeBase: `https://github.com/${repository}/tree/${ref}`,
      docsPrefix: config.source.docsPath,
    };

    const contentDir = path.join(root, "content");
    rmSync(contentDir, { recursive: true, force: true });
    mkdirSync(contentDir, { recursive: true });

    for (const entry of plan.included) {
      const raw = readFileSync(path.join(directory, entry.file), "utf8");
      const { title: heading, body } = extractTitle(raw);
      const title = entry.page.title || heading || path.posix.basename(entry.file, ".md");
      const { description, body: pageBody, inBody } = splitSummary(body);
      const rewritten = rewriteLinks(pageBody, { ...linkContext, fromFile: entry.file });
      const frontmatter = [
        "---",
        `title: ${yamlString(title)}`,
        description ? `description: ${yamlString(description)}` : null,
        inBody ? "descriptionInBody: true" : null,
        `source: ${yamlString(`${config.source.docsPath}/${entry.file}`)}`,
        "---",
        "",
      ]
        .filter((line) => line !== null)
        .join("\n");
      const base = path.join(contentDir, entry.route.slice(1));
      const target = entry.index ? path.join(base, "index.md") : `${base}.md`;
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, `${frontmatter}\n${rewritten.trimEnd()}\n`);
    }

    // Each group is a folder: an "index" page makes the folder label a link.
    const groups = [...config.groups, ...(plan.unmapped.length ? [config.fallbackGroup] : [])];
    for (const group of groups) {
      const pages = plan.included.filter((entry) => entry.group.slug === group.slug && !entry.index);
      const authored = group.authored || [];
      mkdirSync(path.join(contentDir, group.slug), { recursive: true });
      for (const name of authored) cpSync(path.join(root, "home", `${name}.mdx`), path.join(contentDir, group.slug, `${name}.mdx`));
      const meta = { title: group.title, defaultOpen: true, pages: [...pages.map((entry) => path.posix.basename(entry.route)), ...authored] };
      writeFileSync(path.join(contentDir, group.slug, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);
    }
    const rootPages = ["index", ...groups.map((group) => group.slug)];
    writeFileSync(path.join(contentDir, "meta.json"), `${JSON.stringify({ pages: rootPages }, null, 2)}\n`);

    cpSync(path.join(root, "home", "index.mdx"), path.join(contentDir, "index.mdx"));

    const generated = path.join(root, "src", "generated");
    mkdirSync(generated, { recursive: true });
    writeFileSync(
      path.join(generated, "source.json"),
      `${JSON.stringify(
        {
          repository,
          ref,
          sha,
          docsPath: config.source.docsPath,
          defaultRef: config.source.defaultRef,
          pages: plan.included.length,
          skipped: plan.skipped.length,
          // Route to source file, and every file found in the source docs/ folder: used by `bun run check`.
          routes: plan.included.map((entry) => ({ route: entry.route, source: `${config.source.docsPath}/${entry.file}` })),
          files: files.map((file) => `${config.source.docsPath}/${file}`),
        },
        null,
        2,
      )}\n`,
    );

    console.log(`Synced ${plan.included.length} pages from ${repository}@${sha.slice(0, 7)} (${plan.skipped.length} internal notes excluded).`);
  } finally {
    cleanup();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
