/*
 * AMRIT – Accessible Medical Records via Integrated Technology
 * Integrated EHR (Electronic Health Records) Solution
 *
 * Copyright (C) "Piramal Swasthya Management and Research Institute"
 *
 * This file is part of AMRIT.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see https://www.gnu.org/licenses/.
 */

const test = require("node:test");
const assert = require("node:assert");

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { findViolations, main } = require("./check-index-csp");

const CLEAN_HTML = `<!doctype html>
<html lang="en">
  <head>
    <base href="./" />
    <link rel="stylesheet" href="styles.css" crossorigin="anonymous" />
    <script src="https://cdn.example.org/bootstrap.bundle.min.js" integrity="sha384-x"></script>
  </head>
  <body>
    <app-root>Text mentioning onload= and javascript: is fine</app-root>
    <script src="runtime.js" type="module"></script>
    <script type="module" src="main.js"></script>
  </body>
</html>`;

function tempIndex(t, html) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "check-index-csp-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, "index.html");
  if (html !== undefined) {
    fs.writeFileSync(file, html);
  }
  return file;
}

test("findViolations accepts external scripts, links and plain text", () => {
  assert.deepStrictEqual(findViolations(CLEAN_HTML), []);
});

test("findViolations flags an inline script", () => {
  assert.deepStrictEqual(findViolations("<script>alert(1)</script>"), [
    "inline <script> found",
  ]);
});

test("findViolations flags an inline module script", () => {
  assert.deepStrictEqual(
    findViolations('<script type="module">import("x")</script>'),
    ["inline <script> found"],
  );
});

test("findViolations does not treat data-src as src", () => {
  assert.deepStrictEqual(findViolations('<script data-src="x.js"></script>'), [
    "inline <script> found",
  ]);
});

for (const handler of [
  "<link rel=\"stylesheet\" href=\"styles.css\" media=\"print\" onload=\"this.media='all'\">",
  "<img src=x ONERROR='alert(1)'>",
  "<body onclick = alert(1)>",
]) {
  test(`findViolations flags the event handler in ${handler}`, () => {
    const violations = findViolations(handler);
    assert.strictEqual(violations.length, 1);
    assert.match(violations[0], /^inline event handler "on[a-z]+" found$/);
  });
}

test("findViolations flags a javascript: URL", () => {
  assert.deepStrictEqual(findViolations('<a href=" javascript:alert(1)">x</a>'), [
    "javascript: URL found",
  ]);
});

test("findViolations reports every violation", () => {
  const html = '<script>x</script><img src=x onerror=y><a href="javascript:z">';
  assert.strictEqual(findViolations(html).length, 3);
});

test("main returns 0 and reports OK for a clean file", (t) => {
  const file = tempIndex(t, CLEAN_HTML);
  const out = [];
  t.mock.method(process.stdout, "write", (message) => out.push(message));
  assert.strictEqual(main(file), 0);
  assert.deepStrictEqual(out, [`[check-index-csp] ${file} OK\n`]);
});

test("main returns 1 and lists violations for a dirty file", (t) => {
  const file = tempIndex(t, "<script>alert(1)</script>");
  const errors = [];
  t.mock.method(process.stderr, "write", (message) => errors.push(message));
  assert.strictEqual(main(file), 1);
  assert.deepStrictEqual(errors, [
    `[check-index-csp] inline <script> found in ${file}\n`,
  ]);
});

test("main returns 1 when the file is missing", (t) => {
  const file = tempIndex(t);
  const errors = [];
  t.mock.method(process.stderr, "write", (message) => errors.push(message));
  assert.strictEqual(main(file), 1);
  assert.deepStrictEqual(errors, [`[check-index-csp] ${file} not found\n`]);
});

test("running the script directly checks the given file", (t) => {
  const { spawnSync } = require("node:child_process");
  const file = tempIndex(t, "<img src=x onerror=alert(1)>");
  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, "check-index-csp.js"), file],
    { encoding: "utf-8" },
  );
  assert.strictEqual(result.status, 1);
  assert.match(result.stderr, /inline event handler "onerror" found/);
});
