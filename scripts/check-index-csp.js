#!/usr/bin/env node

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

// Fails the build when the built index.html needs inline script, which a strict
// Content-Security-Policy (script-src without 'unsafe-inline') would block.

const fs = require('fs');
const path = require('path');

const defaultIndexFile = path.join(__dirname, '../dist/index.html');

const SCRIPT_TAG = /<script\b([^>]*)>/gi;
const EVENT_HANDLER = /<[a-z][^>]*?\s(on[a-z]+)\s*=/gi;
const JAVASCRIPT_URL = /<[a-z][^>]*?=\s*["']?\s*javascript:/gi;

// Returns a list of violations found in the given HTML.
function findViolations(html) {
  const violations = [];
  for (const match of html.matchAll(SCRIPT_TAG)) {
    if (!/\ssrc\s*=/i.test(' ' + match[1])) {
      violations.push('inline <script> found');
    }
  }
  for (const match of html.matchAll(EVENT_HANDLER)) {
    violations.push(`inline event handler "${match[1].toLowerCase()}" found`);
  }
  for (const match of html.matchAll(JAVASCRIPT_URL)) {
    violations.push('javascript: URL found');
  }
  return violations;
}

function main(indexFile = defaultIndexFile) {
  if (!fs.existsSync(indexFile)) {
    process.stderr.write(`[check-index-csp] ${indexFile} not found\n`);
    return 1;
  }
  const violations = findViolations(fs.readFileSync(indexFile, 'utf-8'));
  if (violations.length > 0) {
    violations.forEach((message) =>
      process.stderr.write(`[check-index-csp] ${message} in ${indexFile}\n`),
    );
    return 1;
  }
  process.stdout.write(`[check-index-csp] ${indexFile} OK\n`);
  return 0;
}

module.exports = { findViolations, main };

if (require.main === module) {
  process.exit(main(process.argv[2]));
}
