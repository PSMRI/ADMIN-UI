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
import { Component, Input } from '@angular/core';
import {
  AuditIntegrity,
  AuditProblem,
  AuditProblemType,
} from '../services/consent-audit.service';

export const PROBLEM_LABELS: Record<AuditProblemType, string> = {
  CONTENT_CHANGED: 'The entry does not match its original record',
  PREDECESSOR_MISSING: 'An earlier entry was removed or rewritten',
};

/** The entries of one chain that have the same problem. */
export interface ProblemGroup {
  problem: string;
  chain: string;
  count: number;
  /** Entry IDs with runs shortened, e.g. "2–57, 60". */
  entryIds: string;
}

/** The result of an audit-log check: the verdict, what was checked and the problems found. */
@Component({
  selector: 'app-audit-integrity-result',
  templateUrl: './audit-integrity-result.component.html',
  styleUrls: ['./consent-audit.css'],
})
export class AuditIntegrityResultComponent {
  readonly columns = ['problem', 'chain', 'count', 'entryIds'];

  groups: ProblemGroup[] = [];
  private current!: AuditIntegrity;

  @Input({ required: true })
  set result(value: AuditIntegrity) {
    this.current = value;
    this.groups = groupProblems(value.problems || []);
  }
  get result(): AuditIntegrity {
    return this.current;
  }

  @Input() intactText = 'Audit log intact';
}

function groupProblems(problems: AuditProblem[]): ProblemGroup[] {
  const byGroup = new Map<string, AuditProblem[]>();
  problems.forEach((p) => {
    const key = `${p.problem}|${p.chain}`;
    byGroup.set(key, [...(byGroup.get(key) || []), p]);
  });
  return Array.from(byGroup.values()).map((group) => ({
    problem: PROBLEM_LABELS[group[0].problem] || group[0].problem,
    chain: chainLabel(group[0].chain),
    count: group.length,
    entryIds: shortenRuns(group.map((p) => p.entryId)),
  }));
}

function chainLabel(chain: string): string {
  if (chain === 'CENTRAL') {
    return 'Central';
  }
  if (chain === 'LOCAL') {
    return 'This van';
  }
  return chain.replace(/^VAN:/, 'Van ');
}

function shortenRuns(ids: number[]): string {
  const sorted = [...ids].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  sorted.forEach((id) => {
    const last = runs[runs.length - 1];
    if (last && id <= last[1] + 1) {
      last[1] = id;
    } else {
      runs.push([id, id]);
    }
  });
  return runs
    .map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`))
    .join(', ');
}
