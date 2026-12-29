#!/usr/bin/env node
// Fetches docs/ from the product repository and converts plain GitHub Markdown
// into the content tree Fumadocs expects. Generated output is never committed.
//
//   DOCS_SOURCE_DIR   local docs directory (or a repository root containing docs/)
//   DOCS_REF          branch, tag or commit to fetch (default: docs.config.json)
//   DOCS_SOURCE_REPO  override the source repository (owner/name)
//   PAYLOADBAY_OPENAPI_URL  fetch the OpenAPI document from this URL instead of
//                     generating it from packages/contracts of the product repository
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

export function slugify(text) {
  return stripInline(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s/g, "-");
}

// Splits a page body at its H2 headings (fenced code is respected).
// `preamble` is the text before the first H2.
export function splitSections(markdown) {
  const lines = markdown.split("\n");
  const sections = [];
  const preamble = [];
  let current = null;
  let fence = null;
  for (const line of lines) {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1][0];
      else if (marker[1][0] === fence) fence = null;
    }
    const heading = !fence && !marker ? line.match(/^##\s+(.+?)\s*#*\s*$/) : null;
    if (heading) {
      current = { heading: stripInline(heading[1]), lines: [line] };
      sections.push(current);
    } else if (current) current.lines.push(line);
    else preamble.push(line);
  }
  return { preamble: preamble.join("\n"), sections: sections.map((section) => ({ heading: section.heading, text: section.lines.join("\n") })) };
}

// Keeps only the named H2 sections (and optionally the preamble) of a page body.
// The product repository can rename or remove a section at any time, so a name that is
// gone is returned in `missing` instead of stopping the whole site from publishing.
export function selectSections(markdown, { preamble = false, sections = [] }) {
  const parts = splitSections(markdown);
  const found = sections.map((name) => parts.sections.find((section) => section.heading === name));
  const body = [preamble ? parts.preamble.trimEnd() : null, ...found.map((section) => section?.text.trimEnd())].filter(Boolean).join("\n\n");
  return { body, missing: sections.filter((_name, index) => !found[index]) };
}

// GitHub Actions shows these on the run's summary page.
function warn(message) {
  console.warn(process.env.GITHUB_ACTIONS ? `::warning::${message}` : `warning: ${message}`);
}

// Resolves a relative link found in `fromFile` (docs-relative path).
export function rewriteLinks(markdown, { fromFile, routes, anchors = new Map(), split = new Set(), blobBase, treeBase, docsPrefix }) {
  const resolveTarget = (target) => {
    if (/^([a-z][a-z0-9+.-]*:|\/\/|#|mailto:)/i.test(target)) return target;
    const [pathPart, ...hashParts] = target.split("#");
    const hash = hashParts.length ? `#${hashParts.join("#")}` : "";
    if (!pathPart) return target;
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), decodeURI(pathPart)));
    // A page that is split over several routes sends anchors to the route that holds the section.
    // A section of such a file that no page takes is only in the repository, so link there.
    const unpublished = hash && split.has(resolved) && !anchors.has(`${resolved}${hash}`);
    if (routes.has(resolved) && !unpublished) return `${anchors.get(`${resolved}${hash}`) ?? routes.get(resolved)}${hash}`;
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

// Escapes MDX syntax characters in prose and inline code spans are left alone.
export function escapeMdx(markdown) {
  return mapProse(markdown, (line) =>
    line
      .split(/(`[^`]*`)/)
      .map((part, index) => (index % 2 ? part : part.replace(/[{}]/g, "\\$&").replace(/<(?!\/?[A-Za-z][^>]*>)/g, "&lt;")))
      .join(""),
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

// A source file normally becomes one page. An entry with `sections` (and/or `preamble`)
// takes only those H2 sections, so one file can feed several pages.
export function buildPlan(files, config) {
  const mapped = new Map();
  const entries = [];
  for (const group of config.groups) {
    for (const page of group.pages) {
      const index = page.slug === "index";
      const entry = { file: page.source, group, page, index, route: index ? `/${group.slug}` : `/${group.slug}/${page.slug}` };
      entries.push(entry);
      if (!mapped.has(page.source)) mapped.set(page.source, entry);
    }
  }
  const included = [];
  const skipped = [];
  const unmapped = [];
  for (const entry of entries) if (files.includes(entry.file)) included.push(entry);
  for (const file of files) {
    if (mapped.has(file)) continue;
    if (isExcluded(file, config.exclude)) skipped.push(file);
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
    // The product repository root, when the local path is a checkout (it holds packages/contracts).
    const repoRoot = directory === nested ? absolute : path.dirname(directory);
    return { directory, repoRoot, sha, cleanup: () => {} };
  }

  const repository = process.env.DOCS_SOURCE_REPO || config.source.repository;
  const ref = process.env.DOCS_REF || config.source.defaultRef;
  const workdir = mkdtempSync(path.join(tmpdir(), "pb-docs-"));
  const git = (...args) => execFileSync("git", args, { cwd: workdir, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
  git("init", "-q");
  git("remote", "add", "origin", `https://github.com/${repository}.git`);
  git("sparse-checkout", "set", config.source.docsPath, ...(config.openapi?.contractsPath ? [config.openapi.contractsPath] : []));
  git("fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", ref);
  git("checkout", "-q", "FETCH_HEAD");
  const sha = git("rev-parse", "HEAD");
  return { directory: path.join(workdir, config.source.docsPath), repoRoot: workdir, sha, cleanup: () => rmSync(workdir, { recursive: true, force: true }) };
}

// Writes src/generated/openapi.json. The OpenAPI document is not a file in the product
// repository: it is generated by code in packages/contracts (the same code that serves
// /api/openapi.json). Unless PAYLOADBAY_OPENAPI_URL names a document to fetch, that code
// is copied from the fetched checkout and run with Bun against this repository's zod.
// The document is public contract only and needs no credentials.
async function writeOpenApi(config, repoRoot) {
  const target = path.join(root, "src", "generated", "openapi.json");
  mkdirSync(path.dirname(target), { recursive: true });
  const url = process.env.PAYLOADBAY_OPENAPI_URL;
  let document;
  if (url) {
    const response = await fetch(url, { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`PAYLOADBAY_OPENAPI_URL returned HTTP ${response.status}`);
    document = await response.json();
  } else {
    const contracts = path.join(repoRoot, config.openapi.contractsPath, "src");
    if (!existsSync(path.join(contracts, "openapi.ts"))) {
      throw new Error(`${config.openapi.contractsPath}/src/openapi.ts is not in the source checkout: set DOCS_SOURCE_DIR to a repository checkout or PAYLOADBAY_OPENAPI_URL to an OpenAPI document`);
    }
    const copy = path.join(root, ".openapi-src", "contracts");
    rmSync(path.join(root, ".openapi-src"), { recursive: true, force: true });
    mkdirSync(path.dirname(copy), { recursive: true });
    cpSync(contracts, copy, { recursive: true });
    const runner = path.join(root, "scripts", "emit-openapi.ts");
    document = JSON.parse(execFileSync("bun", [runner, path.join(copy, "openapi.ts")], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
    rmSync(path.join(root, ".openapi-src"), { recursive: true, force: true });
  }
  // The playground needs a server to send requests to: the reader's own instance.
  document.servers = [
    {
      url: "{instance}",
      description: "Your Payload Bay instance",
      variables: { instance: { default: config.openapi.exampleServer } },
    },
  ];
  writeFileSync(target, `${JSON.stringify(document)}\n`);
  return Object.keys(document.paths ?? {}).length;
}

async function main() {
  const config = JSON.parse(readFileSync(path.join(root, "docs.config.json"), "utf8"));
  const repository = process.env.DOCS_SOURCE_REPO || config.source.repository;
  const ref = process.env.DOCS_REF || config.source.defaultRef;
  const { directory, repoRoot, sha, cleanup } = resolveDocsDirectory(config);

  try {
    const files = listMarkdown(directory);
    const plan = buildPlan(files, config);
    if (plan.missing.length) {
      warn(`mapped in docs.config.json but absent from the source: ${plan.missing.join(", ")}`);
    }
    if (plan.unmapped.length) {
      warn(`unmapped pages placed in "${config.fallbackGroup.title}": ${plan.unmapped.join(", ")}`);
    }

    const prepared = plan.included.map((entry) => {
      const raw = readFileSync(path.join(directory, entry.file), "utf8");
      const { title: heading, body } = extractTitle(raw);
      if (!entry.page.sections && !entry.page.preamble) return { entry, heading, body };
      const selected = selectSections(body, { preamble: entry.page.preamble, sections: entry.page.sections });
      if (selected.missing.length) warn(`section(s) in docs.config.json but not in ${entry.file}, left out of ${entry.route}: ${selected.missing.join(", ")}`);
      return { entry, heading, body: selected.body };
    }).filter(({ entry, body }) => {
      if (body || !entry.page.sections) return true;
      warn(`${entry.route} is not published: none of its sections are in ${entry.file}`);
      return false;
    });
    plan.included = prepared.map(({ entry }) => entry);

    const routes = new Map();
    for (const entry of plan.included) if (!routes.has(entry.file)) routes.set(entry.file, entry.route);

    // Anchors of a file that is split over several pages resolve to the page holding the heading.
    const anchors = new Map();
    const split = new Set();
    for (const { entry, body } of prepared) {
      if (!entry.page.sections && !entry.page.preamble) continue;
      split.add(entry.file);
      for (const [, , text] of mapProse(body, (line) => line).matchAll(/^(#{2,4})\s+(.+?)\s*#*\s*$/gm)) anchors.set(`${entry.file}#${slugify(text)}`, entry.route);
    }
    const linkContext = {
      routes,
      anchors,
      split,
      blobBase: `https://github.com/${repository}/blob/${ref}`,
      treeBase: `https://github.com/${repository}/tree/${ref}`,
      docsPrefix: config.source.docsPath,
    };

    const contentDir = path.join(root, "content");
    rmSync(contentDir, { recursive: true, force: true });
    mkdirSync(contentDir, { recursive: true });

    for (const { entry, heading, body } of prepared) {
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
      // Plain Markdown stays .md. A page that gets authored MDX appended is .mdx, so its prose is escaped.
      const appended = entry.page.append ? readFileSync(path.join(root, "home", "snippets", `${entry.page.append}.mdx`), "utf8").trim() : null;
      const text = appended === null ? rewritten.trimEnd() : `${escapeMdx(rewritten.trimEnd())}\n\n${appended}`;
      const base = path.join(contentDir, entry.route.slice(1));
      const extension = appended === null ? "md" : "mdx";
      const target = entry.index ? path.join(base, `index.${extension}`) : `${base}.${extension}`;
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, `${frontmatter}\n${text}\n`);
    }

    // Each group is a folder: an "index" page makes the folder label a link.
    const groups = [...config.groups, ...(plan.unmapped.length ? [config.fallbackGroup] : [])];
    for (const group of groups) {
      const pages = plan.included.filter((entry) => entry.group.slug === group.slug && !entry.index);
      const authored = group.authored || [];
      mkdirSync(path.join(contentDir, group.slug), { recursive: true });
      for (const name of authored) cpSync(path.join(root, "home", `${name}.mdx`), path.join(contentDir, group.slug, `${name}.mdx`));
      // The group holding the site entry page: src/lib/source.ts serves it at "/".
      if (group.entry) cpSync(path.join(root, "home", `${group.entry}.mdx`), path.join(contentDir, group.slug, `${group.entry}.mdx`));
      // A group with `rest` also holds generated pages (the API reference): src/lib/source.ts merges its meta.json.
      if (group.rest) continue;
      const hasIndex = plan.included.some((entry) => entry.group.slug === group.slug && entry.index);
      // Each group is a root folder: the sidebar shows it as a tab with its own icon and description.
      const meta = {
        title: group.title,
        ...(group.description ? { description: group.description } : {}),
        ...(group.icon ? { icon: group.icon } : {}),
        root: true,
        pages: [...(group.entry ? [group.entry] : []), ...(hasIndex ? ["index"] : []), ...pages.map((entry) => path.posix.basename(entry.route)), ...authored],
      };
      writeFileSync(path.join(contentDir, group.slug, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);
    }
    const rootPages = groups.map((group) => group.slug);
    writeFileSync(path.join(contentDir, "meta.json"), `${JSON.stringify({ pages: rootPages }, null, 2)}\n`);

    const operations = await writeOpenApi(config, repoRoot);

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
          operations,
          skipped: plan.skipped.length,
          // Route to source file, and every file found in the source docs/ folder: used by `bun run check`.
          routes: plan.included.map((entry) => ({ route: entry.route, source: `${config.source.docsPath}/${entry.file}` })),
          files: files.map((file) => `${config.source.docsPath}/${file}`),
        },
        null,
        2,
      )}\n`,
    );

    console.log(`Synced ${plan.included.length} pages and ${operations} API paths from ${repository}@${sha.slice(0, 7)} (${plan.skipped.length} internal notes excluded).`);
  } finally {
    cleanup();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
