export type InventoryAbcClass = 'A' | 'B' | 'C';
export type InventoryMovementType =
  | 'GRN_IN'
  | 'JOB_OUT'
  | 'PRJ_HOLD'
  | 'HOLD_RELEASE'
  | 'PRJ_OUT'
  | 'REPAIR_OUT'
  | 'VAN_OUT'
  | 'RETURN'
  | 'ADJUSTMENT_IN'
  | 'ADJUSTMENT_OUT'
  | 'VAN_TRANSFER'
  | 'PO_ORDERED';

export interface InventoryItem {
  id: string;
  sku: string;
  skuCode: string;
  barcodeQr: string | null;
  name: string;
  itemName: string;
  oemMake: string | null;
  category: string;
  abcClass: InventoryAbcClass;
  hsnCode: string | null;
  gstPct: number;
  stock: number;
  quantityAvailable: number;
  quantityReserved: number;
  availableToIssue: number;
  low: number;
  minReorderLevel: number;
  purchaseCost: number | null;
  sellingPrice: number | null;
  isSerialTracked: boolean;
  rackBinLoc: string | null;
  serialNumbers: string[];
  reservedSerialNumbers: string[];
  warrantyUntil: string | null;
  supplierId: string | null;
  supplier: string | null;
  locationId: string | null;
  locationName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InventorySupplier {
  id: string;
  name: string;
  gstin: string | null;
  city: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  leadTimeDays: number;
  creditDays: number;
}

export interface InventoryLocation {
  id: string;
  type: 'MAIN_PLANT' | 'REPAIR_BENCH' | 'VAN';
  custodianUserId: string | null;
  siteName: string;
}

export interface InventoryMovement {
  id: string;
  transactionType: InventoryMovementType;
  skuId: string;
  skuCode: string;
  itemName: string;
  serialNumbers: string[];
  quantityDelta: number;
  reservedDelta: number;
  balanceAfter: number;
  reservedAfter: number;
  referenceId: string | null;
  moduleType: string | null;
  partnerId: string | null;
  isAmcFree: boolean;
  actorEmail: string | null;
  reason: string | null;
  createdAt: string;
}

export interface InventoryDashboardData {
  items: InventoryItem[];
  suppliers: InventorySupplier[];
  locations: InventoryLocation[];
  movements: InventoryMovement[];
  canViewCosts: boolean;
  sourceStatus: 'connected';
}

export interface InventoryItemInput {
  skuCode: string;
  barcodeQr?: string | null;
  itemName: string;
  oemMake?: string | null;
  category: string;
  abcClass?: InventoryAbcClass;
  hsnCode?: string | null;
  gstPct?: number;
  quantityAvailable?: number;
  minReorderLevel?: number;
  purchaseCost?: number | null;
  sellingPrice?: number | null;
  rackBinLoc?: string | null;
  serialNumbers?: string[];
  warrantyUntil?: string | null;
  supplierId?: string | null;
  locationId?: string | null;
}

export interface InventoryMovementInput {
  skuId: string;
  transactionType: InventoryMovementType;
  quantity: number;
  referenceId?: string | null;
  moduleType?: string | null;
  partnerId?: string | null;
  isAmcFree?: boolean;
  reason: string;
  serialNumbers?: string[];
}
