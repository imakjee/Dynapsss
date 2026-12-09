import type { Request, Router } from 'express';
import express from 'express';
import multer from 'multer';
import { requireAuth } from '../auth.ts';
import { sendCsvDownload, sendExcelDownload } from '../exportUtils.ts';
import { getDb, saveDb, type UserRecord } from '../store.ts';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

export function createInventoryRouter(): Router {
  const router = express.Router();
  router.use(requireAuth);

  // ================= ITEM SEARCH =================
  router.get('/ItemSearch/UserWarehouse', (_req, res) => {
    const db = getDb();
    res.json({
      success: true,
      data: db.stores.map((s) => ({
        id: s.warehouseID,
        name: `${s.warehouseID} - ${s.storeName}`,
        warehouseId: s.warehouseID,
        warehouseID: s.warehouseID,
        warehouseName: s.storeName,
        storeId: s.storeId,
      })),
    });
  });

  const attrList = (field: keyof ReturnType<typeof getDb>['products'][number]) => {
    const db = getDb();
    const vals = Array.from(new Set(db.products.map((p) => String(p[field] || '')).filter(Boolean)));
    return vals.map((v) => ({ id: v, name: v, value: v, description: v }));
  };

  router.get('/ItemSearch/department', (_req, res) => res.json({ success: true, data: attrList('department') }));
  router.get('/ItemSearch/VendorGroup', (_req, res) => res.json({ success: true, data: attrList('vendorGroup') }));
  router.get('/ItemSearch/Origin', (_req, res) => res.json({ success: true, data: attrList('origin') }));
  router.get('/ItemSearch/Source', (_req, res) => res.json({ success: true, data: attrList('source') }));
  router.get('/ItemSearch/Role', (_req, res) => res.json({ success: true, data: attrList('role') }));
  router.get('/ItemSearch/Brand', (_req, res) => res.json({ success: true, data: attrList('brand') }));
  router.get('/ItemSearch/section', (_req, res) => res.json({ success: true, data: attrList('section') }));

  router.get('/ItemSearch/section/:department', (req, res) => {
    const db = getDb();
    const vals = Array.from(
      new Set(
        db.products
          .filter((p) => p.department.toLowerCase() === req.params.department.toLowerCase())
          .map((p) => p.section)
          .filter(Boolean)
      )
    );
    res.json({ success: true, data: vals.map((v) => ({ id: v, name: v })) });
  });

  router.get('/ItemSearch/category/:section', (req, res) => {
    const db = getDb();
    const vals = Array.from(
      new Set(
        db.products
          .filter((p) => p.section.toLowerCase() === req.params.section.toLowerCase())
          .map((p) => p.category)
          .filter(Boolean)
      )
    );
    res.json({ success: true, data: vals.map((v) => ({ id: v, name: v })) });
  });

  router.get('/ItemSearch/subcategory/:category', (req, res) => {
    const db = getDb();
    const vals = Array.from(
      new Set(
        db.products
          .filter((p) => p.category.toLowerCase() === req.params.category.toLowerCase())
          .map((p) => p.subCategory)
          .filter(Boolean)
      )
    );
    res.json({ success: true, data: vals.map((v) => ({ id: v, name: v })) });
  });

  router.get('/ItemSearch/Vendor/:group', (req, res) => {
    const db = getDb();
    const vals = db.products
      .filter((p) => p.vendorGroup.toLowerCase() === req.params.group.toLowerCase())
      .map((p) => ({ id: p.vendorID, name: p.vendor }));
    const unique = Array.from(new Map(vals.map((v) => [v.id, v])).values());
    res.json({ success: true, data: unique });
  });

  router.get('/ItemSearch/InventorySearchItem', (req, res) => {
    const db = getDb();
    const q = String(req.query.searchValue || '').trim().toLowerCase();
    const matches = db.products.filter(
      (p) =>
        !q ||
        p.item.toLowerCase().includes(q) ||
        p.itemName.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
    );
    res.json({
      success: true,
      data: matches.map((p) => ({
        itemId: p.item,
        itemID: p.item,
        itemName: p.itemName,
        barcode: p.barcode,
        price: p.price,
        cost: p.cost,
        onHandQty: p.quantity,
        warehouse: p.warehouse,
        uom: p.uom,
      })),
    });
  });

  router.get('/ItemSearch/ItemOnhandStock', (req, res) => {
    const db = getDb();
    const itemId = String(req.query.itemId || '').toLowerCase();
    const item = db.products.find((p) => p.item.toLowerCase() === itemId || p.barcode === itemId);
    if (!item) {
      res.json({ success: true, data: [] });
      return;
    }
    const rows = db.stores.map((s, idx) => ({
      itemID: item.item,
      barcode: item.barcode,
      itemName: item.itemName,
      warehouse: s.warehouseID,
      onHandQty: s.warehouseID === item.warehouse ? item.quantity : Math.max(0, Math.round(item.quantity / (idx + 2))),
      invUOM: item.uom,
    }));
    res.json({ success: true, data: rows });
  });

  router.get('/ItemSearch/Transactions', (req, res) => {
    const db = getDb();
    const itemId = String(req.query.itemId || req.query.ItemId || '').trim();
    const prod = db.products.find((p) => p.item === itemId) ?? db.products[0];
    const txs = [
      { tranType: 'Purchase', transDate: '01-12-2026', document: 'PO-2026-4401', itemId: prod.item, quantity: 100, warehouse: prod.warehouse },
      { tranType: 'Sale', transDate: '04-12-2026', document: 'INV-90012', itemId: prod.item, quantity: -12, warehouse: prod.warehouse },
      { tranType: 'Transfer OUT', transDate: '06-12-2026', document: 'TO-000101', itemId: prod.item, quantity: -20, warehouse: prod.warehouse },
      { tranType: 'Adjustment', transDate: '08-12-2026', document: 'MJ-0001', itemId: prod.item, quantity: -2, warehouse: prod.warehouse },
    ];
    res.json({ success: true, data: { records: txs, totalCount: txs.length } });
  });

  router.get('/ItemSearch/SalesOrderFromBYOD', (req, res) => {
    const db = getDb();
    const salesId = String(req.query.salesId || '');
    const so = db.salesOrders.find((s) => s.salesId === salesId);
    res.json({ success: true, data: so ?? null });
  });

  router.get('/ItemSearch/SalesOrderPackingSlipLines', (req, res) => {
    const db = getDb();
    const salesId = String(req.query.salesId || '');
    const so = db.salesOrders.find((s) => s.salesId === salesId);
    res.json({ success: true, data: so?.lines ?? [] });
  });

  router.get('/ItemSearch/SalesOrderPackingSlip/ExportCsv', (req, res) => {
    const db = getDb();
    const salesId = String(req.query.salesId || '');
    const so = db.salesOrders.find((s) => s.salesId === salesId);
    sendCsvDownload(res, `packing_slip_${salesId || 'export'}.csv`, so?.lines ?? []);
  });

  router.get('/ItemSearch/SalesOrderPackingSlip/ExportExcel', (req, res) => {
    const db = getDb();
    const salesId = String(req.query.salesId || '');
    const so = db.salesOrders.find((s) => s.salesId === salesId);
    sendExcelDownload(res, `packing_slip_${salesId || 'export'}.xlsx`, so?.lines ?? []);
  });

  router.get('/ItemSearch/SalesOrderPackingSlip/ExportPdf', (_req, res) => {
    res.setHeader('Content-Type', 'application/pdf');
    res.send(Buffer.from('%PDF-1.4\n%%EOF\n', 'utf8'));
  });

  router.post('/ItemSearch/ExportExcel', (req, res) => {
    const db = getDb();
    sendExcelDownload(res, 'item_search.xlsx', db.products as unknown as Record<string, unknown>[]);
  });

  router.post('/ItemSearch/:endpoint', (req, res) => {
    const db = getDb();
    const body = req.body || {};
    const search = String(body.search || body.searchTerm || body.item || body.itemName || '').trim().toLowerCase();
    let records = [...db.products];
    if (search) {
      records = records.filter(
        (p) =>
          p.item.toLowerCase().includes(search) ||
          p.itemName.toLowerCase().includes(search) ||
          p.barcode.toLowerCase().includes(search)
      );
    }
    if (body.department) records = records.filter((p) => p.department === body.department);
    if (body.section) records = records.filter((p) => p.section === body.section);
    if (body.category) records = records.filter((p) => p.category === body.category);
    if (body.brand) records = records.filter((p) => p.brand === body.brand);
    if (body.warehouse) records = records.filter((p) => p.warehouse === body.warehouse);
    res.json({ success: true, data: { records, totalCount: records.length } });
  });

  // ================= ITEM & PRODUCT LIFECYCLE =================
  router.get('/Item/ProductAttribute/:attr', (req, res) => {
    const attr = req.params.attr.toLowerCase();
    const map: Record<string, keyof ReturnType<typeof getDb>['products'][number]> = {
      department: 'department',
      origin: 'origin',
      source: 'source',
      role: 'role',
      brand: 'brand',
      uom: 'uom',
      itemgroup: 'itemGroup',
      modelgroup: 'modelGroup',
      itemtype: 'itemType',
    };
    const field = map[attr];
    if (!field) {
      res.json({ success: true, data: [] });
      return;
    }
    res.json({ success: true, data: attrList(field) });
  });

  router.get('/Item/section/:department', (req, res) => {
    const db = getDb();
    const vals = Array.from(new Set(db.products.filter((p) => p.department === req.params.department).map((p) => p.section)));
    res.json({ success: true, data: vals.map((v) => ({ id: v, name: v })) });
  });

  router.get('/Item/category/:section', (req, res) => {
    const db = getDb();
    const vals = Array.from(new Set(db.products.filter((p) => p.section === req.params.section).map((p) => p.category)));
    res.json({ success: true, data: vals.map((v) => ({ id: v, name: v })) });
  });

  router.get('/Item/subcategory/:category', (req, res) => {
    const db = getDb();
    const vals = Array.from(new Set(db.products.filter((p) => p.category === req.params.category).map((p) => p.subCategory)));
    res.json({ success: true, data: vals.map((v) => ({ id: v, name: v })) });
  });

  router.get('/Item/Request', (req, res) => {
    const db = getDb();
    let list = [...db.itemRequests];
    if (req.query.isNew === 'true') list = list.filter((r) => r.isNew);
    if (req.query.isSubmitted === 'true') list = list.filter((r) => r.isSubmitted);
    if (req.query.isCreated === 'true') list = list.filter((r) => r.isCreated);
    if (req.query.isCanceled === 'true') list = list.filter((r) => r.isCanceled);
    res.json({ success: true, data: list });
  });

  router.post('/Item/Request', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const item = {
      id: `REQ-${Date.now().toString().slice(-5)}`,
      itemId: req.body?.itemId || `ITM-${Date.now().toString().slice(-6)}`,
      status: 'New',
      isNew: true,
      isCreated: false,
      isSubmitted: false,
      isCanceled: false,
      createdBy: user.username,
      createdDate: new Date().toISOString(),
      ...req.body,
    };
    db.itemRequests.push(item);
    saveDb();
    res.json({ success: true, data: item });
  });

  router.put('/Item/Request', (req, res) => {
    const db = getDb();
    const item = db.itemRequests.find((r) => r.id === req.body?.id || r.itemId === req.body?.itemId);
    if (item) Object.assign(item, req.body);
    saveDb();
    res.json({ success: true, data: item });
  });

  router.post('/Item/Submit', (req, res) => {
    const db = getDb();
    const ids: string[] = Array.isArray(req.body) ? req.body.map(String) : [];
    db.itemRequests.forEach((r) => {
      if (ids.includes(String(r.id)) || ids.includes(String(r.itemId))) {
        r.status = 'Submitted';
        r.isNew = false;
        r.isSubmitted = true;
      }
    });
    saveDb();
    res.json({ success: true });
  });

  router.post('/Item/Approve', (req, res) => {
    const db = getDb();
    const ids: string[] = Array.isArray(req.body) ? req.body.map(String) : [];
    db.itemRequests.forEach((r) => {
      if (ids.includes(String(r.id)) || ids.includes(String(r.itemId))) {
        r.status = 'Created';
        r.isSubmitted = false;
        r.isCreated = true;
        if (!db.products.some((p) => p.item === r.itemId)) {
          db.products.push({
            rowID: db.products.length + 1,
            item: r.itemId,
            itemName: r.itemName || r.searchName || 'New Item',
            barcode: r.barcode || String(Date.now()).slice(0, 13),
            department: r.department || 'GROCERY',
            section: r.section || 'STAPLES',
            category: r.category || 'GENERAL',
            subCategory: r.subCategory || 'STANDARD',
            vendorGroup: 'LOCAL',
            vendorID: 'VND-1001',
            vendor: r.vendor || 'Approved Vendor',
            origin: r.origin || 'Pakistan',
            source: r.source || 'Local',
            role: r.role || 'Standard',
            brand: r.brand || 'DynoPass',
            uom: r.uom || 'PCS',
            itemGroup: 'FG',
            modelGroup: 'FIFO',
            itemType: 'Item',
            cost: Number(r.cost || 0),
            price: Number(r.price || 0),
            discountPrice: Number(r.price || 0),
            discountName: '',
            offerID: '',
            quantity: 0,
            warehouse: 'WH-CENT',
          });
        }
      }
    });
    saveDb();
    res.json({ success: true });
  });

  router.post('/Item/Reject', (req, res) => {
    const db = getDb();
    const ids: string[] = Array.isArray(req.body) ? req.body.map(String) : [];
    db.itemRequests.forEach((r) => {
      if (ids.includes(String(r.id)) || ids.includes(String(r.itemId))) {
        r.status = 'New';
        r.isNew = true;
        r.isSubmitted = false;
      }
    });
    saveDb();
    res.json({ success: true });
  });

  router.post('/Item/Cancel/:source', (req, res) => {
    const db = getDb();
    const ids: string[] = Array.isArray(req.body) ? req.body.map(String) : [];
    db.itemRequests.forEach((r) => {
      if (ids.includes(String(r.id)) || ids.includes(String(r.itemId))) {
        r.status = 'Canceled';
        r.isCanceled = true;
        r.isNew = false;
        r.isSubmitted = false;
      }
    });
    saveDb();
    res.json({ success: true });
  });

  router.get('/Item/JobConfig', (_req, res) => res.json({ success: true, data: getDb().jobConfigs[0] ?? null }));
  router.post('/Item/CreateJob', (req, res) => {
    const db = getDb();
    const job = { id: Date.now(), ...req.body };
    db.jobConfigs.push(job);
    saveDb();
    res.json({ success: true, data: job });
  });
  router.put('/Item/UpdateJob', (req, res) => {
    const db = getDb();
    if (db.jobConfigs[0]) Object.assign(db.jobConfigs[0], req.body);
    saveDb();
    res.json({ success: true, data: db.jobConfigs[0] });
  });
  router.get('/Item/BackJobLogs', (_req, res) => res.json({ success: true, data: getDb().syncLogs }));
  router.get('/Item/JobLog', (_req, res) => res.json({ success: true, data: getDb().syncLogs }));
  router.get('/Item/JobError', (_req, res) => res.json({ success: true, data: getDb().errorLogs }));

  router.post('/Item/BulkUpload', upload.single('file'), (_req, res) => {
    res.json({ success: true, data: getDb().itemRequests, message: 'Excel file parsed.' });
  });
  router.post('/Item/BulkRequest', (_req, res) => res.json({ success: true }));
  router.get('/Item/ImportTemplate', (_req, res) => {
    sendCsvDownload(res, 'product_import_template.csv', [
      { itemName: 'SAMPLE PRODUCT', department: 'GROCERY', section: 'STAPLES', category: 'GRAINS', brand: 'Dyno', uom: 'PCS', cost: 100, price: 150 },
    ]);
  });
  router.post('/Item/ExportAll', (_req, res) => {
    sendCsvDownload(res, 'items_export.csv', getDb().products as unknown as Record<string, unknown>[]);
  });

  router.get('/Item/PriceChange/:itemId', (req, res) => {
    const db = getDb();
    const prod = db.products.find((p) => p.item === req.params.itemId || p.barcode === req.params.itemId);
    res.json({
      success: true,
      data: prod
        ? [
            {
              itemId: prod.item,
              itemName: prod.itemName,
              barcode: prod.barcode,
              oldPrice: prod.price,
              newPrice: prod.discountPrice || prod.price,
              effectiveDate: '2026-12-09',
              warehouse: prod.warehouse,
            },
          ]
        : [],
    });
  });

  router.post('/Item/PriceChange/ExportCsv', (_req, res) => {
    sendCsvDownload(res, 'price_changes.csv', getDb().products as unknown as Record<string, unknown>[]);
  });

  router.post('/Item/HistoryReport', (req, res) => {
    const db = getDb();
    const rows = db.products.map((p) => ({
      itemId: p.item,
      itemName: p.itemName,
      warehouse: p.warehouse,
      openingQty: p.quantity + 10,
      inQty: 25,
      outQty: 35,
      closingQty: p.quantity,
      cost: p.cost,
      price: p.price,
    }));
    res.json({ success: true, data: rows });
  });

  // ================= INVENTORY AUDIT =================
  router.get('/InventoryAudit/Warehouse', (_req, res) => {
    const db = getDb();
    res.json({ success: true, data: db.stores.map((s) => ({ warehouse: s.warehouseID, name: s.storeName })) });
  });

  router.get('/InventoryAudit/GetInvAudQuickInfo', (_req, res) => {
    const db = getDb();
    res.json({
      success: true,
      data: {
        totalJournals: db.inventoryAudits.length,
        newCount: db.inventoryAudits.filter((a) => a.isNew).length,
        submittedCount: db.inventoryAudits.filter((a) => a.isSubmitted).length,
        postedCount: db.inventoryAudits.filter((a) => a.isPosted).length,
      },
    });
  });

  router.get('/InventoryAudit', (req, res) => {
    const db = getDb();
    let list = [...db.inventoryAudits];
    if (req.query.Location) list = list.filter((a) => a.warehouse === req.query.Location);
    if (req.query.JournalId) list = list.filter((a) => a.journalId.toLowerCase().includes(String(req.query.JournalId).toLowerCase()));
    res.json({ success: true, data: { records: list, totalCount: list.length } });
  });

  router.post('/InventoryAudit', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const j = {
      journalId: `AUD-2026-${String(db.inventoryAudits.length + 1).padStart(3, '0')}`,
      warehouse: req.body?.warehouse || 'WH-CENT',
      description: req.body?.description || 'Stock Cycle Audit',
      status: 'New',
      isNew: true,
      isSubmitted: false,
      isPosted: false,
      createdBy: user.username,
      createdDateTime: new Date().toISOString(),
      lines: [],
    };
    db.inventoryAudits.push(j);
    saveDb();
    res.json({ success: true, data: j });
  });

  router.delete('/InventoryAudit', (req, res) => {
    const db = getDb();
    const ids: string[] = Array.isArray(req.body) ? req.body : [req.body];
    db.inventoryAudits = db.inventoryAudits.filter((a) => !ids.includes(a.journalId));
    saveDb();
    res.json({ success: true });
  });

  router.get('/InventoryAudit/Items', (req, res) => {
    const db = getDb();
    const audit = db.inventoryAudits.find((a) => a.journalId === req.query.JournalId);
    res.json({ success: true, data: audit?.lines ?? [] });
  });

  router.get('/InventoryAudit/FindItem', (req, res) => {
    const db = getDb();
    const q = String(req.query.ItemID || '').toLowerCase();
    const prod = db.products.find((p) => p.item.toLowerCase() === q || p.barcode === q);
    res.json({
      success: true,
      data: prod
        ? {
            itemID: prod.item,
            itemName: prod.itemName,
            barcode: prod.barcode,
            onHandQty: prod.quantity,
            countedQty: prod.quantity,
          }
        : null,
    });
  });

  router.post('/InventoryAudit/LoadFromItemSearch', (req, res) => {
    const db = getDb();
    const audit = db.inventoryAudits.find((a) => a.journalId === req.body?.journalId);
    if (audit) {
      db.products.slice(0, 5).forEach((p, idx) => {
        if (!audit.lines.some((l: any) => l.itemID === p.item)) {
          audit.lines.push({
            id: audit.lines.length + idx + 1,
            journalID: audit.journalId,
            itemID: p.item,
            itemName: p.itemName,
            barcode: p.barcode,
            warehouse: audit.warehouse,
            onHandQty: p.quantity,
            countedQty: p.quantity,
            difference: 0,
          });
        }
      });
      saveDb();
    }
    res.json({ success: true });
  });

  router.post('/InventoryAudit/Details', (req, res) => {
    const db = getDb();
    const audit = db.inventoryAudits.find((a) => a.journalId === req.body?.journalID);
    const items = Array.isArray(req.body?.detailsDtos) ? req.body.detailsDtos : [];
    if (audit) {
      for (const d of items) {
        audit.lines.push({
          id: Date.now() + Math.floor(Math.random() * 1000),
          journalID: audit.journalId,
          itemID: d.itemID || d.itemId,
          itemName: d.itemName || d.itemID,
          barcode: d.barcode || '',
          warehouse: audit.warehouse,
          onHandQty: Number(d.onHandQty || 0),
          countedQty: Number(d.countedQty || d.quantity || 0),
          difference: Number(d.countedQty || d.quantity || 0) - Number(d.onHandQty || 0),
        });
      }
      saveDb();
    }
    res.json({ success: true });
  });

  router.put('/InventoryAudit/Details', (req, res) => {
    const db = getDb();
    const audit = db.inventoryAudits.find((a) => a.journalId === req.body?.journalID);
    const line = audit?.lines.find((l: any) => l.itemID === req.body?.itemID);
    if (line) {
      line.countedQty = Number(req.body?.quantity ?? line.countedQty);
      line.difference = line.countedQty - Number(line.onHandQty || 0);
      saveDb();
    }
    res.json({ success: true });
  });

  router.delete('/InventoryAudit/Details', (req, res) => {
    const db = getDb();
    const info = Array.isArray(req.body?.info) ? req.body.info : [];
    db.inventoryAudits.forEach((a) => {
      a.lines = a.lines.filter((l: any) => !info.some((i: any) => i.itemID === l.itemID && i.journalID === a.journalId));
    });
    saveDb();
    res.json({ success: true });
  });

  router.put('/InventoryAudit/StockOnHand', (_req, res) => res.json({ success: true }));
  router.post('/InventoryAudit/ImportDetails', upload.single('file'), (_req, res) => res.json({ success: true }));
  router.post('/InventoryAudit/Calculate', (req, res) => {
    const db = getDb();
    const audit = db.inventoryAudits.find((a) => a.journalId === req.body?.journalID);
    if (audit) {
      audit.lines.forEach((l: any) => {
        l.difference = Number(l.countedQty || 0) - Number(l.onHandQty || 0);
      });
      saveDb();
    }
    res.json({ success: true });
  });

  router.put('/InventoryAudit/Description', (req, res) => {
    const db = getDb();
    const audit = db.inventoryAudits.find((a) => a.journalId === req.body?.journalID);
    if (audit) {
      audit.description = String(req.body?.description || '');
      saveDb();
    }
    res.json({ success: true });
  });

  router.put('/InventoryAudit/Submit/:id', (req, res) => {
    const db = getDb();
    const audit = db.inventoryAudits.find((a) => a.journalId === req.params.id);
    if (audit) {
      audit.status = 'Submitted';
      audit.isNew = false;
      audit.isSubmitted = true;
      saveDb();
    }
    res.json({ success: true });
  });

  router.put('/InventoryAudit/Reject/:id', (req, res) => {
    const db = getDb();
    const audit = db.inventoryAudits.find((a) => a.journalId === req.params.id);
    if (audit) {
      audit.status = 'New';
      audit.isNew = true;
      audit.isSubmitted = false;
      saveDb();
    }
    res.json({ success: true });
  });

  router.post('/InventoryAudit/PostJournal', (req, res) => {
    const db = getDb();
    const audit = db.inventoryAudits.find((a) => a.journalId === req.body?.journalId);
    if (audit) {
      audit.status = 'Posted';
      audit.isPosted = true;
      audit.isSubmitted = false;
      saveDb();
    }
    res.json({ success: true });
  });

  router.post('/InventoryAudit/PostZeroDiffJournal', (req, res) => {
    const db = getDb();
    const audit = db.inventoryAudits.find((a) => a.journalId === req.body?.journalId);
    if (audit) {
      audit.status = 'Posted';
      audit.isPosted = true;
      saveDb();
    }
    res.json({ success: true });
  });

  router.get('/InventoryAudit/:id', (req, res) => {
    const audit = getDb().inventoryAudits.find((a) => a.journalId === req.params.id);
    res.json({ success: true, data: audit ?? null });
  });

  // ================= BARCODE PRINTING =================
  router.get('/BarcodePrinting/ItemInfo', (req, res) => {
    const db = getDb();
    const q = String(req.query.ItemID || '').toLowerCase();
    const prod = db.products.find((p) => p.item.toLowerCase() === q || p.barcode === q);
    res.json({
      success: true,
      data: prod
        ? {
            itemID: prod.item,
            itemName: prod.itemName,
            barcode: prod.barcode,
            price: prod.price,
            discountPrice: prod.discountPrice,
            uom: prod.uom,
          }
        : null,
    });
  });

  router.get('/BarcodePrinting/UserStores', (_req, res) =>
    res.json({ success: true, data: getDb().stores.map((s) => s.warehouseID) })
  );
  router.get('/BarcodePrinting/Agents', (_req, res) => res.json({ success: true, data: getDb().agents }));
  router.get('/BarcodePrinting/Printers', (_req, res) => res.json({ success: true, data: getDb().printers }));
  router.post('/BarcodePrinting/PrintJobs', (_req, res) => res.json({ success: true, message: 'Barcode labels sent to print queue.' }));
  router.post('/BarcodePrinting/Import', upload.single('file'), (_req, res) => res.json({ success: true, data: [] }));

  return router;
}
