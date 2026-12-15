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
import {
  ComponentFixture,
  fakeAsync,
  tick,
  flush,
  TestBed,
} from '@angular/core/testing';
import { FormsModule, NgForm } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { MaterialModule } from 'src/app/core/material.module';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import {
  ApiLevel,
  StoreContext,
} from 'src/app/core/services/inventory-services/stock-movement.model';
import { StockMovementComponent } from './stock-movement.component';
import {
  NEW_LOCAL_SUPPLIER,
  screensForLevel,
  stockLevelOfAdmin,
  stockRegisterScreens,
  stockScreens,
} from './stock-movement.config';

const ok = <T>(data: T) =>
  of({ data, statusCode: 200, errorMessage: 'Success', status: 'Success' });
const fail = (errorMessage: string) =>
  of({ data: null as any, statusCode: 5000, errorMessage, status: 'Failure' });

const contextFor = (level: ApiLevel, canViewPrice = level === 'National') =>
  ({
    userID: 1,
    userName: 'store.user',
    usrMappingID: 77,
    roleName: 'Store Manager',
    level,
    storeID: 10,
    storeName: `${level} Store`,
    parentStoreID: 9,
    parentStoreName: 'Parent Store',
    stateID: 5,
    districtID: 61,
    blockID: null,
    providerServiceMapID: 1700,
    canViewPrice,
  }) as StoreContext;

describe('StockMovementComponent', () => {
  let fixture: ComponentFixture<StockMovementComponent>;
  let component: StockMovementComponent;
  let alertService: jasmine.SpyObj<ConfirmationDialogsService>;
  let api: jasmine.SpyObj<StockMovementService>;
  let commonservice: jasmine.SpyObj<CommonServices>;
  let indentService: jasmine.SpyObj<IndentService>;
  const stopTB = { serviceID: 12, serviceName: 'StopTB' };

  const validForm = () =>
    ({
      invalid: false,
      control: { markAllAsTouched: () => undefined },
      resetForm: () => undefined,
    }) as unknown as NgForm;

  const open = (id: string, level: ApiLevel, canViewPrice?: boolean) => {
    api.getUserStoreContext.and.returnValue(
      ok(contextFor(level, canViewPrice)),
    );
    const screen = stockScreens.find((s) => s.id === id);
    if (!screen) throw new Error('Unknown screen ' + id);
    component.screen = screen;
    component.ngOnChanges();
    if (component.needsServiceSelection) {
      component.selectServiceline(stopTB);
      component.selectState(1700);
    }
    fixture.detectChanges();
  };

  beforeEach(async () => {
    alertService = jasmine.createSpyObj('ConfirmationDialogsService', [
      'alert',
      'confirm',
    ]);
    alertService.confirm.and.returnValue(of(true));
    commonservice = jasmine.createSpyObj('CommonServices', [
      'getServiceLines',
      'getStatesOnServices',
    ]);
    commonservice.getServiceLines.and.returnValue(
      of({ data: [stopTB, { serviceID: 2, serviceName: 'MMU' }] }),
    );
    commonservice.getStatesOnServices.and.returnValue(
      of({
        data: [
          { stateID: 5, stateName: 'Odisha', providerServiceMapID: 1700 },
          { stateID: 6, stateName: 'Assam', providerServiceMapID: 1701 },
        ],
      }),
    );
    api = jasmine.createSpyObj('StockMovementService', [
      'setUsrMappingID',
      'getUserStoreContext',
      'getManufacturers',
      'getSuppliers',
      'saveLocalSupplier',
      'getItemsByClass',
      'getItemBatches',
      'getTransferDestinations',
      'getApprovedIndents',
      'getCamps',
      'saveStockEntry',
      'getNewTransferInfo',
      'saveTransfer',
      'getTransferReceipt',
      'getPendingTransfers',
      'getTransferLines',
      'saveReceipt',
      'uploadReceiptDocument',
      'downloadReceiptTemplate',
      'uploadLocalPurchaseInvoice',
      'saveLocalPurchase',
      'getLocalPurchaseList',
      'getLocalPurchaseByID',
      'approveLocalPurchase',
      'downloadDocument',
      'saveCampIssue',
      'getCampIssueList',
      'updateCampIssueReturn',
    ]);
    api.getManufacturers.and.returnValue(
      ok([
        {
          manufacturerID: 12,
          manufacturerCode: 'M1',
          manufacturerName: 'Acme',
        },
      ]),
    );
    api.getSuppliers.and.returnValue(
      ok([
        { supplierID: 18, supplierName: 'Medi Distributors', isLocal: false },
      ]),
    );
    api.getItemsByClass.and.callFake((itemClass) =>
      ok([
        {
          itemID: itemClass === 'Medicines' ? 88 : 44,
          itemCode: 'I1',
          itemName: itemClass === 'Medicines' ? 'Rifampicin' : 'Cotton',
          itemClass,
          uomName: 'Nos',
        },
      ]),
    );
    api.getItemBatches.and.returnValue(
      ok([
        {
          batchNo: 'B1',
          expiryDate: '2028-06-30',
          availableQty: 1000,
          unitCost: 12.5,
          nearExpiry: false,
        },
        {
          batchNo: 'B2',
          expiryDate: '2027-01-15',
          availableQty: 50,
          unitCost: 10,
          nearExpiry: true,
        },
      ]),
    );
    // L7 lists only places with a store of the user's serviceline.
    api.getTransferDestinations.and.callFake((level) =>
      ok(
        level === 'District'
          ? [
              {
                id: 61,
                name: 'Khordha',
                storeID: 31,
                storeName: 'Khordha District Store',
              },
            ]
          : level === 'Block'
            ? [
                {
                  id: 301,
                  name: 'Jatni',
                  storeID: 41,
                  storeName: 'Jatni Block Store',
                },
              ]
            : [],
      ),
    );
    api.getCamps.and.returnValue(ok([{ campID: 6, campName: 'Camp A' }]));
    api.getNewTransferInfo.and.returnValue(
      ok({
        transferNo: 'TRF/NAT/2026/000009',
        transferDate: '2026-12-04',
        fromStoreID: 10,
        fromStoreName: 'National Store',
      }),
    );
    api.getPendingTransfers.and.returnValue(
      ok([
        {
          transferID: 71,
          transferNo: 'TRF/NAT/2026/000001',
          transferDate: '2026-12-01',
          fromStoreID: 1,
          fromStoreName: 'National Store',
          status: 'In Transit',
        },
      ]),
    );
    api.getTransferLines.and.returnValue(
      ok({
        transferID: 71,
        transferNo: 'TRF/NAT/2026/000001',
        transferDate: '2026-12-01',
        receivingStoreName: 'Odisha State Store',
        receivedBy: 'Ravi',
        items: [
          {
            transferItemID: 301,
            itemID: 88,
            itemName: 'Rifampicin',
            batchNo: 'B1',
            expiryDate: '2028-06-30',
            transferredQty: 300,
            pendingQty: 300,
          },
          {
            transferItemID: 302,
            itemID: 44,
            itemName: 'Cotton',
            batchNo: 'C1',
            expiryDate: '2028-01-01',
            transferredQty: 100,
            pendingQty: 0,
          },
        ],
      }),
    );
    api.getLocalPurchaseList.and.returnValue(ok({ items: [], totalCount: 0 }));
    api.getCampIssueList.and.returnValue(
      ok({
        totalCount: 1,
        items: [
          {
            campIssueID: 9,
            campIssueNo: 'ISS/RANI/2026/000009',
            campID: 6,
            campName: 'Camp A',
            issueDate: '2026-12-05',
            personsScreened: 40,
            testsDone: 10,
            remarks: null,
            issuedQty: 30,
            returnedQty: 5,
            consumedQty: 25,
            items: [
              {
                campIssueItemID: 91,
                itemID: 44,
                itemName: 'Cotton',
                batchNo: 'B1',
                quantityIssued: 20,
                returnedQty: 5,
                consumedQty: 15,
              },
              {
                campIssueItemID: 92,
                itemID: 88,
                itemName: 'Rifampicin',
                batchNo: 'B2',
                quantityIssued: 10,
                returnedQty: 0,
                consumedQty: 10,
              },
            ],
          },
        ],
      }),
    );
    indentService = jasmine.createSpyObj('IndentService', [
      'getIndent',
      'getAdminHierarchy',
    ]);
    api.getApprovedIndents.and.returnValue(
      ok({
        totalRecords: 2,
        rows: [
          {
            indentId: 45,
            indentNumber: 'IND/OD/2026/000045',
            fromStoreName: 'Khordha District Store',
            indentType: 'CONSUMABLES_MEDICINES',
            status: 'Partially Approved',
            fromStateID: 5,
            fromDistrictID: 61,
            fromBlockID: null,
          },
          {
            indentId: 46,
            indentNumber: 'IND/OD/2026/000046',
            fromStoreName: 'Khordha District Store',
            indentType: 'ASSETS',
            status: 'Approved',
          },
        ],
      }),
    );
    indentService.getIndent.and.returnValue(
      ok({
        indentId: 45,
        fromStoreName: 'Khordha District Store',
        items: [
          // 100 approved, 40 already sent: 60 left.
          {
            indentItemId: 901,
            lineType: 'ITEM',
            itemId: 44,
            itemName: 'Cotton',
            approvedQty: 100,
            fulfilledQty: 40,
          },
          // Not in this store's Consumables stock.
          {
            indentItemId: 902,
            lineType: 'ITEM',
            itemId: 55,
            itemName: 'Mask',
            approvedQty: 50,
            fulfilledQty: 0,
          },
          // Rejected line: nothing approved.
          {
            indentItemId: 903,
            lineType: 'ITEM',
            itemId: 66,
            itemName: 'Gloves',
            approvedQty: 0,
            fulfilledQty: 0,
          },
        ],
      }),
    );

    await TestBed.configureTestingModule({
      declarations: [StockMovementComponent],
      imports: [FormsModule, MaterialModule, NoopAnimationsModule],
      providers: [
        { provide: ConfirmationDialogsService, useValue: alertService },
        { provide: StockMovementService, useValue: api },
        { provide: CommonServices, useValue: commonservice },
        { provide: IndentService, useValue: indentService },
        { provide: dataService, useValue: { uid: 501, uname: 'store.user' } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StockMovementComponent);
    component = fixture.componentInstance;
  });

  it('renders every screen for each allowed level without errors', () => {
    for (const screen of stockScreens) {
      for (const level of screen.levels) {
        fixture = TestBed.createComponent(StockMovementComponent);
        component = fixture.componentInstance;
        open(screen.id, level === 'Block / TU' ? 'Block/TU' : level);
        expect(component.canEnter)
          .withContext(screen.id + level)
          .toBeTrue();
        expect(fixture.nativeElement.textContent).toContain(screen.title);
      }
    }
  });

  it('lists in the Stock menu only the screens of the admin level', () => {
    const titles = (type: string | null) =>
      screensForLevel(stockScreens, stockLevelOfAdmin(type)).map(
        (screen) => screen.title,
      );
    expect(titles('National Admin')).toEqual(['Stock Entry', 'Transfer']);
    expect(titles('State Admin')).toEqual([
      'Transfer',
      'Receipt',
      'Local Purchase',
    ]);
    expect(titles('District Admin')).toEqual([
      'Transfer',
      'Receipt',
      'Local Purchase',
    ]);
    expect(titles('Block Admin')).toEqual([
      'Receipt',
      'Local Purchase',
      'Issue to Camp',
    ]);
    // Unknown level: everything is listed; each screen still checks the store.
    expect(titles(null).length).toBe(stockScreens.length);
    expect(screensForLevel(stockRegisterScreens, 'National').length).toBe(
      stockRegisterScreens.length,
    );
  });

  it('uses Material fields only, with no Bootstrap form controls', () => {
    open('stock-entry', 'National');
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.form-control, .form-select')).toBeNull();
    expect(element.querySelectorAll('mat-form-field').length).toBeGreaterThan(
      0,
    );
  });

  describe('user context (L1)', () => {
    it('takes level, store and mapping from the API', () => {
      open('transfer', 'Block/TU');
      expect(component.level).toBe('Block / TU');
      expect(api.setUsrMappingID).toHaveBeenCalledWith(77);
    });

    it('blocks a screen that is not for the user level', () => {
      open('transfer', 'Block/TU');
      expect(component.canEnter).toBeFalse();
      expect(component.blockedMessage).toContain('National, State, District');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
    });

    it('blocks a user without an Inventory store', () => {
      api.getUserStoreContext.and.returnValue(
        ok({ ...contextFor('National'), storeID: null }),
      );
      component.screen = stockScreens[2];
      component.ngOnChanges();
      // Receipt starts with Serviceline → State; the store comes from that mapping.
      component.selectServiceline(stopTB);
      component.selectState(1700);
      expect(component.blockedMessage).toContain('not mapped');
    });

    it('shows the API message when no store of the serviceline is mapped (403)', () => {
      api.getUserStoreContext.and.returnValue(
        of({
          data: null as any,
          statusCode: 403,
          errorMessage:
            'No store of this service line is mapped to the logged-in user.',
          status: 'Failure',
        }),
      );
      component.screen = stockScreens[0];
      component.ngOnChanges();
      component.selectServiceline(stopTB);
      component.selectState(1700);
      fixture.detectChanges();
      expect(component.blockedMessage).toBe(
        'No store of this service line is mapped to the logged-in user.',
      );
      expect(indentService.getAdminHierarchy).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
    });

    it('lets a user with two stores in the serviceline pick one (5000)', () => {
      api.getUserStoreContext.and.callFake((_map, usrMappingID) =>
        usrMappingID
          ? ok({ ...contextFor('District'), usrMappingID: 812 })
          : fail(
              'More than one store is mapped to you for this service line; send usrMappingID',
            ),
      );
      indentService.getAdminHierarchy.and.returnValue(
        ok({
          stores: [
            {
              facilityID: 296,
              storeName: 'Khordha District Store',
              stateID: 5,
              districtID: 61,
            },
            {
              facilityID: 297,
              storeName: 'Puri District Store',
              stateID: 5,
              districtID: 62,
            },
            {
              facilityID: 401,
              storeName: 'Kamrup District Store',
              stateID: 6,
              districtID: 71,
            },
          ],
          locations: [
            { uSRMappingID: 812, serviceID: 12, stateID: 5, districtID: 61 },
            { uSRMappingID: 813, serviceID: 12, stateID: 5, districtID: 62 },
            { uSRMappingID: 900, serviceID: 12, stateID: 6, districtID: 71 },
          ],
        }),
      );
      component.screen = stockScreens[1];
      component.ngOnChanges();
      component.selectServiceline(stopTB);
      component.selectState(1700);

      expect(indentService.getAdminHierarchy).toHaveBeenCalledWith(501, 12);
      expect(component.storeOptions).toEqual([
        { value: 812, label: 'Khordha District Store' },
        { value: 813, label: 'Puri District Store' },
      ]);
      expect(component.blockedMessage).toContain('more than one store');

      component.selectStore(812);
      expect(api.getUserStoreContext).toHaveBeenCalledWith(1700, 812);
      expect(api.setUsrMappingID).toHaveBeenCalledWith(812);
      expect(component.canEnter).toBeTrue();
      expect(component.storeOptions.length).toBe(2);
    });
  });

  describe('Stock Entry: Serviceline → State (SE1)', () => {
    it('shows only the Serviceline and State selection at first', () => {
      component.screen = stockScreens[0];
      component.ngOnChanges();
      fixture.detectChanges();

      expect(commonservice.getServiceLines).toHaveBeenCalledWith(501);
      expect(component.serviceLines.length).toBe(2);
      expect(api.getUserStoreContext).not.toHaveBeenCalled();
      expect(component.canEnter).toBeFalse();
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
    });

    it('loads the states of the serviceline, then the store of the state', () => {
      api.getUserStoreContext.and.returnValue(ok(contextFor('National')));
      component.screen = stockScreens[0];
      component.ngOnChanges();

      component.selectServiceline(stopTB);
      expect(commonservice.getStatesOnServices).toHaveBeenCalledWith(
        501,
        12,
        false,
      );
      expect(component.states.length).toBe(2);

      component.selectState(1700);
      expect(api.getUserStoreContext).toHaveBeenCalledWith(1700, null);
      expect(component.stateName).toBe('Odisha');
      expect(component.canEnter).toBeTrue();
      expect(api.getManufacturers).toHaveBeenCalledWith(1700);
    });

    it('asks before a new state clears entered data', () => {
      open('stock-entry', 'National');
      component.values['reference'] = 'REF-1';
      alertService.confirm.and.returnValue(of(false));

      component.selectState(1701);

      expect(alertService.confirm).toHaveBeenCalled();
      expect(api.getUserStoreContext).not.toHaveBeenCalledWith(1701, null);
      expect(component.values['reference']).toBe('REF-1');
    });

    it('searches items on the API as the user types, with the item code', fakeAsync(() => {
      open('stock-entry', 'National');
      // First page (L5 gives at most 500), shown while the box is empty.
      expect(component.itemResults).toEqual([
        { value: 44, label: 'Cotton · I1 · Nos' },
      ]);
      api.getItemsByClass.and.returnValue(
        ok([
          {
            itemID: 1265,
            itemCode: '0114',
            itemName: ' Paracetamol',
            itemClass: 'Consumables',
            strength: '500',
            uomName: 'mg',
            itemForm: 'Tablet',
          },
        ]),
      );
      const line = component.lines[0];

      component.searchItem(line, 'p');
      tick(300);
      expect(api.getItemsByClass).not.toHaveBeenCalledWith(
        'Consumables',
        false,
        'p',
      );

      component.searchItem(line, 'para');
      tick(300);
      expect(api.getItemsByClass).toHaveBeenCalledWith(
        'Consumables',
        false,
        'para',
      );
      expect(component.itemResults).toEqual([
        { value: 1265, label: 'Paracetamol · 0114 · 500 mg · Tablet' },
      ]);

      // Choosing writes the ID first, then optionSelected picks the item.
      component.searchItem(line, 1265 as any);
      component.selectItem(line, 1265);
      expect(line['item']).toBe(1265);
      expect(line['itemSearch']).toBe('Paracetamol · 0114 · 500 mg · Tablet');
      expect(component.displayItem(1265)).toBe(
        'Paracetamol · 0114 · 500 mg · Tablet',
      );

      // Editing the text drops the chosen item.
      component.searchItem(line, 'Paracetamol · 01');
      expect(line['item']).toBeNull();
      tick(300);
    }));

    it('works out Per Item Cost from Line Amount for Consumables', fakeAsync(() => {
      open('stock-entry', 'National');
      const keys = component.lineFields.map((f) => f.key);
      expect(keys).toEqual([
        'item',
        'qty',
        'amount',
        'cost',
        'batch',
        'expiry',
      ]);
      expect(component.lineFields.find((f) => f.key === 'cost')?.label).toBe(
        'Per Item Cost',
      );
      const line = component.lines[0];
      component.selectItem(line, 44);
      component.numberChanged(line, 'qty', 3);
      component.numberChanged(line, 'amount', 100);
      expect(line['cost']).toBe(33.3333);
      expect(component.lineAmount(line)).toBe(100);
      // Typing a Per Item Cost instead clears the Line Amount.
      component.numberChanged(line, 'cost', 30);
      expect(line['amount']).toBeNull();
      expect(component.lineAmount(line)).toBe(90);
      // Back to an amount: quantity changes recompute the cost.
      component.numberChanged(line, 'amount', 120);
      component.numberChanged(line, 'qty', 4);
      expect(line['cost']).toBe(30);

      api.saveStockEntry.and.returnValue(
        ok({
          stockEntryID: 52,
          stockEntryNo: 'STE/2',
          invoiceCostMismatch: false,
        }),
      );
      Object.assign(component.values, {
        reference: 'REF-2',
        manufacturer: 12,
        supplier: 18,
        invoice: 'INV-2',
        invoiceDate: new Date(2026, 10, 29),
        invoiceCost: 120,
      });
      component.submit(validForm());
      flush();
      // The Line Amount goes to the API, which works out the unit cost from it.
      expect(api.saveStockEntry.calls.mostRecent().args[0].items[0]).toEqual(
        jasmine.objectContaining({
          itemID: 44,
          quantity: 4,
          unitCost: 30,
          lineAmount: 120,
        }),
      );
    }));

    it('shows Composition, Route of Admin and Drug Type for a medicine', () => {
      api.getItemsByClass.and.callFake((itemClass) =>
        ok([
          {
            itemID: itemClass === 'Medicines' ? 88 : 44,
            itemCode: 'I1',
            itemName: itemClass === 'Medicines' ? 'Rifampicin' : 'Cotton',
            itemClass,
            uomName: 'Tablet',
            composition: itemClass === 'Medicines' ? 'Rifampicin 150 mg' : null,
            routeOfAdmin: itemClass === 'Medicines' ? 'Oral' : null,
            drugType: itemClass === 'Medicines' ? 'Scheduled Drug' : null,
          },
        ]),
      );
      open('stock-entry', 'National');
      expect(component.medicineDetails(component.lines[0])).toEqual([]);
      component.setValue('itemClass', 'Medicines');
      const line = component.lines[0];
      component.selectItem(line, 88);
      expect(component.medicineDetails(line)).toEqual([
        { label: 'Composition', value: 'Rifampicin 150 mg' },
        { label: 'Route of Admin', value: 'Oral' },
        { label: 'Drug Type', value: 'Scheduled Drug' },
      ]);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Rifampicin 150 mg');
    });

    it('asks Medicines for Unit Cost Price, with no Line Amount', () => {
      open('stock-entry', 'National');
      component.setValue('itemClass', 'Medicines');
      expect(component.lineFields.map((f) => f.key)).toEqual([
        'item',
        'qty',
        'cost',
        'batch',
        'expiry',
      ]);
      expect(component.lineFields.find((f) => f.key === 'cost')?.label).toBe(
        'Unit Cost Price',
      );
      const line = component.lines[0];
      component.numberChanged(line, 'qty', 2);
      component.numberChanged(line, 'cost', 12.5);
      expect(component.lineAmount(line)).toBe(25);
    });

    it('does not save a line whose item was typed but not chosen', () => {
      open('stock-entry', 'National');
      component.lines = [{ itemSearch: 'Paracet', qty: 5 }];
      component.submit(validForm());
      expect(alertService.alert).toHaveBeenCalledWith(
        'Select each item from the list. Type at least 2 letters of the name or code to search.',
        'error',
      );
      expect(api.saveStockEntry).not.toHaveBeenCalled();
    });

    it('loads lookups without local suppliers', () => {
      open('stock-entry', 'National');
      expect(api.getSuppliers).toHaveBeenCalledWith(false, 1700);
      expect(component.options['manufacturer'][0].label).toBe('Acme');
      expect(api.getItemsByClass).toHaveBeenCalledWith('Consumables', false);
    });

    it('sends the invoice with API dates and reports the saved number', fakeAsync(() => {
      open('stock-entry', 'National');
      api.saveStockEntry.and.returnValue(
        ok({
          stockEntryID: 51,
          stockEntryNo: 'STE/NAT/2026/000001',
          invoiceCostMismatch: true,
        }),
      );
      Object.assign(component.values, {
        reference: 'REF-001',
        date: new Date(2026, 11, 1),
        manufacturer: 12,
        supplier: 18,
        invoice: 'INV-1',
        invoiceDate: new Date(2026, 10, 29),
        invoiceCost: 12600,
      });
      component.lines = [
        { item: 44, qty: 1000, cost: 12.5, batch: '', expiry: null },
      ];

      component.submit(validForm());
      flush();

      const body = api.saveStockEntry.calls.mostRecent().args[0];
      expect(body.providerServiceMapID).toBe(1700);
      expect(body.entryDate).toBe('2026-12-01');
      expect(body.invoiceDate).toBe('2026-11-29');
      expect(body.poNo).toBeNull();
      expect(body.items[0]).toEqual({
        itemID: 44,
        quantity: 1000,
        unitCost: 12.5,
        batchNo: null,
        expiryDate: null,
      });
      expect(alertService.alert).toHaveBeenCalledWith(
        'Stock entry STE/NAT/2026/000001 saved. Note: the invoice cost (₹ 12,600.00) differs from the item total.',
        'success',
      );
    }));

    it('shows the item total from the API when the invoice cost differs', fakeAsync(() => {
      open('stock-entry', 'National');
      api.saveStockEntry.and.returnValue(
        ok({
          stockEntryID: 53,
          stockEntryNo: 'STE/3',
          totalLineAmount: 1250.5,
          invoiceCostMismatch: true,
        }),
      );
      Object.assign(component.values, { invoiceCost: 1300 });
      component.lines = [{ item: 44, qty: 30, amount: 1250.5, cost: 41.6833 }];
      component.submit(validForm());
      flush();
      expect(alertService.alert).toHaveBeenCalledWith(
        'Stock entry STE/3 saved. Note: the invoice cost (₹ 1,300.00) differs from the item total (₹ 1,250.50).',
        'success',
      );
    }));

    it('shows the API validation message (statusCode 5000)', fakeAsync(() => {
      open('stock-entry', 'National');
      api.saveStockEntry.and.returnValue(
        fail('Invoice number already used for this supplier.'),
      );
      component.lines = [{ item: 44, qty: 1, cost: 1 }];
      component.submit(validForm());
      flush();
      expect(alertService.alert).toHaveBeenCalledWith(
        'Invoice number already used for this supplier.',
        'error',
      );
      expect(component.saving).toBeFalse();
    }));
  });

  describe('Transfer (TR1, TR2, TR4)', () => {
    it('uses the State chosen at the top as the destination state', () => {
      open('transfer', 'National');
      expect(component.values['number']).toBe('TRF/NAT/2026/000009');
      expect(api.getTransferDestinations).not.toHaveBeenCalledWith(
        'State',
        null,
      );
      expect(component.fields.some((f) => f.key === 'state')).toBeFalse();
      expect(component.values['state']).toBe(5);
      expect(api.getTransferDestinations).toHaveBeenCalledWith('District', 5);
      expect(component.values['destination']).toBe('Odisha (State)');

      component.setValue('district', 61);
      expect(api.getTransferDestinations).toHaveBeenCalledWith('Block', 61);
      expect(component.options['block']).toEqual([
        { value: 301, label: 'Jatni · Jatni Block Store' },
      ]);
      expect(component.values['destination']).toBe(
        'Khordha · Khordha District Store (District)',
      );

      component.setValue('block', 301);
      expect(component.values['destination']).toBe(
        'Jatni · Jatni Block Store (Block / TU)',
      );
      expect(component.destinationNote).toBe('');
    });

    it('starts from Serviceline → State and loads that store', () => {
      component.screen = stockScreens[1];
      component.ngOnChanges();
      expect(api.getUserStoreContext).not.toHaveBeenCalled();
      expect(api.getNewTransferInfo).not.toHaveBeenCalled();

      api.getUserStoreContext.and.returnValue(ok(contextFor('National')));
      component.selectServiceline(stopTB);
      component.selectState(1700);

      expect(api.getUserStoreContext).toHaveBeenCalledWith(1700, null);
      expect(api.getNewTransferInfo).toHaveBeenCalled();
      expect(api.getItemsByClass).toHaveBeenCalledWith('Consumables', true);
    });

    it('lets National stop at State, District or Block / TU', fakeAsync(() => {
      open('transfer', 'National');
      api.saveTransfer.and.returnValue(
        ok({
          transferID: 72,
          transferNo: 'TRF/NAT/2026/000010',
          transferDate: '2026-12-07',
          toStoreID: 31,
          toStoreName: 'Khordha District Store',
          status: 'In Transit',
        }),
      );
      api.getTransferReceipt.and.returnValue(
        ok({ transferNo: 'TRF/NAT/2026/000010' } as any),
      );
      // Odisha comes from the top selection; only the district is picked here.
      component.setValue('district', 61);
      Object.assign(component.values, { reference: 'R2' });
      component.lines = [{ item: 88, batch: 'B1', qty: 10, stock: 1000 }];

      component.submit(validForm());
      flush();

      const body = api.saveTransfer.calls.mostRecent().args[0];
      expect(body.providerServiceMapID).toBe(1700);
      expect(body.toStateID).toBe(5);
      expect(body.toDistrictID).toBe(61);
      expect(body.toBlockID).toBeNull();
    }));

    it('sends only toDistrictID for a State sender', fakeAsync(() => {
      open('transfer', 'State');
      expect(api.getTransferDestinations).toHaveBeenCalledWith('District', 5);
      expect(api.getTransferDestinations).not.toHaveBeenCalledWith(
        'State',
        null,
      );
      api.saveTransfer.and.returnValue(
        ok({
          transferID: 71,
          transferNo: 'TRF/OD/2026/000001',
          transferDate: '2026-12-04',
          toStoreID: 31,
          toStoreName: 'Kamrup District Store',
          status: 'In Transit',
        }),
      );
      api.getTransferReceipt.and.returnValue(
        ok({ transferNo: 'TRF/OD/2026/000001' } as any),
      );
      Object.assign(component.values, { reference: 'R1', district: 61 });
      component.lines = [{ item: 88, batch: 'B1', qty: 300, stock: 1000 }];

      component.submit(validForm());
      flush();

      const body = api.saveTransfer.calls.mostRecent().args[0];
      expect(body.toStateID).toBeNull();
      expect(body.toDistrictID).toBe(61);
      expect(body.toBlockID).toBeNull();
      expect(api.getTransferReceipt).toHaveBeenCalledWith(71);
      expect(component.transferReceipt?.transferNo).toBe('TRF/OD/2026/000001');
    }));

    it('loads batches and flags the near-expiry batch from the API', () => {
      open('transfer', 'National');
      const line = component.lines[0];
      component.changeSelection(line, 'item', 88);
      expect(api.getItemBatches).toHaveBeenCalledWith(88);
      component.changeSelection(line, 'batch', 'B2');
      expect(line['stock']).toBe(50);
      expect(component.isNearExpiry(line)).toBeTrue();
      component.changeSelection(line, 'batch', 'B1');
      expect(component.isNearExpiry(line)).toBeFalse();
    });

    it('blocks a quantity above available stock before calling the API', () => {
      open('transfer', 'National');
      component.lines = [{ item: 88, batch: 'B2', qty: 60, stock: 50 }];
      component.submit(validForm());
      expect(alertService.alert).toHaveBeenCalledWith(
        'Total quantity for batch B2 exceeds available stock (50).',
        'error',
      );
      expect(api.saveTransfer).not.toHaveBeenCalled();
    });

    it('lists approved indents raised to the store, without asset indents', () => {
      open('transfer', 'State');
      expect(api.getApprovedIndents).toHaveBeenCalledWith({
        status: 'Approved,Partially Approved',
        pageNo: 1,
        pageSize: 100,
      });
      expect(component.options['indent']).toEqual([
        {
          value: 45,
          label:
            'IND/OD/2026/000045 · Khordha District Store · Partially Approved',
        },
      ]);
      expect(
        component.fields.find((f) => f.key === 'indent')?.required,
      ).toBeFalse();
    });

    it('fills lines from the indent and sends its IDs', fakeAsync(() => {
      open('transfer', 'State');
      component.setValue('indent', 45);

      expect(indentService.getIndent).toHaveBeenCalledWith(45);
      expect(component.values['indentStore']).toBe('Khordha District Store');
      // The destination is the district that raised the indent.
      expect(component.values['district']).toBe(61);
      expect(component.values['destination']).toBe(
        'Khordha · Khordha District Store (District)',
      );
      expect(component.lines.length).toBe(1);
      expect(component.lines[0]['item']).toBe(44);
      expect(component.lines[0]['qty']).toBe(60);
      expect(component.displayValue(component.lines[0], 'indentPending')).toBe(
        '60',
      );
      expect(api.getItemBatches).toHaveBeenCalledWith(44);
      // Mask is open on the indent but not in stock; Gloves has nothing left.
      expect(component.unavailableIndentItemsText).toBe('Mask (pending 50)');
      expect(
        component.itemOptionsFor(component.lines[0]).map((o) => o.value),
      ).toEqual([44]);
      expect(component.lines[0]['itemSearch']).toBe('Cotton · I1 · Nos');

      api.saveTransfer.and.returnValue(
        ok({
          transferID: 73,
          transferNo: 'TRF/OD/2026/000002',
          transferDate: '2026-12-08',
          toStoreID: 31,
          toStoreName: 'Khordha District Store',
          status: 'In Transit',
          indentID: 45,
          indentStatus: 'Partially Approved',
        }),
      );
      api.getTransferReceipt.and.returnValue(
        ok({ transferNo: 'TRF/OD/2026/000002' } as any),
      );
      Object.assign(component.values, { reference: 'R3', district: 61 });
      component.changeSelection(component.lines[0], 'batch', 'B1');
      component.submit(validForm());
      flush();

      const body = api.saveTransfer.calls.mostRecent().args[0];
      expect(body.indentID).toBe(45);
      expect(body.items).toEqual([
        {
          itemID: 44,
          batchNo: 'B1',
          quantity: 60,
          indentItemID: 901,
          remarks: null,
        },
      ]);
      expect(alertService.alert).toHaveBeenCalledWith(
        'Transfer TRF/OD/2026/000002 saved and sent to Khordha District Store. Indent is now Partially Approved. Print the transfer receipt below.',
        'success',
      );
    }));

    it('finds an indent item outside the first page by name', () => {
      open('transfer', 'State');
      api.getItemsByClass.and.callFake((itemClass, _inStock, search) =>
        ok(
          search === 'Mask'
            ? [
                {
                  itemID: 55,
                  itemCode: 'M1',
                  itemName: 'Mask',
                  itemClass,
                  uomName: 'Nos',
                },
              ]
            : [],
        ),
      );
      component.setValue('indent', 45);
      expect(api.getItemsByClass).toHaveBeenCalledWith(
        'Consumables',
        true,
        'Mask',
      );
      expect(component.lines.map((line) => line['item'])).toEqual([44, 55]);
      expect(component.lines[1]['qty']).toBe(50);
      expect(component.unavailableIndentItemsText).toBe('');
    });

    it('blocks a quantity above the indent pending quantity', () => {
      open('transfer', 'State');
      component.setValue('indent', 45);
      component.lines = [
        { item: 44, batch: 'B1', qty: 40, stock: 1000 },
        { item: 44, batch: 'B2', qty: 30, stock: 50 },
      ];
      component.submit(validForm());
      expect(alertService.alert).toHaveBeenCalledWith(
        "Transfer quantity for Cotton is more than the indent's pending quantity (60).",
        'error',
      );
      expect(api.saveTransfer).not.toHaveBeenCalled();
    });

    it('asks before another indent replaces entered items', () => {
      open('transfer', 'State');
      component.lines = [{ item: 44, batch: 'B1', qty: 5 }];
      alertService.confirm.and.returnValue(of(false));
      component.setValue('indent', 45);
      expect(indentService.getIndent).not.toHaveBeenCalled();
      expect(component.lines[0]['qty']).toBe(5);
    });

    it('sends a push transfer when no indent is chosen', fakeAsync(() => {
      open('transfer', 'State');
      api.saveTransfer.and.returnValue(
        ok({ transferID: 74, transferNo: 'T', toStoreName: 'S' } as any),
      );
      api.getTransferReceipt.and.returnValue(ok({ transferNo: 'T' } as any));
      Object.assign(component.values, { reference: 'R4', district: 61 });
      component.lines = [{ item: 44, batch: 'B1', qty: 5, stock: 1000 }];
      component.submit(validForm());
      flush();
      const body = api.saveTransfer.calls.mostRecent().args[0];
      expect(body.indentID).toBeNull();
      expect(body.items[0].indentItemID).toBeNull();
    }));

    it('leaves the destination to the user when the indent store is not in the list', fakeAsync(() => {
      // A store whose block ID is not one of the listed Block / TU destinations.
      api.getApprovedIndents.and.returnValue(
        ok({
          rows: [
            {
              indentId: 45,
              indentNumber: 'IND/S286/2026/000017',
              fromStoreName: 'sauravPHC',
              indentType: 'CONSUMABLES_MEDICINES',
              status: 'Approved',
              fromStateID: 5,
              fromDistrictID: 61,
              fromBlockID: 999,
            },
          ],
        }),
      );
      api.saveTransfer.and.returnValue(
        ok({
          transferID: 91,
          transferNo: 'TRF/10',
          transferDate: '2026-12-14',
          toStoreID: 41,
          toStoreName: 'Jatni Block Store',
          status: 'In Transit',
        }),
      );
      api.getTransferReceipt.and.returnValue(
        ok({ transferNo: 'TRF/10' } as any),
      );
      open('transfer', 'District');
      component.setValue('indent', 45);
      expect(component.values['block'] ?? null).toBeNull();

      // The user picks the block; TR2 checks the store, the UI does not block it.
      component.setValue('block', 301);
      component.lines = [{ item: 44, batch: 'B1', qty: 10, stock: 1000 }];
      component.submit(validForm());
      flush();
      expect(api.saveTransfer).toHaveBeenCalled();
      expect(api.saveTransfer.calls.mostRecent().args[0].toBlockID).toBe(301);
      expect(alertService.alert).not.toHaveBeenCalledWith(
        jasmine.stringMatching('was raised by'),
        'error',
      );
    }));

    it('fills the block of a Block / TU indent for a District sender', () => {
      api.getApprovedIndents.and.returnValue(
        ok({
          rows: [
            {
              indentId: 45,
              indentNumber: 'IND/S286/2026/000018',
              fromStoreName: 'Jatni Block Store',
              indentType: 'CONSUMABLES_MEDICINES',
              status: 'Approved',
              fromStateID: 5,
              fromDistrictID: 61,
              fromBlockID: 301,
            },
          ],
        }),
      );
      open('transfer', 'District');
      component.setValue('indent', 45);
      expect(component.values['block']).toBe(301);
      expect(component.values['destination']).toBe(
        'Jatni · Jatni Block Store (Block / TU)',
      );
    });

    it('sends a National indent transfer to the State store, not to the district it sits in', fakeAsync(() => {
      api.getApprovedIndents.and.returnValue(
        ok({
          rows: [
            {
              // A State store also carries the district it is located in.
              indentId: 47,
              indentNumber: 'IND/S303/2026/000015',
              fromStoreName: 'Odisha State Store',
              indentType: 'CONSUMABLES_MEDICINES',
              status: 'Approved',
              fromStateID: 5,
              fromDistrictID: 61,
              fromBlockID: null,
            },
            {
              indentId: 48,
              indentNumber: 'IND/AS/2026/000048',
              fromStoreName: 'Assam State Store',
              indentType: 'CONSUMABLES_MEDICINES',
              status: 'Approved',
              fromStateID: 6,
              fromDistrictID: 71,
              fromBlockID: null,
            },
          ],
        }),
      );
      api.saveTransfer.and.returnValue(
        ok({
          transferID: 90,
          transferNo: 'TRF/9',
          transferDate: '2026-12-10',
          toStoreID: 21,
          toStoreName: 'Odisha State Store',
          status: 'In Transit',
        }),
      );
      open('transfer', 'National');
      // Odisha is chosen at the top: the Assam indent cannot go on this transfer.
      expect(component.options['indent'].map((o) => o.value)).toEqual([47]);

      component.setValue('district', 61);
      component.setValue('indent', 47);
      expect(component.values['district']).toBeNull();
      expect(component.values['block']).toBeNull();
      expect(component.values['destination']).toBe('Odisha (State)');

      api.getTransferReceipt.and.returnValue(
        ok({ transferNo: 'TRF/9' } as any),
      );
      component.lines = [{ item: 44, batch: 'B1', qty: 10, stock: 1000 }];
      component.submit(validForm());
      flush();
      expect(api.saveTransfer).toHaveBeenCalled();
      const body = api.saveTransfer.calls.mostRecent().args[0];
      expect(body.toStateID).toBe(5);
      expect(body.toDistrictID ?? null).toBeNull();
      expect(body.toBlockID ?? null).toBeNull();
    }));

    it('says so when no district of the state has a store of the serviceline', () => {
      api.getTransferDestinations.and.returnValue(ok([]));
      open('transfer', 'State');
      expect(component.options['district']).toEqual([]);
      expect(component.destinationNote).toBe(
        'No district of your state has a StopTB store yet. A store must be created before stock can be sent.',
      );
      expect(fixture.nativeElement.textContent).toContain(
        'A store must be created',
      );
    });

    it('hides unit cost when the user cannot view prices', () => {
      open('transfer', 'State', false);
      expect(component.lineFields.some((f) => f.key === 'cost')).toBeFalse();
      // The store context is loaded once per screen component.
      fixture = TestBed.createComponent(StockMovementComponent);
      component = fixture.componentInstance;
      open('transfer', 'National', true);
      expect(component.lineFields.some((f) => f.key === 'cost')).toBeTrue();
    });
  });

  describe('Receipt (RC1–RC3, RC5)', () => {
    it('starts with Serviceline → State, then loads the store of that mapping', () => {
      open('receipt', 'District');
      expect(component.needsServiceSelection).toBeTrue();
      expect(api.getUserStoreContext).toHaveBeenCalledWith(1700, null);
      expect(api.getPendingTransfers).toHaveBeenCalled();
    });

    it('loads only pending lines and limits the receipt date', () => {
      open('receipt', 'District');
      component.setValue('transfer', 71);
      expect(component.lines.length).toBe(1);
      expect(component.lines[0]['transferItemID']).toBe(301);
      expect(component.values['receiver']).toBe('Ravi');
      expect(component.minDate('date')).toEqual(new Date(2026, 11, 1));
    });

    it('sends a reason only for short lines', fakeAsync(() => {
      open('receipt', 'District');
      component.setValue('transfer', 71);
      api.saveReceipt.and.returnValue(
        ok({
          receiptID: 72,
          receiptNo: 'RCP/OD/2026/000001',
          transferStatus: 'Received',
          discrepancyIDs: [9],
        }),
      );
      Object.assign(component.lines[0], {
        actual: 280,
        damaged: 15,
        reason: 'Damaged in transit',
        damageRemarks: 'Carton wet',
      });

      component.submit(validForm());
      flush();

      const body = api.saveReceipt.calls.mostRecent().args[0];
      expect(body.entryMethod).toBe('Manual');
      expect(body.items[0]).toEqual({
        transferItemID: 301,
        actualQty: 280,
        damagedQty: 15,
        reason: 'Damaged in transit',
        damageRemarks: 'Carton wet',
      });
    }));

    it('fills lines from an uploaded Excel file at State level', () => {
      open('receipt', 'State');
      component.setValue('transfer', 71);
      component.setValue('method', 'Upload document');
      api.uploadReceiptDocument.and.returnValue(
        ok({
          documentID: 15,
          lines: [{ transferItemID: 301, actualQty: 290, damagedQty: 10 }],
          errors: [],
        }),
      );
      const file = new File(['x'], 'receipt.xlsx');
      const input = {
        files: [file],
        value: 'receipt.xlsx',
      } as unknown as HTMLInputElement;
      const field = component.fields.find((f) => f.key === 'upload');
      if (!field) throw new Error('upload field not shown');

      component.selectFile(input, field);

      expect(api.uploadReceiptDocument).toHaveBeenCalledWith(71, file);
      expect(component.values['documentID']).toBe(15);
      expect(component.lines[0]['actual']).toBe(290);
      expect(component.missingRequiredFile).toBeFalse();
    });
  });

  describe('Local Purchase (LP1–LP5)', () => {
    it('shows the mandatory Invoice Cost and splits cost by total quantity', () => {
      open('local-purchase', 'Block/TU', false);
      const invoiceCost = component.fields.find((f) => f.key === 'invoiceCost');
      expect(invoiceCost?.required).toBeTrue();
      component.values['invoiceCost'] = 2400;
      component.lines = [{ qty: 150 }, { qty: 50 }];
      expect(component.perItemCost).toBe('₹ 12.00');
    });

    it('adds a new local supplier before saving the purchase', fakeAsync(() => {
      open('local-purchase', 'District', false);
      api.saveLocalSupplier.and.returnValue(
        ok({ supplierID: 204, supplierName: 'Ram Medicals' }),
      );
      api.saveLocalPurchase.and.returnValue(
        ok({
          localPurchaseID: 1,
          localPurchaseNo: 'LP/KHO/2026/000001',
          approvalStatus: 'Pending',
          perItemCost: 12,
        }),
      );
      Object.assign(component.values, {
        manufacturer: 12,
        supplier: NEW_LOCAL_SUPPLIER,
        localSupplier: 'Ram Medicals',
        invoice: 'LP-1',
        invoiceDate: new Date(2026, 11, 2),
        invoiceCost: 2400,
        invoiceDocumentID: 15,
      });
      component.lines = [{ item: 44, qty: 200 }];

      component.submit(validForm());
      flush();

      expect(api.saveLocalSupplier).toHaveBeenCalledWith({
        supplierName: 'Ram Medicals',
      });
      const body = api.saveLocalPurchase.calls.mostRecent().args[0];
      expect(body.supplierID).toBe(204);
      expect(body.invoiceDocumentID).toBe(15);
    }));

    it('lets a State user approve District purchases without the entry form', fakeAsync(() => {
      api.getLocalPurchaseList.and.returnValue(
        ok({
          items: [
            {
              localPurchaseID: 1,
              localPurchaseNo: 'LP/KHO/2026/000001',
            } as any,
          ],
          totalCount: 1,
        }),
      );
      open('local-purchase', 'State', false);
      expect(component.canEnter).toBeFalse();
      expect(component.canApprove).toBeTrue();
      expect(component.blockedMessage).toBe('');
      expect(api.getLocalPurchaseList).toHaveBeenCalledWith(
        'ForApproval',
        jasmine.objectContaining({ status: 'Pending' }),
      );
      expect(component.pendingApprovals.length).toBe(1);

      api.getLocalPurchaseByID.and.returnValue(
        ok({
          localPurchaseID: 1,
          localPurchaseNo: 'LP/KHO/2026/000001',
          items: [],
        } as any),
      );
      api.approveLocalPurchase.and.returnValue(
        ok({ localPurchaseID: 1, approvalStatus: 'Rejected' }),
      );
      component.openApproval(component.pendingApprovals[0]);
      component.approvalForm = { action: 'Reject', reason: ' Wrong invoice ' };
      component.submitApproval(validForm());
      flush();

      expect(api.approveLocalPurchase).toHaveBeenCalledWith(
        1,
        'Reject',
        'Wrong invoice',
      );
      expect(component.approval).toBeNull();
    }));
  });

  describe('Issue to Camp: later returns (IC3, IC2)', () => {
    it('lists recent issues and offers a return only while something is left', () => {
      open('issue-to-camp', 'Block/TU');
      expect(api.getCampIssueList).toHaveBeenCalledWith({
        pageNo: 1,
        pageSize: 10,
      });
      expect(component.campIssues.length).toBe(1);
      expect(component.canRecordReturn(component.campIssues[0])).toBeTrue();
      const done = {
        ...component.campIssues[0],
        items: component.campIssues[0].items.map((l) => ({
          ...l,
          returnedQty: l.quantityIssued,
        })),
      };
      expect(component.canRecordReturn(done)).toBeFalse();
    });

    it('rejects a total below what is already returned or above issued', () => {
      open('issue-to-camp', 'Block/TU');
      component.openReturn(component.campIssues[0]);
      expect(component.returnTotals).toEqual({ 91: 5, 92: 0 });
      component.returnTotals[91] = 3;
      component.saveReturn();
      expect(alertService.alert).toHaveBeenCalledWith(
        'Returned quantity for Cotton cannot go below 5, already returned.',
        'error',
      );
      component.returnTotals[91] = 5;
      component.returnTotals[92] = 11;
      component.saveReturn();
      expect(alertService.alert).toHaveBeenCalledWith(
        'Returned quantity for Rifampicin cannot exceed issued quantity (10).',
        'error',
      );
      component.returnTotals[92] = 0;
      component.saveReturn();
      expect(alertService.alert).toHaveBeenCalledWith(
        'Enter a returned quantity above what is already returned.',
        'error',
      );
      expect(api.updateCampIssueReturn).not.toHaveBeenCalled();
    });

    it('sends only the changed lines as new totals', () => {
      open('issue-to-camp', 'Block/TU');
      api.updateCampIssueReturn.and.returnValue(
        ok({ campIssueID: 9, items: [] }),
      );
      component.openReturn(component.campIssues[0]);
      component.returnTotals[91] = 8;
      component.saveReturn();
      expect(api.updateCampIssueReturn).toHaveBeenCalledWith(9, [
        { campIssueItemID: 91, returnedQty: 8 },
      ]);
      expect(alertService.alert).toHaveBeenCalledWith(
        'Return saved for ISS/RANI/2026/000009. 3 unit(s) are back in your stock.',
        'success',
      );
      expect(component.returnIssue).toBeNull();
    });
  });

  describe('Issue to Camp (IC1)', () => {
    it('lists in-stock items of both classes and camps', () => {
      open('issue-to-camp', 'Block/TU');
      expect(api.getItemsByClass).toHaveBeenCalledWith('Consumables', true);
      expect(api.getItemsByClass).toHaveBeenCalledWith('Medicines', true);
      expect(component.itemResults.length).toBe(2);
      expect(component.options['camp'][0].label).toBe('Camp A');
    });

    it('blocks a return above the issued quantity', () => {
      open('issue-to-camp', 'Block/TU');
      component.lines = [
        { item: 44, batch: 'B1', qty: 10, returned: 12, stock: 100 },
      ];
      component.submit(validForm());
      expect(alertService.alert).toHaveBeenCalledWith(
        'Returned quantity cannot exceed issued quantity.',
        'error',
      );
      expect(api.saveCampIssue).not.toHaveBeenCalled();
    });
  });

  it('blocks the save and alerts when mandatory fields are missing', () => {
    open('stock-entry', 'National');
    const form = {
      invalid: true,
      control: { markAllAsTouched: jasmine.createSpy() },
    };

    component.submit(form as unknown as NgForm);

    expect(form.control.markAllAsTouched).toHaveBeenCalled();
    expect(alertService.alert).toHaveBeenCalledWith(
      'Please fill all mandatory fields.',
      'error',
    );
    expect(api.saveStockEntry).not.toHaveBeenCalled();
  });
});
