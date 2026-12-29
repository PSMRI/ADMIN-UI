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
  AuditProblemType,
} from '../services/consent-audit.service';

export const PROBLEM_LABELS: Record<AuditProblemType, string> = {
  CONTENT_CHANGED: 'The entry was edited',
  PREDECESSOR_MISSING: 'An earlier entry was removed or rewritten',
};

/** The result of an audit-log check: the verdict, what was checked and the problems found. */
@Component({
  selector: 'app-audit-integrity-result',
  templateUrl: './audit-integrity-result.component.html',
  styleUrls: ['./consent-audit.css'],
})
export class AuditIntegrityResultComponent {
  readonly columns = ['entryId', 'chain', 'problem'];

  @Input({ required: true }) result!: AuditIntegrity;
  @Input() intactText = 'Audit log intact';

  problemLabel(problem: AuditProblemType): string {
    return PROBLEM_LABELS[problem] || problem;
  }
}
