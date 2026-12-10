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
  flush,
  TestBed,
} from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { MaterialModule } from 'src/app/core/material.module';
import { ConfirmationDialogsService } from 'src/app/core/services/dialog/confirmation.service';
import { dataService } from 'src/app/core/services/dataService/data.service';
import { CommonServices } from 'src/app/core/services/inventory-services/commonServices';
import { IndentService } from 'src/app/core/services/inventory-services/indent.service';
import { StockMovementService } from 'src/app/core/services/inventory-services/stock-movement.service';
import {
  ApiLevel,
  StoreContext,
  TransferSummary,
} from 'src/app/core/services/inventory-services/stock-movement.model';
import { stockRegisterScreens } from '../stock-movement.config';
import { StockRegisterComponent } from './stock-register.component';

const ok = <T>(data: T) =>
  of({ data, statusCode: 200, errorMessage: 'Success', status: 'Success' });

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

const transfer = (
  overrides: Partial<TransferSummary> = {},
): TransferSummary => ({
  transferID: 71,
  transferNo: 'TRF/NAT/2026/000001',
  transferDate: '2026-12-01',
  referenceNo: 'R1',
  fromStoreID: 10,
  fromStoreName: 'National Store',
  toStoreID: 31,
  toStoreName: 'Odisha State Store',
  status: 'In Transit',
  indentID: null,
  itemClass: 'Medicines',
  itemCount: 2,
  totalQuantity: 400,
  ageingDays: 9,
  ...overrides,
});

describe('StockRegisterComponent', () => {
  let fixture: ComponentFixture<StockRegisterComponent>;
  let component: StockRegisterComponent;
  let alertService: jasmine.SpyObj<ConfirmationDialogsService>;
  let api: jasmine.SpyObj<StockMovementService>;
  let commonservice: jasmine.SpyObj<CommonServices>;
  let indentService: jasmine.SpyObj<IndentService>;
  const stopTB = { serviceID: 12, serviceName: 'StopTB' };

  /** Opens a register and picks StopTB → Odisha, as the user does. */
  const open = (id: string, level: ApiLevel, canViewPrice?: boolean) => {
    api.getUserStoreContext.and.returnValue(
      ok(contextFor(level, canViewPrice)),
    );
    const screen = stockRegisterScreens.find((s) => s.id === id);
    if (!screen) throw new Error('Unknown screen ' + id);
    component.screen = screen;
    component.ngOnChanges();
    component.selectServiceline(stopTB);
    component.selectState(1700);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    alertService = jasmine.createSpyObj('ConfirmationDialogsService', [
      'alert',
      'confirm',
    ]);
    alertService.confirm.and.returnValue(of(true));
    api = jasmine.createSpyObj('StockMovementService', [
      'setUsrMappingID',
      'getUserStoreContext',
      'getTransferList',
      'getTransferReceipt',
      'cancelTransfer',
      'getItemsByClass',
      'getItemBatches',
      'getPendingTransfers',
      'getReceiptsByTransfer',
      'downloadDocument',
      'getStoreStockSummary',
      'getConsumptionReport',
      'getStatesByCountry',
      'getDistricts',
      'getBlocks',
      'getCamps',
    ]);
    commonservice = jasmine.createSpyObj('CommonServices', [
      'getServiceLines',
      'getStatesOnServices',
    ]);
    commonservice.getServiceLines.and.returnValue(
      of({ data: [stopTB, { serviceID: 2, serviceName: 'MMU' }] }),
    );
    commonservice.getStatesOnServices.and.returnValue(
      of({
        data: [{ stateID: 5, stateName: 'Odisha', providerServiceMapID: 1700 }],
      }),
    );
    indentService = jasmine.createSpyObj('IndentService', [
      'getAdminHierarchy',
    ]);
    api.getStoreStockSummary.and.returnValue(
      ok({
        pageNo: 1,
        pageSize: 50,
        totalRecords: 1,
        rows: [
          {
            storeID: 610,
            storeName: 'Balianta Block Store',
            level: 'Block/TU',
            itemID: 101,
            itemName: 'Paracetamol',
            itemClass: 'Consumables',
            availableQty: 40,
            inTransitQty: 100,
            nearExpiryQty: 10,
            thresholdQty: 50,
            status: 'BelowThreshold',
          },
        ],
      }),
    );
    api.getConsumptionReport.and.returnValue(
      ok({
        rows: [
          {
            stateName: 'Odisha',
            districtName: 'Khordha',
            blockName: 'Balianta',
            storeID: 610,
            storeName: 'Balianta Block Store',
            campID: 33,
            campName: 'Balianta PHC camp',
            itemID: 101,
            itemName: 'Paracetamol',
            month: '2026-11',
            issuedQty: 200,
            returnedQty: 15,
            consumedQty: 185,
          },
        ],
        totalIssuedQty: 200,
        totalReturnedQty: 15,
        totalConsumedQty: 185,
      }),
    );
    api.getStatesByCountry.and.returnValue(
      of({ data: [{ stateID: 5, stateName: 'Odisha' }] }),
    );
    api.getDistricts.and.returnValue(
      of({ data: [{ districtID: 61, districtName: 'Khordha' }] }),
    );
    api.getBlocks.and.returnValue(
      of([{ districtBlockID: 301, districtBlockName: 'Balianta' }]),
    );
    api.getCamps.and.returnValue(
      ok([{ campID: 33, campName: 'Balianta PHC camp' }]),
    );
    api.getTransferList.and.returnValue(
      ok({
        items: [transfer(), transfer({ transferID: 72, ageingDays: 2 })],
        totalCount: 2,
      }),
    );
    api.getTransferReceipt.and.returnValue(
      ok({
        transferNo: 'TRF/NAT/2026/000001',
        transferDate: '2026-12-01',
        referenceNo: 'R1',
        status: 'In Transit',
        itemClass: 'Medicines',
        fromStore: { storeID: 10, storeName: 'National Store' },
        toStore: {
          storeID: 31,
          storeName: 'Odisha State Store',
          stateName: 'Odisha',
        },
        items: [
          {
            transferItemID: 301,
            itemID: 88,
            itemName: 'Rifampicin',
            batchNo: 'B1',
            expiryDate: '2028-06-30',
            quantity: 300,
            unitPrice: 12.5,
          },
        ],
      }),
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
        {
          itemID: 45,
          itemCode: 'I2',
          itemName: 'Mask',
          itemClass,
          uomName: 'Nos',
        },
      ]),
    );
    api.getItemBatches.and.callFake((itemID: number) =>
      itemID === 45
        ? ok([
            {
              batchNo: 'M1',
              expiryDate: '2027-01-10',
              availableQty: 40,
              unitCost: 2,
              nearExpiry: true,
            },
          ])
        : ok([
            {
              batchNo: 'C1',
              expiryDate: '2028-03-01',
              availableQty: 100,
              unitCost: 1.5,
              nearExpiry: false,
            },
            {
              batchNo: 'C2',
              expiryDate: '2027-02-01',
              availableQty: 50,
              unitCost: 1,
              nearExpiry: true,
            },
          ]),
    );
    api.getPendingTransfers.and.returnValue(ok([{ transferID: 1 } as any]));

    await TestBed.configureTestingModule({
      declarations: [StockRegisterComponent],
      imports: [FormsModule, MaterialModule, NoopAnimationsModule],
      providers: [
        { provide: ConfirmationDialogsService, useValue: alertService },
        { provide: StockMovementService, useValue: api },
        { provide: CommonServices, useValue: commonservice },
        { provide: IndentService, useValue: indentService },
        { provide: dataService, useValue: { uid: 501, uname: 'store.user' } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StockRegisterComponent);
    component = fixture.componentInstance;
  });

  it('renders every register for each level without errors', () => {
    for (const screen of stockRegisterScreens) {
      for (const level of [
        'National',
        'State',
        'District',
        'Block/TU',
      ] as ApiLevel[]) {
        fixture = TestBed.createComponent(StockRegisterComponent);
        component = fixture.componentInstance;
        open(screen.id, level);
        expect(component.blockedMessage).toBe('');
      }
    }
  });

  it('blocks a user without an Inventory store', () => {
    api.getUserStoreContext.and.returnValue(
      ok({ ...contextFor('State'), storeID: null }),
    );
    component.screen = stockRegisterScreens[0];
    component.ngOnChanges();
    component.selectServiceline(stopTB);
    component.selectState(1700);
    fixture.detectChanges();
    expect(component.blockedMessage).toContain('Work Location Mapping');
    expect(api.getTransferList).not.toHaveBeenCalled();
  });

  it('starts from Serviceline → State and loads the store of that mapping', () => {
    component.screen = stockRegisterScreens[0];
    component.ngOnChanges();
    fixture.detectChanges();
    expect(commonservice.getServiceLines).toHaveBeenCalledWith(501);
    expect(api.getUserStoreContext).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain(
      'Select a serviceline and state',
    );

    api.getUserStoreContext.and.returnValue(ok(contextFor('State')));
    component.selectServiceline(stopTB);
    component.selectState(1700);
    expect(api.getUserStoreContext).toHaveBeenCalledWith(1700, null);
    expect(api.setUsrMappingID).toHaveBeenCalledWith(77);
    expect(api.getTransferList).toHaveBeenCalled();

    // Another register keeps the chosen store.
    api.getUserStoreContext.calls.reset();
    component.screen = stockRegisterScreens[1];
    component.ngOnChanges();
    expect(api.getUserStoreContext).not.toHaveBeenCalled();
    expect(api.getItemsByClass).toHaveBeenCalled();
  });

  it('lets a user with two stores in the serviceline pick one (5000)', () => {
    api.getUserStoreContext.and.callFake((_map, usrMappingID) =>
      usrMappingID
        ? ok({ ...contextFor('District'), usrMappingID: 813 })
        : of({
            data: null as any,
            statusCode: 5000,
            errorMessage: 'More than one store is mapped to you',
            status: 'Failure',
          }),
    );
    indentService.getAdminHierarchy.and.returnValue(
      ok({
        stores: [
          { storeName: 'Khordha District Store', stateID: 5, districtID: 61 },
          { storeName: 'Puri District Store', stateID: 5, districtID: 62 },
        ],
        locations: [
          { uSRMappingID: 812, serviceID: 12, stateID: 5, districtID: 61 },
          { uSRMappingID: 813, serviceID: 12, stateID: 5, districtID: 62 },
        ],
      }),
    );
    component.screen = stockRegisterScreens[0];
    component.ngOnChanges();
    component.selectServiceline(stopTB);
    component.selectState(1700);
    expect(component.storeOptions.map((option) => option.value)).toEqual([
      812, 813,
    ]);
    expect(component.blockedMessage).toContain('more than one store');

    component.selectStore(813);
    expect(api.getUserStoreContext).toHaveBeenCalledWith(1700, 813);
    expect(component.blockedMessage).toBe('');
    expect(api.getTransferList).toHaveBeenCalled();
  });

  describe('Transfer Register (TR3, TR4, TR5)', () => {
    it('opens on sent transfers of the last 3 months for a sender', () => {
      open('transfer-register', 'National');
      const [direction, filter] = api.getTransferList.calls.mostRecent().args;
      expect(direction).toBe('Sent');
      expect(filter.pageNo).toBe(1);
      expect(filter.pageSize).toBe(10);
      expect(filter.fromDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(filter.status).toBeUndefined();
      expect(component.transfers.length).toBe(2);
      expect(component.overdueOnPage).toBe(1);
      expect(component.otherStore(component.transfers[0])).toBe(
        'Odisha State Store',
      );
    });

    it('shows only received transfers to a Block / TU', () => {
      open('transfer-register', 'Block/TU');
      expect(component.canSend).toBeFalse();
      expect(api.getTransferList.calls.mostRecent().args[0]).toBe('Incoming');
      expect(component.otherStore(component.transfers[0])).toBe(
        'National Store',
      );
    });

    it('filters by status and switches direction', () => {
      open('transfer-register', 'State');
      component.status = 'Partially Received';
      component.applyFilter();
      expect(api.getTransferList.calls.mostRecent().args[1].status).toBe(
        'Partially Received',
      );
      component.setDirection('Incoming');
      expect(api.getTransferList.calls.mostRecent().args[0]).toBe('Incoming');
    });

    it('rejects a From Date after the To Date', () => {
      open('transfer-register', 'State');
      api.getTransferList.calls.reset();
      component.fromDate = new Date(2026, 11, 5);
      component.toDate = new Date(2026, 11, 1);
      component.applyFilter();
      expect(alertService.alert).toHaveBeenCalledWith(
        'From Date cannot be after To Date.',
        'error',
      );
      expect(api.getTransferList).not.toHaveBeenCalled();
    });

    it('loads the receipt and lets the sender cancel an In Transit transfer', fakeAsync(() => {
      open('transfer-register', 'National');
      component.openTransfer(component.transfers[0]);
      expect(api.getTransferReceipt).toHaveBeenCalledWith(71);
      expect(component.receipt?.items.length).toBe(1);
      expect(component.canCancel).toBeTrue();
      expect(component.hasReceipt).toBeFalse();

      component.cancelTransfer();
      expect(alertService.alert).toHaveBeenCalledWith(
        'Enter the reason for cancelling.',
        'error',
      );
      expect(api.cancelTransfer).not.toHaveBeenCalled();

      api.cancelTransfer.and.returnValue(
        ok({ transferID: 71, status: 'Cancelled', indentStatus: null }),
      );
      component.cancelReason = ' Wrong store ';
      component.cancelTransfer();
      flush();
      expect(api.cancelTransfer).toHaveBeenCalledWith(71, 'Wrong store');
      expect(alertService.alert).toHaveBeenCalledWith(
        'Transfer TRF/NAT/2026/000001 cancelled. The stock is back in your store.',
        'success',
      );
      expect(component.selected).toBeNull();
    }));

    it('does not offer cancel for a received transfer or to the receiver', () => {
      api.getReceiptsByTransfer.and.returnValue(
        ok({ transferID: 71, receipts: [] }),
      );
      open('transfer-register', 'State');
      component.openTransfer(transfer({ status: 'Partially Received' }));
      expect(component.canCancel).toBeFalse();
      expect(component.hasReceipt).toBeTrue();
      component.setDirection('Incoming');
      component.openTransfer(transfer());
      expect(component.canCancel).toBeFalse();
    });
  });

  describe('Transfer Register: receipts (RC6)', () => {
    it('shows received, damaged and short quantities of each receipt', () => {
      api.getReceiptsByTransfer.and.returnValue(
        ok({
          transferID: 71,
          receipts: [
            {
              receiptID: 4521,
              receiptNo: 'RCP-0045',
              receiptDate: '2026-12-08',
              receivedBy: 'Sunita Das',
              entryMethod: 'Manual',
              documentID: null,
              items: [
                {
                  transferItemID: 301,
                  itemName: 'Rifampicin',
                  batchNo: 'B1',
                  transferredQty: 300,
                  actualQty: 280,
                  damagedQty: 15,
                  shortQty: 5,
                  reason: 'Damaged in transit',
                  damageRemarks: 'Carton wet',
                },
              ],
            },
          ],
        }),
      );
      open('transfer-register', 'National');
      component.openTransfer(transfer({ status: 'Received' }));
      fixture.detectChanges();
      expect(api.getReceiptsByTransfer).toHaveBeenCalledWith(71);
      expect(component.receipts.length).toBe(1);
      const text: string = fixture.nativeElement.textContent;
      expect(text).toContain('RCP-0045');
      expect(text).toContain('Sunita Das');
      expect(text).toContain('Damaged in transit · Carton wet');
      expect(text).not.toContain('API pending');
    });

    it('does not ask for receipts while the transfer is In Transit', () => {
      open('transfer-register', 'National');
      component.openTransfer(transfer());
      expect(api.getReceiptsByTransfer).not.toHaveBeenCalled();
    });
  });

  describe('Stock at the stores below (ST1)', () => {
    it('lists store-wise stock with its status for a State user', () => {
      open('stock-availability', 'State');
      expect(api.getStoreStockSummary).toHaveBeenCalledWith({
        level: undefined,
        itemClass: 'Consumables',
        status: undefined,
        pageNo: 1,
        pageSize: 50,
      });
      expect(component.storeStockLevels).toEqual(['District', 'Block/TU']);
      expect(component.storeStock.length).toBe(1);
      fixture.detectChanges();
      const text: string = fixture.nativeElement.textContent;
      expect(text).toContain('Balianta Block Store');
      expect(text).toContain('Below threshold');
      expect(text).not.toContain('API pending');
    });

    it('filters by level and status, and follows the item class', () => {
      open('stock-availability', 'National');
      component.storeStockLevel = 'District';
      component.storeStockStatus = 'OutOfStock';
      component.applyStoreStockFilter();
      expect(api.getStoreStockSummary.calls.mostRecent().args[0]).toEqual({
        level: 'District',
        itemClass: 'Consumables',
        status: 'OutOfStock',
        pageNo: 1,
        pageSize: 50,
      });
      component.setItemClass('Medicines');
      expect(
        api.getStoreStockSummary.calls.mostRecent().args[0].itemClass,
      ).toBe('Medicines');
    });

    it('does not ask a Block / TU, which has no stores below', () => {
      open('stock-availability', 'Block/TU');
      expect(api.getStoreStockSummary).not.toHaveBeenCalled();
    });
  });

  describe('Consumption Report', () => {
    it('opens on the current month and shows issued, returned and consumed', () => {
      open('consumption-report', 'District');
      const filter = api.getConsumptionReport.calls.mostRecent().args[0];
      expect(filter.providerServiceMapID).toBe(1700);
      expect(filter.fromDate).toMatch(/^\d{4}-\d{2}-01$/);
      expect(filter.toDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(filter.itemClass).toBeUndefined();
      // A District narrows by its own blocks / TUs.
      expect(api.getBlocks).toHaveBeenCalledWith(61);
      expect(component.showBlockFilter).toBeTrue();
      expect(component.showStateFilter).toBeFalse();
      fixture.detectChanges();
      const text: string = fixture.nativeElement.textContent;
      expect(text).toContain('Balianta PHC camp');
      expect(text).toContain('Nov 2026');
      expect(text).toContain('185');
    });

    it('narrows National by state, district and block', () => {
      open('consumption-report', 'National');
      expect(api.getStatesByCountry).toHaveBeenCalledWith(1);
      component.selectConsumptionState(5);
      expect(api.getDistricts).toHaveBeenCalledWith(5);
      component.selectConsumptionDistrict(61);
      expect(api.getBlocks).toHaveBeenCalledWith(61);
      component.consumptionBlock = 301;
      component.consumptionItemClass = 'Medicines';
      component.applyConsumptionFilter();
      expect(api.getConsumptionReport.calls.mostRecent().args[0]).toEqual(
        jasmine.objectContaining({
          stateID: 5,
          districtID: 61,
          blockID: 301,
          itemClass: 'Medicines',
        }),
      );
    });

    it('lets a Block / TU pick one of its camps', () => {
      open('consumption-report', 'Block/TU');
      expect(component.campOptions).toEqual([
        { value: 33, label: 'Balianta PHC camp' },
      ]);
      component.consumptionCamp = 33;
      component.applyConsumptionFilter();
      expect(api.getConsumptionReport.calls.mostRecent().args[0].campID).toBe(
        33,
      );
    });

    it('rejects a From Date after the To Date', () => {
      open('consumption-report', 'State');
      api.getConsumptionReport.calls.reset();
      component.consumptionFrom = new Date(2026, 11, 5);
      component.consumptionTo = new Date(2026, 11, 1);
      component.applyConsumptionFilter();
      expect(api.getConsumptionReport).not.toHaveBeenCalled();
    });
  });

  describe('Stock Availability (L5, L6)', () => {
    it('adds up batches per item and flags near expiry', () => {
      open('stock-availability', 'National');
      expect(api.getItemsByClass).toHaveBeenCalledWith('Consumables', true);
      expect(component.stockRows.map((row) => row.label)).toEqual([
        'Cotton · Nos',
        'Mask · Nos',
      ]);
      const cotton = component.stockRows[0];
      expect(cotton.availableQty).toBe(150);
      expect(cotton.nearExpiryQty).toBe(50);
      expect(cotton.earliestExpiry).toBe('2027-02-01');
      expect(cotton.value).toBe(200);
      expect(component.totalQuantity).toBe(190);
      expect(component.nearExpiryBatchCount).toBe(2);
      expect(component.stockValue).toBe(280);
      expect(component.sentInTransit).toBe(2);
      expect(component.incomingInTransit).toBeNull();
    });

    it('hides value from roles that cannot see prices', () => {
      open('stock-availability', 'District', false);
      expect(component.stockValue).toBeNull();
      expect(component.stockRows[0].value).toBeNull();
      expect(component.incomingInTransit).toBe(1);
    });

    it('filters by search and near expiry, and reloads on item class', () => {
      open('stock-availability', 'State');
      component.search = 'mas';
      expect(component.visibleStockRows.map((row) => row.itemID)).toEqual([45]);
      component.search = '';
      component.nearExpiryOnly = true;
      expect(component.visibleStockRows.length).toBe(2);
      component.setItemClass('Medicines');
      expect(api.getItemsByClass).toHaveBeenCalledWith('Medicines', true);
    });

    it('keeps the other items when one batch call fails', () => {
      api.getItemBatches.and.callFake((itemID: number) =>
        itemID === 45 ? throwError(() => new Error('down')) : ok([]),
      );
      open('stock-availability', 'Block/TU');
      expect(component.stockRows.length).toBe(2);
      expect(component.hasStoresBelow).toBeFalse();
    });
  });
});
