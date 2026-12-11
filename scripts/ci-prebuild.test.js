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

const { ALLOWED_VARS, buildContext, validate, main } = require("./ci-prebuild");

const DUMMY_KEY = "a".repeat(64);

const CONTRACT_VARS = [
  "COMMON_API_BASE",
  "ADMIN_API_BASE",
  "FHIR_API_BASE",
  "CONSENT_API_BASE",
  "SESSION_STORAGE_ENC_KEY",
  "SITE_KEY",
  "CAPTCHA_CHALLENGE_URL",
  "ENABLE_CAPTCHA",
];

function validEnv(overrides = {}) {
  return Object.assign(
    {
      COMMON_API_BASE: "https://example.org/common-api/",
      ADMIN_API_BASE: "https://example.org/admin-api/",
      FHIR_API_BASE: "https://example.org/fhir-api/",
      CONSENT_API_BASE: "https://example.org/consent-api/",
      SESSION_STORAGE_ENC_KEY: DUMMY_KEY,
      SITE_KEY: "dummy-site-key",
      CAPTCHA_CHALLENGE_URL: "https://challenges.example.org/api.js",
      ENABLE_CAPTCHA: "true",
    },
    overrides,
  );
}

test("ALLOWED_VARS holds exactly the variables of the build-env contract", () => {
  assert.deepStrictEqual(
    Object.keys(ALLOWED_VARS).sort(),
    [...CONTRACT_VARS].sort(),
  );
});

test("buildContext copies only allowlisted variables", () => {
  const ctx = buildContext(validEnv({ EVIL: "x", PATH: "/usr/bin" }));
  assert.strictEqual(ctx.EVIL, undefined);
  assert.strictEqual(ctx.PATH, undefined);
  assert.strictEqual(ctx.ADMIN_API_BASE, "https://example.org/admin-api/");
  assert.deepStrictEqual(
    Object.keys(ctx).sort(),
    Object.keys(ALLOWED_VARS).sort(),
  );
});

test("buildContext falls back to defaults for missing variables", () => {
  const ctx = buildContext({});
  assert.strictEqual(ctx.ENABLE_CAPTCHA, false);
  assert.strictEqual(ctx.CONSENT_API_BASE, "");
  assert.strictEqual(ctx.SESSION_STORAGE_ENC_KEY, "");
});

test("validate returns no errors for a valid environment", () => {
  assert.deepStrictEqual(validate(buildContext(validEnv())), []);
});

test("validate accepts http URLs (offline/laptop deployments)", () => {
  const ctx = buildContext(
    validEnv({ ADMIN_API_BASE: "http://192.168.1.10/admin-api/" }),
  );
  assert.deepStrictEqual(validate(ctx), []);
});

test("validate accepts ENABLE_CAPTCHA given as a real boolean or as 'false'", () => {
  const ctx = buildContext(validEnv());
  ctx.ENABLE_CAPTCHA = false;
  assert.deepStrictEqual(validate(ctx), []);
  assert.deepStrictEqual(
    validate(buildContext(validEnv({ ENABLE_CAPTCHA: "false" }))),
    [],
  );
});

test("validate rejects an empty session storage key", () => {
  const errors = validate(
    buildContext(validEnv({ SESSION_STORAGE_ENC_KEY: "" })),
  );
  assert.deepStrictEqual(errors, [
    "SESSION_STORAGE_ENC_KEY is empty - aborting build",
  ]);
});

test("validate rejects a whitespace-only session storage key", () => {
  const errors = validate(
    buildContext(validEnv({ SESSION_STORAGE_ENC_KEY: "   " })),
  );
  assert.deepStrictEqual(errors, [
    "SESSION_STORAGE_ENC_KEY is empty - aborting build",
  ]);
});

test("validate rejects a session storage key missing from the environment", () => {
  const env = validEnv();
  delete env.SESSION_STORAGE_ENC_KEY;
  assert.deepStrictEqual(validate(buildContext(env)), [
    "SESSION_STORAGE_ENC_KEY is empty - aborting build",
  ]);
});

test("validate rejects an unparsable URL", () => {
  const errors = validate(
    buildContext(validEnv({ ADMIN_API_BASE: "not a url" })),
  );
  assert.deepStrictEqual(errors, ["ADMIN_API_BASE: not a valid http(s) URL"]);
});

test("validate rejects a non-http(s) URL scheme", () => {
  const errors = validate(
    buildContext(validEnv({ CAPTCHA_CHALLENGE_URL: "javascript://x" })),
  );
  assert.deepStrictEqual(errors, [
    "CAPTCHA_CHALLENGE_URL: not a valid http(s) URL",
  ]);
});

test("validate allows empty optional URLs", () => {
  const errors = validate(
    buildContext(validEnv({ CONSENT_API_BASE: "", FHIR_API_BASE: "" })),
  );
  assert.deepStrictEqual(errors, []);
});

for (const bad of ["yes", "1", "1;alert(1)"]) {
  test(`validate rejects ENABLE_CAPTCHA=${JSON.stringify(bad)}`, () => {
    const errors = validate(buildContext(validEnv({ ENABLE_CAPTCHA: bad })));
    assert.deepStrictEqual(errors, ["ENABLE_CAPTCHA: must be true or false"]);
  });
}

for (const bad of ["a'b", 'a"b', "a`b", "a<b", "a>b", "a\nb", "a\rb", "a\\b"]) {
  test(`validate rejects illegal character in ${JSON.stringify(bad)}`, () => {
    const errors = validate(buildContext(validEnv({ SITE_KEY: bad })));
    assert.deepStrictEqual(errors, ["SITE_KEY: contains an illegal character"]);
  });
}

test("validate collects every error and never echoes values", () => {
  const errors = validate(
    buildContext(
      validEnv({
        SESSION_STORAGE_ENC_KEY: "",
        ADMIN_API_BASE: "not-a-url-SECRET123",
        ENABLE_CAPTCHA: "maybeSECRET123",
        SITE_KEY: "x'SECRET123",
      }),
    ),
  );
  assert.strictEqual(errors.length, 4);
  for (const message of errors) {
    assert.ok(!message.includes("SECRET123"));
  }
});

test("main writes environment.ci.ts with only allowlisted values when valid", (t) => {
  const outputDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "ci-prebuild-"),
  );
  t.after(() => fs.rmSync(outputDirectory, { recursive: true, force: true }));

  const exitCode = main(validEnv({ EVIL: "INJECTED_MARKER" }), outputDirectory);

  assert.strictEqual(exitCode, 0);
  const output = fs.readFileSync(
    path.join(outputDirectory, "environment.ci.ts"),
    "utf-8",
  );
  assert.ok(
    output.includes("const ADMIN_API = 'https://example.org/admin-api/';"),
  );
  assert.ok(output.includes(`const sessionStorageEncKey = '${DUMMY_KEY}';`));
  assert.ok(output.includes("const enableCaptcha = true;"));
  assert.ok(!output.includes("INJECTED_MARKER"));
});

test("main returns 1, reports errors and writes nothing when invalid", (t) => {
  const outputDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), "ci-prebuild-"),
  );
  t.after(() => fs.rmSync(outputDirectory, { recursive: true, force: true }));
  const messages = [];
  t.mock.method(process.stderr, "write", (message) => messages.push(message));

  const exitCode = main(
    validEnv({ SESSION_STORAGE_ENC_KEY: "" }),
    outputDirectory,
  );

  assert.strictEqual(exitCode, 1);
  assert.deepStrictEqual(messages, [
    "[ci-prebuild] SESSION_STORAGE_ENC_KEY is empty - aborting build\n",
  ]);
  assert.strictEqual(
    fs.existsSync(path.join(outputDirectory, "environment.ci.ts")),
    false,
  );
});

test("running the script directly exits 1 without writing when the key is empty", () => {
  const { spawnSync } = require("node:child_process");
  const generatedFile = path.join(
    __dirname,
    "../src/environments/environment.ci.ts",
  );
  const existedBefore = fs.existsSync(generatedFile);
  const before = existedBefore ? fs.readFileSync(generatedFile, "utf-8") : null;

  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, "ci-prebuild.js")],
    {
      env: Object.assign(
        {},
        process.env,
        validEnv({ SESSION_STORAGE_ENC_KEY: "" }),
      ),
      encoding: "utf-8",
    },
  );

  assert.strictEqual(result.status, 1);
  assert.match(
    result.stderr,
    /SESSION_STORAGE_ENC_KEY is empty - aborting build/,
  );
  assert.strictEqual(fs.existsSync(generatedFile), existedBefore);
  if (existedBefore) {
    assert.strictEqual(fs.readFileSync(generatedFile, "utf-8"), before);
  }
});
