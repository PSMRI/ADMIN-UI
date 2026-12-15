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
import { SelectOption } from './stock-movement.config';

/**
 * The stores a user can work on in one serviceline, as store-picker options
 * (value = usrMappingID). getUserStoreContext asks for a usrMappingID (5000)
 * when the user has more than one store there; the stores and their mappings
 * come from the Indent adminHierarchy API ({ stores, locations }). A store
 * belongs to the mapping at its location: block, else district, else state.
 */
export function storeChoices(
  hierarchy: any,
  serviceID: number | string | null | undefined,
  stateID?: number | null,
): SelectOption[] {
  const stores: any[] = Array.isArray(hierarchy?.stores)
    ? hierarchy.stores
    : [];
  const locations: any[] = (
    Array.isArray(hierarchy?.locations) ? hierarchy.locations : []
  ).filter(
    (location: any) =>
      location?.serviceID === undefined ||
      String(location.serviceID) === String(serviceID),
  );
  const choices: SelectOption[] = [];
  for (const store of stores) {
    if (stateID && store?.stateID && String(store.stateID) !== String(stateID))
      continue;
    const location = locations.find((candidate) => isAtStore(candidate, store));
    const usrMappingID = Number(location?.uSRMappingID);
    if (
      usrMappingID > 0 &&
      !choices.some((choice) => choice.value === usrMappingID)
    ) {
      choices.push({ value: usrMappingID, label: store.storeName ?? '' });
    }
  }
  return choices;
}

function isAtStore(location: any, store: any): boolean {
  if (store?.blockID) {
    return String(location?.blockID) === String(store.blockID);
  }
  if (store?.districtID) {
    return String(location?.districtID) === String(store.districtID);
  }
  return String(location?.stateID) === String(store?.stateID);
}
