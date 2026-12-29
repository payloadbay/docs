import assert from "node:assert/strict";
import test from "node:test";
import { buildPlan, escapeMdx, extractDescription, extractTitle, isExcluded, rewriteLinks, selectSections, slugify, splitSections, splitSummary } from "./sync-docs.mjs";

const context = {
  routes: new Map([
    ["deployment/backup.md", "/self-hosting/backup"],
    ["api.md", "/using/api"],
  ]),
  blobBase: "https://github.com/o/r/blob/master",
  treeBase: "https://github.com/o/r/tree/master",
  docsPrefix: "docs",
};

test("title comes from the first H1 and the H1 is removed", () => {
  const { title, body } = extractTitle("# Operator `install`\n\nBody text.\n");
  assert.equal(title, "Operator install");
  assert.equal(body.trim(), "Body text.");
});

test("a # comment inside a code fence is not a title", () => {
  const { title } = extractTitle("```sh\n# not a title\n```\n\n# Real\n");
  assert.equal(title, "Real");
});

test("relative links become site routes, keeping anchors", () => {
  const result = rewriteLinks("See [backup](backup.md#restore) and [api](../api.md).", { ...context, fromFile: "deployment/retention.md" });
  assert.equal(result, "See [backup](/self-hosting/backup#restore) and [api](/using/api).");
});

test("links to excluded pages and repository files point at GitHub", () => {
  const result = rewriteLinks("[a](review.md) [b](../../packages/x.ts)", { ...context, fromFile: "deployment/a.md" });
  assert.equal(result, "[a](https://github.com/o/r/blob/master/docs/deployment/review.md) [b](https://github.com/o/r/blob/master/packages/x.ts)");
});

test("links inside code fences and external links are untouched", () => {
  const input = "[x](https://example.com)\n```md\n[y](backup.md)\n```";
  assert.equal(rewriteLinks(input, { ...context, fromFile: "deployment/a.md" }), input);
});

test("description is the first plain paragraph", () => {
  assert.match(extractDescription("> note\n\nPayload Bay receives webhooks and stores them.\n"), /^Payload Bay receives/);
});

test("exclude globs match nested and dated notes", () => {
  assert.ok(isExcluded("review-2026-10-18.md", ["review-*.md"]));
  assert.ok(isExcluded("specs/a/b.md", ["specs/**"]));
  assert.ok(!isExcluded("api.md", ["review-*.md"]));
});

test("unmapped, non-excluded pages go to the fallback group in config order", () => {
  const config = {
    exclude: ["review-*.md"],
    fallbackGroup: { title: "More", slug: "more" },
    groups: [{ title: "G", slug: "g", pages: [{ source: "b.md", slug: "b" }, { source: "a.md", slug: "a" }] }],
  };
  const plan = buildPlan(["a.md", "b.md", "new.md", "review-1.md"], config);
  assert.deepEqual(plan.included.map((entry) => entry.route), ["/g/b", "/g/a", "/more/new"]);
  assert.deepEqual(plan.skipped, ["review-1.md"]);
});

test("a plain summary paragraph moves to the description, a linked one stays", () => {
  const plain = splitSummary("This page explains how to install Payload Bay.\n\nMore text.\n");
  assert.equal(plain.description, "This page explains how to install Payload Bay.");
  assert.equal(plain.body.trim(), "More text.");
  assert.equal(plain.inBody, false);
  const linked = splitSummary("See the [guide](a.md) for how to install Payload Bay.\n\nMore.\n");
  assert.match(linked.body, /guide/);
  assert.equal(linked.inBody, true);
});

test("an index page maps to the group route", () => {
  const config = { exclude: [], fallbackGroup: { title: "More", slug: "more" }, groups: [{ title: "G", slug: "g", pages: [{ source: "a.md", slug: "index" }, { source: "b.md", slug: "b" }] }] };
  const { included } = buildPlan(["a.md", "b.md"], config);
  assert.deepEqual(included.map((entry) => entry.route), ["/g", "/g/b"]);
});

const sample = "# API\n\nIntro paragraph.\n\n## One\n\nFirst.\n\n```md\n## not a heading\n```\n\n## Two\n\nSecond.\n\n### Nested\n\nDeep.\n";

test("a page body splits at H2 headings and ignores code fences", () => {
  const { preamble, sections } = splitSections(sample);
  assert.match(preamble, /Intro paragraph/);
  assert.deepEqual(sections.map((section) => section.heading), ["One", "Two"]);
});

test("selectSections keeps the named sections, with their subsections, and optionally the preamble", () => {
  const { body: picked, missing } = selectSections(sample, { preamble: true, sections: ["Two"] });
  assert.match(picked, /Intro paragraph/);
  assert.match(picked, /Second\./);
  assert.match(picked, /### Nested/);
  assert.doesNotMatch(picked, /First\./);
  assert.deepEqual(missing, []);
});

test("a section that is gone from the source is reported and the others are kept", () => {
  const { body, missing } = selectSections(sample, { sections: ["Gone", "Two"] });
  assert.match(body, /Second\./);
  assert.deepEqual(missing, ["Gone"]);
  assert.deepEqual(selectSections(sample, { sections: ["Gone"] }), { body: "", missing: ["Gone"] });
});

test("one source file can feed several pages, and anchors resolve to the page holding the heading", () => {
  const config = {
    exclude: [],
    fallbackGroup: { title: "More", slug: "more" },
    groups: [
      { title: "A", slug: "a", pages: [{ source: "api.md", slug: "index", preamble: true }] },
      { title: "B", slug: "b", pages: [{ source: "api.md", slug: "forwarding", sections: ["Two"] }] },
    ],
  };
  const plan = buildPlan(["api.md"], config);
  assert.deepEqual(plan.included.map((entry) => entry.route), ["/a", "/b/forwarding"]);
  assert.deepEqual(plan.unmapped, []);
  const anchors = new Map([[`api.md#${slugify("Two")}`, "/b/forwarding"]]);
  const routes = new Map([["api.md", "/a"]]);
  const context = { routes, anchors, blobBase: "b", treeBase: "t", docsPrefix: "docs", fromFile: "get-started.md" };
  assert.equal(rewriteLinks("[x](api.md#two) [y](api.md)", context), "[x](/b/forwarding#two) [y](/a)");
  assert.equal(rewriteLinks("[z](api.md#gone)", { ...context, split: new Set(["api.md"]) }), "[z](b/docs/api.md#gone)");
});

test("escapeMdx escapes braces in prose and leaves code alone", () => {
  assert.equal(escapeMdx("Use {id} and `{id}`.\n```\n{id}\n```"), "Use \\{id\\} and `{id}`.\n```\n{id}\n```");
});
