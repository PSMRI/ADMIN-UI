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

const PRINT_STYLE =
  'body { font: 14px sans-serif; padding: 24px; } button { display: none; } ' +
  'table { border-collapse: collapse; width: 100%; } td, th { border: 1px solid #aaa; padding: 8px; text-align: left; } ' +
  'dl { display: flex; gap: 24px; flex-wrap: wrap; } dt { font-weight: bold; } dd { margin: 0; } ' +
  '.signatures { display: flex; justify-content: space-between; margin-top: 60px; } .signatures span { border-top: 1px solid; }';

/**
 * Prints one section of the screen (the Transfer Receipt) in its own window.
 * Returns false when the section is missing or the browser blocked the pop-up.
 */
export function printSection(section: Element | null, title: string): boolean {
  if (!section) return false;
  const printWindow = window.open('', '_blank', 'width=850,height=650');
  if (!printWindow) return false;

  const printDocument = printWindow.document;
  printDocument.title = title;
  const style = printDocument.createElement('style');
  style.textContent = PRINT_STYLE;
  printDocument.head.appendChild(style);
  printDocument.body.appendChild(printDocument.importNode(section, true));
  printWindow.addEventListener('afterprint', () => printWindow.close(), {
    once: true,
  });
  printWindow.focus();
  printWindow.print();
  return true;
}
