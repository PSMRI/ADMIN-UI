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
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MaterialModule } from 'src/app/core/material.module';
import {
  CONSENT_LANGUAGES,
  languageName,
  withMandatoryLanguages,
} from '../services/consent-languages';
import { ConsentLanguagesComponent } from './consent-languages.component';

describe('consent languages list', () => {
  it('has English and the 22 scheduled languages, English and Hindi required', () => {
    expect(CONSENT_LANGUAGES.length).toBe(23);
    expect(new Set(CONSENT_LANGUAGES.map((l) => l.code)).size).toBe(23);
    expect(CONSENT_LANGUAGES.filter((l) => l.mandatory).map((l) => l.code)).toEqual([
      'en',
      'hi',
    ]);
  });

  it('always keeps English and Hindi, in list order, without repeats', () => {
    expect(withMandatoryLanguages(null)).toEqual(['en', 'hi']);
    expect(withMandatoryLanguages(['ta', 'kn', 'hi', 'ta', ''])).toEqual([
      'en',
      'hi',
      'kn',
      'ta',
    ]);
  });

  it('keeps a code it does not know, after the known ones', () => {
    expect(withMandatoryLanguages(['xx', 'kn'])).toEqual(['en', 'hi', 'kn', 'xx']);
    expect(languageName('xx')).toBe('xx');
    expect(languageName('sat')).toBe('Santali');
  });
});

describe('ConsentLanguagesComponent', () => {
  let fixture: ComponentFixture<ConsentLanguagesComponent>;
  let component: ConsentLanguagesComponent;
  let emitted: string[][];

  function create(selected: string[]) {
    fixture = TestBed.createComponent(ConsentLanguagesComponent);
    component = fixture.componentInstance;
    component.selected = selected;
    emitted = [];
    component.selectedChange.subscribe((v) => emitted.push(v));
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function option(name: string) {
    return CONSENT_LANGUAGES.find((l) => l.name === name)!;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ConsentLanguagesComponent],
      imports: [MaterialModule, FormsModule, NoopAnimationsModule],
    });
  });

  it('shows all 23 languages with English and Hindi ticked and locked', () => {
    create([]);
    const options = el().querySelectorAll('.consent-languages-option');
    expect(options.length).toBe(23);
    expect(component.selected).toEqual(['en', 'hi']);
    const inputs = Array.from(
      el().querySelectorAll<HTMLInputElement>('.consent-languages-option input'),
    );
    expect(inputs[0].checked && inputs[0].disabled).toBeTrue();
    expect(inputs[1].checked && inputs[1].disabled).toBeTrue();
    expect(inputs[2].checked || inputs[2].disabled).toBeFalse();
    expect(el().textContent).toContain('2 of 23 selected');
    expect(el().textContent).toContain('Required');
  });

  it('adds and removes a language', () => {
    create(['kn']);
    component.toggle(option('Tamil'), true);
    expect(emitted.pop()).toEqual(['en', 'hi', 'kn', 'ta']);
    component.toggle(option('Kannada'), false);
    expect(emitted.pop()).toEqual(['en', 'hi', 'ta']);
  });

  it('never removes English or Hindi', () => {
    create(['kn']);
    component.toggle(option('Hindi'), false);
    expect(emitted).toEqual([]);
    component.clearOptional();
    expect(emitted.pop()).toEqual(['en', 'hi']);
  });

  it('selects every language at once', () => {
    create([]);
    component.selectAll();
    expect(emitted.pop()!.length).toBe(23);
    expect(component.allSelected).toBeTrue();
    expect(component.onlyMandatory).toBeFalse();
  });

  it('finds a language by English name, own script or code', () => {
    create([]);
    component.searchTerm = 'kann';
    expect(component.visible.map((l) => l.code)).toEqual(['kn']);
    component.searchTerm = 'தமிழ்';
    expect(component.visible.map((l) => l.code)).toEqual(['ta']);
    component.searchTerm = 'sat';
    expect(component.visible.map((l) => l.code)).toEqual(['sat']);
    component.searchTerm = 'zzz';
    fixture.detectChanges();
    expect(el().textContent).toContain('No language matches');
  });

  it('keeps a saved code it does not know so it can be turned off', () => {
    create(['xx']);
    expect(component.options.length).toBe(24);
    component.toggle(component.options[23], false);
    expect(emitted.pop()).toEqual(['en', 'hi']);
  });

  it('offers the languages it is given, falling back to the built-in list', () => {
    create([]);
    component.languageOptions = [
      { code: 'en', name: 'English', nativeName: 'English', mandatory: true },
      { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', mandatory: true },
      { code: 'kok', name: 'Konkani', nativeName: 'कोंकणी', mandatory: false },
    ];
    expect(component.options.map((l) => l.code)).toEqual(['en', 'hi', 'kok']);
    component.languageOptions = [];
    expect(component.options.length).toBe(23);
  });
});
