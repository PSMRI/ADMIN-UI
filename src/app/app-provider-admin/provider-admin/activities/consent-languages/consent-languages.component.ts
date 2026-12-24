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
import { Component, EventEmitter, Input, Output } from '@angular/core';
import {
  CONSENT_LANGUAGES,
  ConsentLanguage,
  withMandatoryLanguages,
} from '../services/consent-languages';

/**
 * The languages field staff can show the consent message in, per project. English and Hindi are
 * always on; the project adds the others it needs, so the field app lists only those.
 */
@Component({
  selector: 'app-consent-languages',
  templateUrl: './consent-languages.component.html',
  styleUrls: ['./consent-languages.component.css'],
})
export class ConsentLanguagesComponent {
  private chosen: string[] = withMandatoryLanguages([]);
  private base: ConsentLanguage[] = CONSENT_LANGUAGES;

  /** The languages to offer (from masters); the built-in list when the server sent none. */
  @Input()
  set languageOptions(list: ConsentLanguage[] | null | undefined) {
    this.base = list && list.length > 0 ? list : CONSENT_LANGUAGES;
  }

  @Input()
  set selected(codes: string[] | null | undefined) {
    this.chosen = withMandatoryLanguages(codes);
  }
  get selected(): string[] {
    return this.chosen;
  }

  @Output() selectedChange = new EventEmitter<string[]>();

  searchTerm = '';

  /** The list, plus any saved code it does not know so it can still be turned off. */
  get options(): ConsentLanguage[] {
    const extra = this.chosen
      .filter((c) => !this.base.some((l) => l.code === c))
      .map((c) => ({ code: c, name: c, nativeName: '', mandatory: false }));
    return [...this.base, ...extra];
  }

  get visible(): ConsentLanguage[] {
    const text = this.searchTerm.toLowerCase().trim();
    if (!text) {
      return this.options;
    }
    return this.options.filter(
      (l) =>
        l.name.toLowerCase().includes(text) ||
        l.nativeName.toLowerCase().includes(text) ||
        l.code === text,
    );
  }

  isSelected(code: string): boolean {
    return this.chosen.includes(code);
  }

  toggle(language: ConsentLanguage, checked: boolean) {
    if (language.mandatory) {
      return;
    }
    const next = checked
      ? [...this.chosen, language.code]
      : this.chosen.filter((c) => c !== language.code);
    this.emit(next);
  }

  selectAll() {
    this.emit(this.options.map((l) => l.code));
  }

  clearOptional() {
    this.emit([]);
  }

  get allSelected(): boolean {
    return this.options.every((l) => this.isSelected(l.code));
  }

  get onlyMandatory(): boolean {
    return this.options.every((l) => l.mandatory || !this.isSelected(l.code));
  }

  private emit(codes: string[]) {
    this.chosen = withMandatoryLanguages(codes);
    this.selectedChange.emit(this.chosen);
  }
}
