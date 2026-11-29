import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import type { ChartDataset, ChartType } from 'chart.js';
import type {
  InventoryAbcClass,
  InventoryItem,
  InventoryItemInput,
  InventoryMovementInput,
  InventoryMovementType,
} from '../../../../core/models/inventory.model';
import { AdminApiService } from '../../../../core/services/admin-api.service';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { AdminChart } from '../../../../shared/admin-chart/admin-chart';

type InventoryView = 'visual' | 'matrix' | 'reorder';
type InventoryFilter = 'all' | 'critical' | 'reorder' | 'healthy';
type InventoryModal = 'item' | 'movement' | 'supplier' | 'location' | null;
type InventoryChart = {
  type: ChartType;
  labels: string[];
  datasets: ChartDataset<ChartType, number[]>[];
};
interface InventoryAnalytics {
  abc: InventoryChart;
  oem: InventoryChart;
  usage: InventoryChart;
  forecast: InventoryChart;
  aging: InventoryChart;
  weekly: InventoryChart;
}

const DAY_MS = 86_400_000;
const CURRENCY = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === ',' && !quoted) {
      row.push(field.trim());
      field = '';
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error('The CSV file contains an unclosed quoted field.');
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

@Component({
  selector: 'app-inventory-page',
  imports: [CommonModule, FormsModule, AdminChart],
  templateUrl: './inventory-page.html',
  styleUrl: './inventory-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryPage {
  readonly ops = inject(OperationsService);
  readonly auth = inject(AuthService);
  private readonly api = inject(AdminApiService);
  readonly view = signal<InventoryView>('visual');
  readonly search = signal('');
  readonly filter = signal<InventoryFilter>('all');
  readonly modal = signal<InventoryModal>(null);
  readonly editingItemId = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly actionMessage = signal<string | null>(null);
  readonly busy = signal(false);
  readonly selectedItem = signal<InventoryItem | null>(null);
  readonly itemDraft: InventoryItemInput = this.emptyItemDraft();
  readonly movementDraft: InventoryMovementInput = {
    skuId: '',
    transactionType: 'GRN_IN',
    quantity: 1,
    reason: '',
  };
  readonly supplierDraft = {
    name: '',
    gstin: '',
    city: '',
    contactPhone: '',
    contactEmail: '',
    leadTimeDays: 0,
    creditDays: 0,
  };
  readonly locationDraft: {
    type: 'MAIN_PLANT' | 'REPAIR_BENCH' | 'VAN';
    siteName: string;
    custodianUserId: string;
  } = {
    type: 'MAIN_PLANT',
    siteName: '',
    custodianUserId: '',
  };
  serialNumbersDraft = '';

  readonly visibleItems = computed(() => {
    const items = this.ops.inventory;
    const search = this.search().trim().toLocaleLowerCase();
    const filter = this.filter();
    return items.filter((item) => {
      const matchesSearch = !search || [
        item.skuCode,
        item.name,
        item.category,
        item.oemMake,
        item.supplier,
        item.locationName,
      ].some((value) => value?.toLocaleLowerCase().includes(search));
      const available = item.availableToIssue;
      const matchesFilter = filter === 'all' ||
        (filter === 'critical' && available <= 0) ||
        (filter === 'reorder' && available > 0 && available <= item.minReorderLevel) ||
        (filter === 'healthy' && available > item.minReorderLevel);
      return matchesSearch && matchesFilter;
    });
  });

  readonly reorderItems = computed(() =>
    this.ops.inventory.filter((item) => item.availableToIssue <= item.minReorderLevel),
  );
  readonly healthyItems = computed(() =>
    this.ops.inventory.filter((item) => item.availableToIssue > item.minReorderLevel),
  );
  readonly orderedItems = computed(() =>
    this.reorderItems().filter((item) => this.hasPendingPurchaseOrder(item)),
  );
  readonly needsOrderItems = computed(() =>
    this.reorderItems().filter((item) => !this.hasPendingPurchaseOrder(item)),
  );
  readonly criticalItems = computed(() =>
    this.ops.inventory.filter((item) => item.availableToIssue <= 0),
  );
  readonly totalUnits = computed(() =>
    this.ops.inventory.reduce((sum, item) => sum + item.quantityAvailable, 0),
  );
  readonly reservedUnits = computed(() =>
    this.ops.inventory.reduce((sum, item) => sum + item.quantityReserved, 0),
  );
  readonly inventoryValue = computed(() => {
    if (!this.ops.inventoryDashboard()?.canViewCosts) return null;
    return this.ops.inventory.reduce(
      (sum, item) => sum + item.quantityAvailable * (item.purchaseCost ?? 0),
      0,
    );
  });
  readonly analytics = computed(() => this.buildAnalytics());

  formatCurrency(value: number | null): string {
    return value === null ? 'Restricted' : CURRENCY.format(value);
  }

  stockClass(item: InventoryItem): string {
    if (item.availableToIssue <= 0) return 'bad';
    if (item.availableToIssue <= item.minReorderLevel) return 'warn';
    return 'ok';
  }

  hasPendingPurchaseOrder(item: InventoryItem): boolean {
    const movements = this.ops.inventoryDashboard()?.movements ?? [];
    const latestOrder = movements.find((movement) =>
      movement.skuId === item.id && movement.transactionType === 'PO_ORDERED',
    );
    if (!latestOrder) return false;
    const latestReceipt = movements.find((movement) =>
      movement.skuId === item.id && ['GRN_IN', 'RETURN'].includes(movement.transactionType),
    );
    return !latestReceipt || new Date(latestOrder.createdAt) > new Date(latestReceipt.createdAt);
  }

  openNewItem(): void {
    this.editingItemId.set(null);
    this.copyDraft(this.emptyItemDraft());
    this.serialNumbersDraft = '';
    this.openModal('item');
  }

  editItem(item: InventoryItem): void {
    const draft: InventoryItemInput = {
      skuCode: item.skuCode,
      barcodeQr: item.barcodeQr,
      itemName: item.itemName,
      oemMake: item.oemMake,
      category: item.category,
      abcClass: item.abcClass,
      hsnCode: item.hsnCode,
      gstPct: item.gstPct,
      minReorderLevel: item.minReorderLevel,
      purchaseCost: item.purchaseCost,
      sellingPrice: item.sellingPrice,
      rackBinLoc: item.rackBinLoc,
      serialNumbers: item.serialNumbers,
      warrantyUntil: item.warrantyUntil,
      supplierId: item.supplierId,
      locationId: item.locationId,
    };
    this.editingItemId.set(item.id);
    this.copyDraft(draft);
    this.serialNumbersDraft = item.serialNumbers.join(', ');
    this.openModal('item');
  }

  openMovement(item: InventoryItem, transactionType: InventoryMovementType): void {
    this.selectedItem.set(item);
    this.serialNumbersDraft = '';
    this.movementDraft.skuId = item.id;
    this.movementDraft.transactionType = transactionType;
    this.movementDraft.quantity = transactionType === 'PO_ORDERED' ? 0 : 1;
    this.movementDraft.reason = '';
    this.movementDraft.referenceId = '';
    this.movementDraft.moduleType = '';
    this.movementDraft.partnerId = '';
    this.movementDraft.isAmcFree = false;
    this.movementDraft.serialNumbers = [];
    this.openModal('movement');
  }

  setMovementType(value: InventoryMovementType): void {
    this.movementDraft.transactionType = value;
    this.movementDraft.quantity = value === 'PO_ORDERED' ? 0 : 1;
  }

  async saveItem(): Promise<void> {
    this.clearMessages();
    this.busy.set(true);
    try {
      this.itemDraft.serialNumbers = this.serialNumbersDraft
        .split(/[;,]/)
        .map((serial) => serial.trim())
        .filter(Boolean);
      const editingId = this.editingItemId();
      if (editingId) {
        const { quantityAvailable: _quantityAvailable, ...changes } = this.itemDraft;
        await this.api.updateInventoryItem(editingId, changes);
      } else {
        await this.api.createInventoryItem(this.itemDraft);
      }
      await this.refreshAfterWrite('Inventory item saved.');
    } catch (error) {
      this.showError(error, 'The inventory item could not be saved.');
    } finally {
      this.busy.set(false);
    }
  }

  async archiveItem(item: InventoryItem): Promise<void> {
    if (!this.auth.canAccess('inventory', 'delete')) return;
    if (!window.confirm(`Archive ${item.skuCode}? Its stock must be zero and movement history will remain.`)) return;
    this.clearMessages();
    this.busy.set(true);
    try {
      await this.api.archiveInventoryItem(item.id);
      await this.refreshAfterWrite('Inventory item archived.');
    } catch (error) {
      this.showError(error, 'The inventory item could not be archived.');
    } finally {
      this.busy.set(false);
    }
  }

  async saveMovement(): Promise<void> {
    const item = this.selectedItem();
    if (!item) return;
    this.clearMessages();
    this.movementDraft.serialNumbers = this.serialNumbersDraft
      .split(/[;,]/)
      .map((serial) => serial.trim())
      .filter(Boolean);
    this.busy.set(true);
    try {
      await this.api.createInventoryMovement(this.movementDraft);
      await this.refreshAfterWrite('Stock movement recorded.');
    } catch (error) {
      this.showError(error, 'The stock movement could not be recorded.');
    } finally {
      this.busy.set(false);
    }
  }

  async saveSupplier(): Promise<void> {
    this.clearMessages();
    this.busy.set(true);
    try {
      await this.api.createInventorySupplier({
        ...this.supplierDraft,
        gstin: this.supplierDraft.gstin || undefined,
        city: this.supplierDraft.city || undefined,
        contactPhone: this.supplierDraft.contactPhone || undefined,
        contactEmail: this.supplierDraft.contactEmail || undefined,
      });
      await this.refreshAfterWrite('Supplier saved.');
    } catch (error) {
      this.showError(error, 'The supplier could not be saved.');
    } finally {
      this.busy.set(false);
    }
  }

  async saveLocation(): Promise<void> {
    this.clearMessages();
    this.busy.set(true);
    try {
      await this.api.createInventoryLocation({
        ...this.locationDraft,
        custodianUserId: this.locationDraft.custodianUserId || undefined,
      });
      await this.refreshAfterWrite('Warehouse location saved.');
    } catch (error) {
      this.showError(error, 'The warehouse location could not be saved.');
    } finally {
      this.busy.set(false);
    }
  }

  async importCsv(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.clearMessages();
    if (file.size > 2_000_000) {
      this.actionError.set('CSV files must be 2 MB or smaller.');
      input.value = '';
      return;
    }
    this.busy.set(true);
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) throw new Error('The CSV must include a header and at least one item.');
      const headers = rows[0].map((header) => header.trim());
      headers[0] = headers[0].replace(/^\uFEFF/, '');
      const requiredHeaders = ['skuCode', 'itemName', 'category'];
      if (requiredHeaders.some((header) => !headers.includes(header))) {
        throw new Error(`CSV headers must include ${requiredHeaders.join(', ')}.`);
      }
      if (rows.length - 1 > 500) throw new Error('Import no more than 500 inventory rows at a time.');
      const items = rows.slice(1).map((row, rowIndex) => {
        const values = Object.fromEntries(headers.map((header, index) => [header, row[index] ?? '']));
        const item: InventoryItemInput = {
          skuCode: values['skuCode'],
          itemName: values['itemName'],
          category: values['category'],
        };
        const textFields = [
          'barcodeQr', 'oemMake', 'abcClass', 'hsnCode', 'rackBinLoc',
          'warrantyUntil', 'supplierId', 'locationId',
        ] as const;
        for (const field of textFields) {
          if (values[field]) Object.assign(item, { [field]: values[field] });
        }
        const numericFields = [
          'gstPct', 'quantityAvailable', 'minReorderLevel', 'purchaseCost', 'sellingPrice',
        ] as const;
        for (const field of numericFields) {
          if (!values[field]) continue;
          const value = Number(values[field]);
          if (!Number.isFinite(value)) throw new Error(`Invalid ${field} on CSV row ${rowIndex + 2}.`);
          Object.assign(item, { [field]: value });
        }
        if (values['serialNumbers']) {
          item.serialNumbers = values['serialNumbers'].split(/[;]/).map((value: string) => value.trim()).filter(Boolean);
        }
        if (item.abcClass && !['A', 'B', 'C'].includes(item.abcClass)) {
          throw new Error(`Invalid ABC class on CSV row ${rowIndex + 2}.`);
        }
        return item;
      });
      const imported = await this.api.importInventoryItems(items);
      await this.refreshAfterWrite(`${imported.length} inventory records imported.`);
    } catch (error) {
      this.showError(error, 'The CSV import could not be completed.');
    } finally {
      this.busy.set(false);
      input.value = '';
    }
  }

  closeModal(): void {
    if (this.busy()) return;
    this.modal.set(null);
    this.actionError.set(null);
  }

  private async refreshAfterWrite(message: string): Promise<void> {
    if (!(await this.ops.refreshInventory())) {
      throw new Error('The change was saved, but inventory could not be refreshed. Reload the page to see the latest records.');
    }
    this.modal.set(null);
    this.actionMessage.set(message);
  }

  private openModal(modal: Exclude<InventoryModal, null>): void {
    this.clearMessages();
    this.modal.set(modal);
  }

  private clearMessages(): void {
    this.actionError.set(null);
    this.actionMessage.set(null);
  }

  private showError(error: unknown, fallback: string): void {
    const serverMessage = error instanceof HttpErrorResponse && typeof error.error?.message === 'string'
      ? error.error.message
      : error instanceof Error ? error.message : fallback;
    this.actionError.set(serverMessage || fallback);
  }

  private copyDraft(draft: InventoryItemInput): void {
    Object.assign(this.itemDraft, { ...this.emptyItemDraft(), ...draft });
  }

  private emptyItemDraft(): InventoryItemInput {
    return {
      skuCode: '',
      itemName: '',
      category: '',
      abcClass: 'C',
      gstPct: 0,
      quantityAvailable: 0,
      minReorderLevel: 0,
      serialNumbers: [],
    };
  }

  private buildAnalytics(): InventoryAnalytics {
    const data = this.ops.inventoryDashboard();
    const items = data?.items ?? [];
    const movements = data?.movements ?? [];
    const canViewCosts = data?.canViewCosts ?? false;
    const valueOf = (item: InventoryItem) =>
      canViewCosts ? item.quantityAvailable * (item.purchaseCost ?? 0) : item.quantityAvailable;
    const byClass: InventoryAbcClass[] = ['A', 'B', 'C'];
    const byOem = new Map<string, number>();
    for (const item of items) {
      const label = item.oemMake?.trim() || 'Unspecified OEM';
      byOem.set(label, (byOem.get(label) ?? 0) + item.quantityAvailable);
    }
    const moduleUse = new Map<string, number>();
    for (const movement of movements) {
      if (movement.quantityDelta >= 0) continue;
      const label = movement.moduleType || movement.transactionType;
      moduleUse.set(label, (moduleUse.get(label) ?? 0) + Math.abs(movement.quantityDelta));
    }

    const now = new Date();
    const since = now.getTime() - 30 * DAY_MS;
    const recentOutbound = movements
      .filter((movement) =>
        movement.quantityDelta < 0 && new Date(movement.createdAt).getTime() >= since,
      )
      .reduce((sum, movement) => sum + Math.abs(movement.quantityDelta), 0);
    const dailyBurn = recentOutbound / 30;
    const forecastDays = [0, 5, 10, 15, 20, 25, 30];
    const stockAtStart = items.reduce((sum, item) => sum + item.quantityAvailable, 0);
    const forecast: InventoryChart = {
      type: 'line',
      labels: forecastDays.map((days) => days === 0 ? 'Today' : `+${days} days`),
      datasets: [{
        label: 'Projected units on hand',
        data: forecastDays.map((days) => Math.max(0, stockAtStart - dailyBurn * days)),
        borderColor: '#6157d9',
        backgroundColor: 'rgba(97, 87, 217, .12)',
        fill: true,
        tension: 0.3,
      }],
    };

    const ageLabels = ['0-30 days', '31-60 days', '61-90 days', '90+ days'];
    const ageTotals = [0, 0, 0, 0];
    for (const item of items) {
      const age = Math.max(0, Math.floor((now.getTime() - new Date(item.createdAt).getTime()) / DAY_MS));
      const bucket = age <= 30 ? 0 : age <= 60 ? 1 : age <= 90 ? 2 : 3;
      ageTotals[bucket] += valueOf(item);
    }

    const weekStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const mondayOffset = (new Date(weekStart).getUTCDay() + 6) % 7;
    const thisMonday = weekStart - mondayOffset * DAY_MS;
    const weekLabels = Array.from({ length: 8 }, (_, index) => {
      const week = new Date(thisMonday - (7 - index) * 7 * DAY_MS);
      return week.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });
    });
    const inbound = Array(8).fill(0) as number[];
    const outbound = Array(8).fill(0) as number[];
    for (const movement of movements) {
      const date = new Date(movement.createdAt).getTime();
      const index = Math.floor((date - thisMonday) / (7 * DAY_MS)) + 7;
      if (index < 0 || index > 7) continue;
      if (movement.quantityDelta > 0) inbound[index] += movement.quantityDelta;
      if (movement.quantityDelta < 0) outbound[index] += Math.abs(movement.quantityDelta);
    }

    const chart = (
      type: ChartType,
      labels: string[],
      datasets: ChartDataset<ChartType, number[]>[],
    ): InventoryChart => ({ type, labels, datasets });

    return {
      abc: chart('doughnut', [...byClass], [{
        label: canViewCosts ? 'Stock value' : 'Units in stock',
        data: byClass.map((abcClass) => items
          .filter((item) => item.abcClass === abcClass)
          .reduce((sum, item) => sum + valueOf(item), 0)),
        backgroundColor: ['#6157d9', '#1d9a8a', '#f0a238'],
        borderWidth: 0,
      }]),
      oem: chart('bar', [...byOem.keys()], [{
        label: 'Units on hand',
        data: [...byOem.values()],
        backgroundColor: '#1d9a8a',
        borderRadius: 5,
      }]),
      usage: chart('bar', [...moduleUse.keys()], [{
        label: 'Units issued',
        data: [...moduleUse.values()],
        backgroundColor: '#f0a238',
        borderRadius: 5,
      }]),
      forecast,
      aging: chart('doughnut', ageLabels, [{
        label: canViewCosts ? 'Capital value' : 'Units in stock',
        data: ageTotals,
        backgroundColor: ['#6157d9', '#1d9a8a', '#f0a238', '#dd5c73'],
        borderWidth: 0,
      }]),
      weekly: chart('bar', weekLabels, [
        { label: 'Inward', data: inbound, backgroundColor: '#1d9a8a', borderRadius: 4 },
        { label: 'Issued', data: outbound, backgroundColor: '#dd5c73', borderRadius: 4 },
      ]),
    };
  }
}
