#!/usr/bin/env node
// Post-build checks: every internal link and anchor in out/ resolves, and
// site-owned copy has no em dashes, en dashes or emoji.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "out");
const failures = [];

function walk(directory, extension) {
  return readdirSync(directory).flatMap((entry) => {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) return entry === "node_modules" ? [] : walk(full, extension);
    return full.endsWith(extension) ? [full] : [];
  });
}

if (!existsSync(out)) {
  console.error("out/ is missing: run `bun run build` first.");
  process.exit(1);
}

const pages = walk(out, ".html");
const idsByFile = new Map(pages.map((file) => [file, new Set([...readFileSync(file, "utf8").matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));

function resolveFile(route) {
  const clean = decodeURI(route).replace(/\/$/, "");
  return [path.join(out, clean || "index", clean ? "" : ""), path.join(out, `${clean}.html`), path.join(out, clean, "index.html"), path.join(out, clean)].find(
    (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
  );
}

let checked = 0;
for (const file of pages) {
  const html = readFileSync(file, "utf8");
  const pageRoute = `/${path.relative(out, file).replace(/index\.html$/, "").replace(/\.html$/, "")}`;
  for (const [, attribute, raw] of html.matchAll(/\s(href|src)="([^"]*)"/g)) {
    const value = raw.replaceAll("&amp;", "&");
    if (!value || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) continue;
    checked += 1;
    const [pathPart, hash] = value.split("#");
    const target = pathPart ? resolveFile(pathPart.startsWith("/") ? pathPart : path.posix.join(pageRoute, pathPart)) : file;
    if (!target) {
      failures.push(`${path.relative(out, file)}: ${attribute} ${value} does not resolve`);
      continue;
    }
    if (hash && target.endsWith(".html") && !idsByFile.get(target)?.has(decodeURIComponent(hash))) {
      failures.push(`${path.relative(out, file)}: anchor #${hash} missing in ${path.relative(out, target)}`);
    }
  }
}

// Every synced page must offer an "Edit this page" link to its real source file
// in the product repository, and that file must exist in the fetched docs/ folder.
const info = JSON.parse(readFileSync(path.join(root, "src", "generated", "source.json"), "utf8"));
const editBase = `https://github.com/${info.repository}/edit/${info.defaultRef}/`;
const sourceFiles = new Set(info.files);
const editLink = (html) => html.match(/<a[^>]*href="([^"]+)"[^>]*>(?:(?!<\/a>).)*Edit this page/s)?.[1];
let editChecked = 0;
for (const { route, source } of info.routes) {
  const file = resolveFile(route);
  if (!file) {
    failures.push(`${route}: page missing from out/`);
    continue;
  }
  const href = editLink(readFileSync(file, "utf8"));
  editChecked += 1;
  if (href !== `${editBase}${source}`) failures.push(`${route}: edit link ${href} should be ${editBase}${source}`);
  if (!sourceFiles.has(source)) failures.push(`${route}: source ${source} does not exist in ${info.repository}`);
}
for (const file of pages) {
  const rel = path.relative(out, file);
  const html = readFileSync(file, "utf8");
  // Redirects from old addresses (public/runner) have no content to edit.
  if (/^(404|_not-found)/.test(rel) || html.includes('http-equiv="refresh"')) continue;
  const href = editLink(html);
  if (!href) failures.push(`${rel}: no "Edit this page" link`);
  else if (!href.startsWith(editBase) && !href.startsWith("https://github.com/payloadbay/docs/edit/master/home/")) failures.push(`${rel}: unexpected edit link ${href}`);
}

const emoji = /\p{Extended_Pictographic}/u;
const siteOwned = [...walk(path.join(root, "home"), ".mdx"), path.join(root, "docs.config.json"), ...walk(path.join(root, "src"), ".tsx"), ...walk(path.join(root, "src"), ".ts")];
for (const file of siteOwned) {
  if (file.includes(`${path.sep}generated${path.sep}`)) continue;
  readFileSync(file, "utf8").split("\n").forEach((line, index) => {
    if (/[–—]/.test(line) || emoji.test(line)) failures.push(`${path.relative(root, file)}:${index + 1}: dash or emoji in site-owned copy`);
  });
}

if (failures.length) {
  console.error(failures.join("\n"));
  console.error(`\n${failures.length} problem(s) found.`);
  process.exit(1);
}
console.log(`Checked ${checked} internal references and ${editChecked} edit links across ${pages.length} pages: all resolve.`);
