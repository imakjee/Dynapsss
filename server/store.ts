import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

export interface UserRecord {
  userId: string;
  username: string;
  fullName: string;
  email: string;
  passwordHash: string;
  isActive: boolean;
  isFranchiseUser: boolean;
  domainId?: string;
  roleIds: string[];
  storeIds: string[];
  sections: string[];
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  createdAt: string;
}

export interface ResourceRecord {
  id: number;
  name: string;
  parentID: number | null;
  link?: string;
  type?: string;
  position: number;
}

export interface RoleRecord {
  roleId: string;
  roleName: string;
  description: string;
}

export interface RolePermissionRecord {
  roleId: string;
  resourceId: number;
  allowedPermissions: string[];
}

export interface StoreRecord {
  storeId: string;
  storeName: string;
  warehouseID: string;
  siteId: string;
  city: string;
  isActive: boolean;
}

export interface ProductRecord {
  rowID: number;
  item: string;
  itemName: string;
  barcode: string;
  department: string;
  section: string;
  category: string;
  subCategory: string;
  vendorGroup: string;
  vendorID: string;
  vendor: string;
  origin: string;
  source: string;
  role: string;
  brand: string;
  uom: string;
  itemGroup: string;
  modelGroup: string;
  itemType: string;
  cost: number;
  price: number;
  discountPrice: number;
  discountName: string;
  offerID: string;
  quantity: number;
  warehouse: string;
}

export interface DbState {
  adminClaimed: boolean;
  users: UserRecord[];
  roles: RoleRecord[];
  permissionsList: { id: number; name: string }[];
  resources: ResourceRecord[];
  rolePermissions: RolePermissionRecord[];
  roleJournalNames: Record<string, string[]>;
  stores: StoreRecord[];
  products: ProductRecord[];
  itemRequests: any[];
  inventoryAudits: any[];
  transferOrders: any[];
  toCreations: any[];
  purchaseOrders: any[];
  salesOrders: any[];
  movementJournals: any[];
  transferJournals: any[];
  customerRepairs: any[];
  fbrInvoices: any[];
  fbrUoms: any[];
  fbrSaleTypes: any[];
  fbrConfigurations: any[];
  domains: any[];
  d365Configs: any[];
  devices: any[];
  deviceMenus: any[];
  pdtUsers: any[];
  jobConfigs: any[];
  syncLogs: any[];
  errorLogs: any[];
  globalSettings: Record<string, any>;
  demandTypes: any[];
  geofences: any[];
  returnActions: any[];
  printers: any[];
  agents: any[];
  favorites: Record<string, { itemKey: string; itemType: string }[]>;
  gridPreferences: Record<string, string>;
}

const DEFAULT_RESOURCES: ResourceRecord[] = [
  { id: 1, name: 'Product Management', parentID: null, position: 1 },
  { id: 2, name: 'Request Product', parentID: 1, link: '/request-product', position: 1 },
  { id: 3, name: 'Approve Product', parentID: 1, link: '/approve-product', position: 2 },
  { id: 4, name: 'Import Product', parentID: 1, link: '/import-product', position: 3 },
  { id: 5, name: 'Price Change', parentID: 1, link: '/Price-Change', position: 4 },

  { id: 10, name: 'Inventory & Stock', parentID: null, position: 2 },
  { id: 11, name: 'Item Search', parentID: 10, link: '/item-search', position: 1 },
  { id: 12, name: 'OnHandInventory', parentID: 10, link: '/item-search/on-hand', type: 'OnHandInventory', position: 2 },
  { id: 13, name: 'Transactions', parentID: 10, link: '/item-search/transactions', type: 'Transactions', position: 3 },
  { id: 14, name: 'Inventory Audit', parentID: 10, link: '/inventory-audit', type: 'AuditList', position: 4 },
  { id: 15, name: 'Barcode Printing', parentID: 10, link: '/barcode-printing', position: 5 },
  { id: 16, name: 'Cost Column', parentID: 10, type: 'CostColumn', position: 6 },
  { id: 17, name: 'Price Column', parentID: 10, type: 'PriceColumn', position: 7 },
  { id: 18, name: 'Item Movement', parentID: 10, type: 'ItemMovement', position: 8 },
  { id: 19, name: 'Inventory Audit Import', parentID: 10, type: 'Inventory Audit Import', position: 9 },

  { id: 20, name: 'Orders & Transfers', parentID: null, position: 3 },
  { id: 21, name: 'Transfer Order Creation', parentID: 20, link: '/transfer-order-creation', position: 1 },
  { id: 22, name: 'Delete', parentID: 21, type: 'Action', position: 1 },
  { id: 23, name: 'Ship transfer order', parentID: 21, type: 'Action', position: 2 },
  { id: 24, name: 'Receive transfer order', parentID: 21, type: 'Action', position: 3 },
  { id: 25, name: 'Transfer Order Receiving', parentID: 20, link: '/transfer-order-history', position: 2 },
  { id: 26, name: 'TransferOrder', parentID: 20, link: '/TransferOrder', position: 3 },
  { id: 27, name: 'Transferflow History', parentID: 20, link: '/transferflow-history', position: 4 },
  { id: 28, name: 'Purchase Order Receiving', parentID: 20, link: '/purchase-order', position: 5 },
  { id: 29, name: 'All purchase orders', parentID: 20, link: '/purchase-order-list', position: 6 },
  { id: 30, name: 'All Sale Orders', parentID: 20, link: '/sales-order-list', position: 7 },
  { id: 31, name: 'Adjustment Report', parentID: 20, link: '/adjustment-report', position: 8 },

  { id: 40, name: 'Journals', parentID: null, position: 4 },
  { id: 41, name: 'Movement Journal', parentID: 40, link: '/movement-journal', position: 1 },
  { id: 42, name: 'Transfer Journal', parentID: 40, link: '/transfer-journal', position: 2 },

  { id: 50, name: 'FBR & Invoicing', parentID: null, position: 5 },
  { id: 51, name: 'Invoice List', parentID: 50, link: '/invoice-list', position: 1 },
  { id: 52, name: 'FBR UOM', parentID: 50, link: '/fbr-uom', position: 2 },
  { id: 53, name: 'FBR SaleType', parentID: 50, link: '/fbr-sale-type', position: 3 },
  { id: 54, name: 'Invoice Configuration', parentID: 50, link: '/sale-configuration-list', position: 4 },

  { id: 60, name: 'Customer Repair', parentID: null, position: 6 },
  { id: 61, name: 'Customer Item Repair Details', parentID: 60, link: '/customer-item-repair-details', position: 1 },
  { id: 62, name: 'Remarks History', parentID: 60, link: '/remarks-history', position: 2 },

  { id: 70, name: 'Reports', parentID: null, position: 7 },
  { id: 71, name: 'Credit Sale Receipt Summary', parentID: 70, link: '/credit-sale-receipt-summary', position: 1 },
  { id: 72, name: 'Customer Balance List', parentID: 70, link: '/customer-balance-list', position: 2 },
  { id: 73, name: 'Credit Sale Report', parentID: 70, link: '/credit-sale-report', position: 3 },
  { id: 74, name: 'Shift Report', parentID: 70, link: '/shift-report', position: 4 },
  { id: 75, name: 'Store Transaction', parentID: 70, link: '/store-transaction', position: 5 },
  { id: 76, name: 'Item History', parentID: 70, link: '/item-history', position: 6 },
  { id: 77, name: 'Customer Account Statement', parentID: 70, link: '/customer-account-Statement', position: 7 },

  { id: 90, name: 'Admin', parentID: null, link: '/admin', position: 8 },
];

function createDefaultDb(): DbState {
  const allPerms = ['View', 'Create', 'Edit', 'Delete', 'Full Access'];
  const roleAdminId = 'role-admin';
  const roleManagerId = 'role-manager';
  const roleOperatorId = 'role-operator';

  const stores: StoreRecord[] = [
    { storeId: 'STR-001', storeName: 'Flagship Atrium Store', warehouseID: 'WH-ATRI', siteId: 'SITE-01', city: 'Karachi', isActive: true },
    { storeId: 'STR-002', storeName: 'Central Warehouse Hub', warehouseID: 'WH-CENT', siteId: 'SITE-01', city: 'Karachi', isActive: true },
    { storeId: 'STR-003', storeName: 'Gulberg Retail Outlet', warehouseID: 'WH-GULB', siteId: 'SITE-02', city: 'Lahore', isActive: true },
    { storeId: 'STR-004', storeName: 'Blue Area Express', warehouseID: 'WH-ISBD', siteId: 'SITE-03', city: 'Islamabad', isActive: true },
  ];

  const products: ProductRecord[] = [
    {
      rowID: 1,
      item: 'AFP-000051774',
      itemName: 'BED IR JF96 BASIC',
      barcode: '8964001517741',
      department: 'FASHION',
      section: 'HOME TEXTILE',
      category: 'BED',
      subCategory: 'SHEETS',
      vendorGroup: 'LOCAL',
      vendorID: 'VND-1001',
      vendor: 'Al-Karam Textiles',
      origin: 'Pakistan',
      source: 'Local',
      role: 'Standard',
      brand: 'DynoHome',
      uom: 'PCS',
      itemGroup: 'FG',
      modelGroup: 'FIFO',
      itemType: 'Item',
      cost: 2450,
      price: 3890,
      discountPrice: 3490,
      discountName: 'Seasonal Bed Linen',
      offerID: 'OFF-101',
      quantity: 145,
      warehouse: 'WH-ATRI',
    },
    {
      rowID: 2,
      item: 'GRO-000088102',
      itemName: 'BASMATI RICE SUPER KERNEL 5KG',
      barcode: '8964008810205',
      department: 'GROCERY',
      section: 'STAPLES',
      category: 'GRAINS',
      subCategory: 'RICE',
      vendorGroup: 'FMCG',
      vendorID: 'VND-1002',
      vendor: 'Matco Foods',
      origin: 'Pakistan',
      source: 'Local',
      role: 'Fast Moving',
      brand: 'Falak',
      uom: 'BAG',
      itemGroup: 'GRO-FG',
      modelGroup: 'FEFO',
      itemType: 'Item',
      cost: 1620,
      price: 2150,
      discountPrice: 1990,
      discountName: 'Monthly Ration Deal',
      offerID: 'OFF-204',
      quantity: 420,
      warehouse: 'WH-CENT',
    },
    {
      rowID: 3,
      item: 'BEV-000033419',
      itemName: 'MINERAL WATER 1.5L PACK OF 6',
      barcode: '8964003341906',
      department: 'BEVERAGES',
      section: 'HYDRATION',
      category: 'WATER',
      subCategory: 'STILL',
      vendorGroup: 'FMCG',
      vendorID: 'VND-1003',
      vendor: 'Nestle Pakistan',
      origin: 'Pakistan',
      source: 'Local',
      role: 'Fast Moving',
      brand: 'PureLife',
      uom: 'BOX',
      itemGroup: 'BEV-FG',
      modelGroup: 'FEFO',
      itemType: 'Item',
      cost: 410,
      price: 540,
      discountPrice: 540,
      discountName: '',
      offerID: '',
      quantity: 860,
      warehouse: 'WH-ATRI',
    },
    {
      rowID: 4,
      item: 'ELC-000019200',
      itemName: 'WIRELESS BARCODE SCANNER 2D',
      barcode: '8964001920012',
      department: 'ELECTRONICS',
      section: 'POS HARDWARE',
      category: 'SCANNERS',
      subCategory: 'HANDHELD',
      vendorGroup: 'IMPORT',
      vendorID: 'VND-2001',
      vendor: 'Zebra Distribution',
      origin: 'China',
      source: 'Imported',
      role: 'Asset',
      brand: 'Zebra',
      uom: 'PCS',
      itemGroup: 'HW',
      modelGroup: 'WA',
      itemType: 'Item',
      cost: 14500,
      price: 19800,
      discountPrice: 19800,
      discountName: '',
      offerID: '',
      quantity: 28,
      warehouse: 'WH-CENT',
    },
    {
      rowID: 5,
      item: 'DAI-000044110',
      itemName: 'FULL CREAM UHT MILK 1L',
      barcode: '8964004411001',
      department: 'DAIRY',
      section: 'CHILLED & UHT',
      category: 'MILK',
      subCategory: 'UHT',
      vendorGroup: 'FMCG',
      vendorID: 'VND-1004',
      vendor: 'FrieslandCampina',
      origin: 'Pakistan',
      source: 'Local',
      role: 'Fast Moving',
      brand: 'Olpers',
      uom: 'PCS',
      itemGroup: 'DAI-FG',
      modelGroup: 'FEFO',
      itemType: 'Item',
      cost: 295,
      price: 350,
      discountPrice: 335,
      discountName: 'Dairy Saver',
      offerID: 'OFF-305',
      quantity: 640,
      warehouse: 'WH-GULB',
    },
  ];

  return {
    adminClaimed: false,
    users: [],
    roles: [
      { roleId: roleAdminId, roleName: 'Admin', description: 'Full system administration and operational access' },
      { roleId: roleManagerId, roleName: 'Store Manager', description: 'Manage store transfers, audits, and purchase orders' },
      { roleId: roleOperatorId, roleName: 'Warehouse Operator', description: 'Handle barcode scanning, receiving, and stock lookup' },
    ],
    permissionsList: [
      { id: 1, name: 'View' },
      { id: 2, name: 'Create' },
      { id: 3, name: 'Edit' },
      { id: 4, name: 'Delete' },
      { id: 5, name: 'Full Access' },
    ],
    resources: DEFAULT_RESOURCES,
    rolePermissions: DEFAULT_RESOURCES.map((res) => ({
      roleId: roleAdminId,
      resourceId: res.id,
      allowedPermissions: [...allPerms],
    })),
    roleJournalNames: {
      [roleAdminId]: ['MOV-ADJ', 'MOV-DMG', 'TRN-WH'],
    },
    stores,
    products,
    itemRequests: [
      {
        id: 'REQ-1001',
        itemId: 'GRO-000099001',
        itemName: 'ORGANIC OLIVE OIL 500ML',
        searchName: 'ORGANIC OLIVE OIL 500ML',
        department: 'GROCERY',
        section: 'COOKING',
        category: 'OILS',
        subCategory: 'OLIVE',
        brand: 'Borgess',
        uom: 'PCS',
        cost: 1850,
        price: 2490,
        status: 'Submitted',
        isNew: false,
        isCreated: false,
        isSubmitted: true,
        isCanceled: false,
        createdBy: 'admin',
        createdDate: '2026-12-08T10:15:00Z',
      },
      {
        id: 'REQ-1002',
        itemId: 'FAS-000077210',
        itemName: 'COTTON TOWEL SET 3PC',
        searchName: 'COTTON TOWEL SET 3PC',
        department: 'FASHION',
        section: 'HOME TEXTILE',
        category: 'BATH',
        subCategory: 'TOWELS',
        brand: 'DynoHome',
        uom: 'SET',
        cost: 1200,
        price: 1890,
        status: 'New',
        isNew: true,
        isCreated: false,
        isSubmitted: false,
        isCanceled: false,
        createdBy: 'admin',
        createdDate: '2026-12-09T08:00:00Z',
      },
    ],
    inventoryAudits: [
      {
        journalId: 'AUD-2026-001',
        description: 'Monthly Grocery & Staples Cycle Count',
        warehouse: 'WH-CENT',
        status: 'New',
        isNew: true,
        isSubmitted: false,
        isPosted: false,
        createdBy: 'admin',
        createdDateTime: '2026-12-08T09:00:00Z',
        lines: [
          {
            id: 1,
            journalID: 'AUD-2026-001',
            itemID: 'GRO-000088102',
            itemName: 'BASMATI RICE SUPER KERNEL 5KG',
            barcode: '8964008810205',
            warehouse: 'WH-CENT',
            onHandQty: 420,
            countedQty: 418,
            difference: -2,
          },
          {
            id: 2,
            journalID: 'AUD-2026-001',
            itemID: 'ELC-000019200',
            itemName: 'WIRELESS BARCODE SCANNER 2D',
            barcode: '8964001920012',
            warehouse: 'WH-CENT',
            onHandQty: 28,
            countedQty: 28,
            difference: 0,
          },
        ],
      },
    ],
    transferOrders: [
      {
        transferId: 'TO-000101',
        transferNumber: 'TO-000101',
        fromWarehouse: 'WH-CENT',
        toWarehouse: 'WH-ATRI',
        status: 'Shipped',
        shipDate: '2026-12-08',
        receiveDate: '',
        remarksShipped: 'Dispatched via Van #04',
        remarksReceived: '',
        createdBy: 'admin',
        lines: [
          {
            id: 1,
            lineNum: 1,
            transferId: 'TO-000101',
            itemId: 'AFP-000051774',
            itemID: 'AFP-000051774',
            itemName: 'BED IR JF96 BASIC',
            barcode: '8964001517741',
            qtyTransfer: 20,
            qtyShipped: 20,
            qtyReceived: 0,
            returnAction: '',
          },
          {
            id: 2,
            lineNum: 2,
            transferId: 'TO-000101',
            itemId: 'BEV-000033419',
            itemID: 'BEV-000033419',
            itemName: 'MINERAL WATER 1.5L PACK OF 6',
            barcode: '8964003341906',
            qtyTransfer: 50,
            qtyShipped: 50,
            qtyReceived: 0,
            returnAction: '',
          },
        ],
        logs: [
          { id: 1, action: 'Created', user: 'admin', timestamp: '2026-12-08T08:30:00Z', notes: 'Initial draft' },
          { id: 2, action: 'Shipped', user: 'admin', timestamp: '2026-12-08T11:00:00Z', notes: 'Dispatched via Van #04' },
        ],
      },
    ],
    toCreations: [
      {
        transferId: 'TO-000101',
        transferNumber: 'TO-000101',
        fromWarehouse: 'WH-CENT',
        toWarehouse: 'WH-ATRI',
        status: 'Shipped',
        shipDate: '2026-12-08',
        receiveDate: '',
        remarksShipped: 'Dispatched via Van #04',
        remarksReceived: '',
        createdDateTime: '2026-12-08T08:30:00Z',
        lines: [
          {
            id: 1,
            lineNum: 1,
            transferId: 'TO-000101',
            itemID: 'AFP-000051774',
            itemId: 'AFP-000051774',
            itemName: 'BED IR JF96 BASIC',
            barcode: '8964001517741',
            qtyTransfer: 20,
            qtyReceived: 0,
            returnAction: '',
          },
        ],
        tempLines: [],
      },
    ],
    purchaseOrders: [
      {
        purchId: 'PO-2026-4401',
        orderAccount: 'VND-1002',
        purchName: 'Matco Foods Supply',
        warehouse: 'WH-CENT',
        status: 'Open order',
        deliveryDate: '2026-12-10',
        createdDateTime: '2026-12-07T14:20:00Z',
        lines: [
          {
            id: 1,
            purchId: 'PO-2026-4401',
            lineNumber: 1,
            itemId: 'GRO-000088102',
            itemName: 'BASMATI RICE SUPER KERNEL 5KG',
            barcode: '8964008810205',
            orderedQty: 100,
            receivedQty: 0,
            remainQty: 100,
            unit: 'BAG',
            unitPrice: 1620,
          },
        ],
      },
    ],
    salesOrders: [
      {
        salesId: 'SO-2026-9001',
        custAccount: 'CUST-FR-01',
        salesName: 'Lahore Franchise Mart',
        custGroup: 'Franchise',
        salesStatus: 1,
        status: 'Open order',
        createdDateTime: '2026-12-08T12:00:00Z',
        lines: [
          {
            id: 1,
            salesId: 'SO-2026-9001',
            lineNum: 1,
            itemId: 'DAI-000044110',
            itemName: 'FULL CREAM UHT MILK 1L',
            salesQty: 120,
            qtyTransfer: 0,
          },
        ],
        tempLines: [],
        packingSlips: [],
      },
    ],
    movementJournals: [
      {
        id: 1,
        journalNumber: 'MJ-0001',
        journalId: 'MJ-0001',
        name: 'MOV-ADJ',
        description: 'Damaged stock write-off',
        siteId: 'SITE-01',
        wareHouse: 'WH-ATRI',
        warehouse: 'WH-ATRI',
        status: 'Open',
        posted: false,
        submitted: false,
        createdDateTime: '2026-12-08T16:00:00Z',
        lines: [
          {
            id: 1,
            journalId: 1,
            itemId: 'BEV-000033419',
            itemName: 'MINERAL WATER 1.5L PACK OF 6',
            qty: -2,
            costPrice: 410,
            lineAmount: -820,
          },
        ],
        attachments: [],
      },
    ],
    transferJournals: [
      {
        id: 1,
        journalNumber: 'TJ-0001',
        journalId: 'TJ-0001',
        description: 'Rebalance stock to Gulberg outlet',
        transferId: 'TRN-0001',
        fromWarehouse: 'WH-CENT',
        toWarehouse: 'WH-GULB',
        status: 'Open',
        posted: false,
        createdDateTime: '2026-12-08T17:15:00Z',
        lines: [
          {
            id: 1,
            transferJournalId: 1,
            itemId: 'GRO-000088102',
            itemName: 'BASMATI RICE SUPER KERNEL 5KG',
            qty: 25,
          },
        ],
      },
    ],
    customerRepairs: [
      {
        caseId: 'REP-2026-011',
        storeId: 'STR-001',
        customerName: 'Kamran Siddiqui',
        customerPhone: '0300-1234567',
        status: 'In Progress',
        createdDate: '2026-12-06',
        lines: [
          {
            id: 1,
            caseId: 'REP-2026-011',
            itemId: 'ELC-000019200',
            itemName: 'WIRELESS BARCODE SCANNER 2D',
            issueDescription: 'Charging cradle pin alignment',
            cReceiptNo: 'RCP-7781',
            cCharge: 1200,
            vAmount: 850,
            status: 'Pending Vendor',
          },
        ],
      },
    ],
    fbrInvoices: [
      {
        id: 1,
        invoiceNumber: 'FBR-INV-2026-001',
        invoiceType: 'Sale Invoice',
        invoiceDate: '2026-12-08',
        buyerNTN: '42101-8899112-3',
        buyerName: 'Lahore Franchise Mart',
        buyerProvince: 'Punjab',
        buyerAddress: 'Gulberg III, Lahore',
        totalAmount: 42000,
        taxAmount: 7560,
        status: 'Approved',
        fbrInvoiceNo: '112233445566',
        lines: [
          {
            id: 1,
            hsCode: '0401.2000',
            productDescription: 'FULL CREAM UHT MILK 1L',
            rate: '18%',
            uoM: 'Numbers, pieces, units',
            quantity: 120,
            valueSalesExcludingST: 35593,
            salesTaxApplicable: 6407,
            totalValues: 42000,
            saleType: 'Goods at standard rate (default)',
          },
        ],
        logs: [{ id: 1, action: 'Submitted to FBR', status: 'Success', timestamp: '2026-12-08T15:00:00Z' }],
      },
    ],
    fbrUoms: [
      { id: 1, code: 'PCS', description: 'Numbers, pieces, units', isActive: true },
      { id: 2, code: 'KG', description: 'Kilogram', isActive: true },
      { id: 3, code: 'BAG', description: 'Bags', isActive: true },
      { id: 4, code: 'BOX', description: 'Boxes', isActive: true },
    ],
    fbrSaleTypes: [
      { id: 1, code: '01', description: 'Goods at standard rate (default)', rate: '18%', isActive: true },
      { id: 2, code: '02', description: 'Goods at Reduced Rate', rate: '12%', isActive: true },
      { id: 3, code: '03', description: 'Exempt goods', rate: '0%', isActive: true },
    ],
    fbrConfigurations: [
      {
        id: 1,
        storeId: 'STR-001',
        posId: 'POS-100991',
        sellerNTN: '1234567-8',
        sellerBusinessName: 'Dyno Retail Pvt Ltd',
        sellerProvince: 'Sindh',
        sellerAddress: 'Clifton Block 5, Karachi',
        environment: 'Sandbox',
        isActive: true,
      },
    ],
    domains: [
      { id: 'dom-1', domainName: 'dynopass.local', description: 'Corporate Active Directory', isActive: true, createdAt: '2026-12-01T00:00:00Z' },
    ],
    d365Configs: [
      {
        id: 1,
        name: 'D365FO Production',
        tenantId: 'tenant-demo-001',
        clientId: 'client-app-001',
        resourceUrl: 'https://d365.dynopass.example.com',
        companyCode: 'DYNO',
        isActive: true,
      },
    ],
    devices: [
      {
        id: 'dev-1',
        deviceId: 'PDT-ATRI-01',
        deviceName: 'Zebra TC21 #01',
        macAddress: '00:1A:79:4B:12:01',
        storeId: 'STR-001',
        warehouseId: 'WH-ATRI',
        status: 'Approved',
        isApproved: true,
        isActive: true,
        requestedAt: '2026-12-05T10:00:00Z',
      },
      {
        id: 'dev-2',
        deviceId: 'PDT-CENT-04',
        deviceName: 'Honeywell EDA52 #04',
        macAddress: '00:1A:79:4B:12:09',
        storeId: 'STR-002',
        warehouseId: 'WH-CENT',
        status: 'Pending',
        isApproved: false,
        isActive: false,
        requestedAt: '2026-12-09T07:30:00Z',
      },
    ],
    deviceMenus: [
      { id: 1, name: 'Transfer Receive', code: 'TO_RECV', icon: 'truck', position: 1, isActive: true },
      { id: 2, name: 'Stock Count', code: 'INV_AUDIT', icon: 'clipboard', position: 2, isActive: true },
      { id: 3, name: 'Price Checker', code: 'PRICE_CHK', icon: 'tag', position: 3, isActive: true },
    ],
    pdtUsers: [
      { id: 1, username: 'pdt_karachi1', fullName: 'Bilal Ahmed', employeeCode: 'EMP-101', storeId: 'STR-001', isActive: true },
      { id: 2, username: 'pdt_central1', fullName: 'Usman Tariq', employeeCode: 'EMP-102', storeId: 'STR-002', isActive: true },
    ],
    jobConfigs: [
      { id: 1, jobName: 'Item Master Sync', intervalMinutes: 30, isEnabled: true, lastRun: '2026-12-09T09:00:00Z' },
      { id: 2, jobName: 'Transfer Order Push', intervalMinutes: 15, isEnabled: true, lastRun: '2026-12-09T09:15:00Z' },
    ],
    syncLogs: [
      { id: 1, jobName: 'Item Master Sync', status: 'Success', recordsProcessed: 1240, startedAt: '2026-12-09T09:00:00Z', completedAt: '2026-12-09T09:00:12Z' },
    ],
    errorLogs: [],
    globalSettings: {
      companyName: 'Dyno Pass Retail ERP',
      defaultCurrency: 'PKR',
      allowNegativeStock: false,
      autoApproveTransfers: false,
      sessionTimeoutMinutes: 60,
      fbrIntegrationEnabled: true,
    },
    demandTypes: [
      { id: 1, demandType: 'Replenishment' },
      { id: 2, demandType: 'Seasonal Promo' },
      { id: 3, demandType: 'Emergency Stock' },
    ],
    geofences: [
      { id: 1, storeId: 'STR-001', storeName: 'Flagship Atrium Store', latitude: 24.8138, longitude: 67.0299, radiusMeters: 250, isActive: true },
      { id: 2, storeId: 'STR-002', storeName: 'Central Warehouse Hub', latitude: 24.8607, longitude: 67.0011, radiusMeters: 400, isActive: true },
    ],
    returnActions: [
      { id: 1, code: 'DMG', description: 'Damaged in Transit', isActive: true },
      { id: 2, code: 'EXP', description: 'Near Expiry', isActive: true },
      { id: 3, code: 'EXC', description: 'Excess Quantity', isActive: true },
    ],
    printers: [
      { id: 1, agentId: 'AGT-001', printerName: 'Zebra ZD420 Label Printer', ipAddress: '192.168.10.45', storeId: 'STR-001', status: 'Online' },
      { id: 2, agentId: 'AGT-001', printerName: 'TSC TTP-244 Pro', ipAddress: '192.168.10.46', storeId: 'STR-002', status: 'Online' },
    ],
    agents: [
      { id: 'AGT-001', name: 'Karachi Print Agent', storeId: 'STR-001', status: 'Connected', lastSeen: '2026-12-09T09:20:00Z' },
    ],
    favorites: {},
    gridPreferences: {},
  };
}

let cachedDb: DbState | null = null;

export function getDb(): DbState {
  if (cachedDb) return cachedDb;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8')) as Partial<DbState>;
      const defaults = createDefaultDb();
      cachedDb = { ...defaults, ...parsed };
      return cachedDb;
    } catch {
      cachedDb = createDefaultDb();
      saveDb();
      return cachedDb;
    }
  }
  cachedDb = createDefaultDb();
  saveDb();
  return cachedDb;
}

export function saveDb(): void {
  if (!cachedDb) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cachedDb, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}
