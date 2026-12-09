import type { Router } from 'express';
import express from 'express';
import multer from 'multer';
import { requireAuth } from '../auth.ts';
import { sendCsvDownload, sendExcelDownload, sendSimplePdfDownload } from '../exportUtils.ts';
import { getDb, saveDb } from '../store.ts';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

export function createReportsAndFbrRouter(): Router {
  const router = express.Router();
  router.use(requireAuth);

  // ================= REPORTS =================
  const sampleReportRows = [
    { storeId: 'STR-001', storeName: 'Flagship Atrium Store', receiptId: 'RCP-1001', customerAccount: 'CUST-FR-01', customerName: 'Lahore Franchise Mart', amount: 42500, balance: 12000, date: '2026-12-08' },
    { storeId: 'STR-002', storeName: 'Central Warehouse Hub', receiptId: 'RCP-1002', customerAccount: 'CUST-WH-03', customerName: 'Karachi Bulk Trading', amount: 68900, balance: 24500, date: '2026-12-08' },
  ];

  router.get('/Report/CustomerGroups', (_req, res) => {
    res.json({ success: true, data: ['Franchise', 'Wholesale'] });
  });

  router.get('/Report/AllStores/:id', (_req, res) => {
    res.json({ success: true, data: getDb().stores.map((s) => s.storeName) });
  });

  router.get('/Report/Registers', (_req, res) => {
    res.json({ success: true, data: [{ id: 'REG-01', name: 'POS Register 01' }, { id: 'REG-02', name: 'POS Register 02' }] });
  });

  router.post('/Report/CreditSaleReceiptSummary', (_req, res) => res.json({ success: true, data: sampleReportRows }));
  router.post('/Report/CustomerBalanceList', (_req, res) => res.json({ success: true, data: sampleReportRows }));
  router.post('/Report/CustomerAccountStatement', (_req, res) => res.json({ success: true, data: sampleReportRows }));
  router.post('/Report/CreditSaleReport', (_req, res) => res.json({ success: true, data: sampleReportRows }));
  router.post('/Report/CustomerAgingReport', (_req, res) => res.json({ success: true, data: sampleReportRows }));
  router.post('/Report/ShiftReport', (_req, res) => res.json({ success: true, data: sampleReportRows }));
  router.post('/Report/StoreTransaction', (_req, res) => res.json({ success: true, data: sampleReportRows }));

  router.post('/Report/*/ExportCsv', (_req, res) => sendCsvDownload(res, 'report.csv', sampleReportRows));
  router.post('/Report/*/ExportExcel', (_req, res) => sendExcelDownload(res, 'report.xlsx', sampleReportRows));
  router.post('/Report/*/ExportPdf', (_req, res) =>
    sendSimplePdfDownload(res, 'report.pdf', 'Dyno Pass ERP Report', ['Generated successfully', `Total Records: ${sampleReportRows.length}`])
  );

  // ================= CUSTOMER ITEM REPAIR =================
  router.get('/CustomerItemRepair', (req, res) => {
    const db = getDb();
    let list = [...db.customerRepairs];
    if (req.query.Store) list = list.filter((r) => r.storeId === req.query.Store);
    if (req.query.Status) list = list.filter((r) => r.status === req.query.Status);
    if (req.query.CaseId) list = list.filter((r) => r.caseId.toLowerCase().includes(String(req.query.CaseId).toLowerCase()));
    res.json({ success: true, data: { records: list, totalCount: list.length } });
  });

  router.post('/CustomerItemRepair', (req, res) => {
    const db = getDb();
    const rec = {
      caseId: `REP-2026-${String(db.customerRepairs.length + 12).padStart(3, '0')}`,
      storeId: req.body?.storeId || 'STR-001',
      customerName: req.body?.customerName || 'Walk-in Customer',
      customerPhone: req.body?.customerPhone || '',
      status: 'Open',
      createdDate: new Date().toISOString().slice(0, 10),
      lines: [],
      ...req.body,
    };
    db.customerRepairs.unshift(rec);
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.put('/CustomerItemRepair', (req, res) => {
    const db = getDb();
    const rec = db.customerRepairs.find((r) => r.caseId === req.body?.caseId);
    if (rec) Object.assign(rec, req.body);
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.delete('/CustomerItemRepair/:id', (req, res) => {
    const db = getDb();
    db.customerRepairs = db.customerRepairs.filter((r) => r.caseId !== req.params.id);
    saveDb();
    res.json({ success: true });
  });

  router.get('/CustomerItemRepair/Report/stores', (_req, res) => res.json({ success: true, data: getDb().stores }));
  router.get('/CustomerItemRepair/Report', (_req, res) => res.json({ success: true, data: getDb().customerRepairs }));
  router.get('/CustomerItemRepair/Report/ExportCsv', (_req, res) => sendCsvDownload(res, 'repair_report.csv', getDb().customerRepairs));
  router.get('/CustomerItemRepair/Report/ExportExcel', (_req, res) => sendExcelDownload(res, 'repair_report.xlsx', getDb().customerRepairs));
  router.get('/CustomerItemRepair/Report/ExportPdf', (_req, res) =>
    sendSimplePdfDownload(res, 'repair_report.pdf', 'Customer Item Repair Report', ['All repair cases included'])
  );

  router.get('/CustomerItemRepair/:id', (req, res) => {
    const rec = getDb().customerRepairs.find((r) => r.caseId === req.params.id);
    res.json({ success: true, data: rec ?? null });
  });

  router.get('/CustomerItemRepair/:id/Lines', (req, res) => {
    const rec = getDb().customerRepairs.find((r) => r.caseId === req.params.id);
    res.json({ success: true, data: rec?.lines ?? [] });
  });

  router.post('/CustomerItemRepair/Lines', (req, res) => {
    const db = getDb();
    const rec = db.customerRepairs.find((r) => r.caseId === req.body?.caseId);
    if (rec) {
      const line = { id: Date.now(), ...req.body };
      rec.lines.push(line);
      saveDb();
      res.json({ success: true, data: line });
      return;
    }
    res.json({ success: true });
  });

  router.put('/CustomerItemRepair/Lines', (req, res) => {
    const db = getDb();
    db.customerRepairs.forEach((r) => {
      const l = r.lines.find((x: any) => x.id === req.body?.id);
      if (l) Object.assign(l, req.body);
    });
    saveDb();
    res.json({ success: true });
  });

  router.delete('/CustomerItemRepair/Lines/:id', (req, res) => {
    const db = getDb();
    db.customerRepairs.forEach((r) => {
      r.lines = r.lines.filter((x: any) => String(x.id) !== req.params.id);
    });
    saveDb();
    res.json({ success: true });
  });

  router.put('/CustomerItemRepair/Lines/SyncCReceiptNo', (req, res) => res.json({ success: true, data: req.body }));
  router.put('/CustomerItemRepair/Lines/SyncCCharge', (req, res) => res.json({ success: true, data: req.body }));
  router.put('/CustomerItemRepair/Lines/SyncVAmount', (req, res) => res.json({ success: true, data: req.body }));
  router.get('/CustomerItemRepair/:id/ExportPdf', (req, res) =>
    sendSimplePdfDownload(res, `repair_${req.params.id}.pdf`, `Repair Case ${req.params.id}`, ['Customer Repair Receipt'])
  );

  // ================= FBR INVOICING & SETUP =================
  router.get('/FbrInvoice/seller-info', (_req, res) => {
    const cfg = getDb().fbrConfigurations[0] ?? {};
    res.json({ success: true, data: cfg });
  });

  router.get('/FbrInvoice/import-template', (_req, res) => {
    sendCsvDownload(res, 'fbr_invoice_template.csv', [
      { hsCode: '0401.2000', productDescription: 'Sample Item', rate: '18%', uoM: 'PCS', quantity: 10, valueSalesExcludingST: 1000 },
    ]);
  });

  router.post('/FbrInvoice/import-lines', upload.single('file'), (_req, res) => {
    res.json({ success: true, data: [] });
  });

  router.post('/FbrInvoice/export', (_req, res) => sendExcelDownload(res, 'fbr_invoices.xlsx', getDb().fbrInvoices));

  router.get('/FbrInvoice', (_req, res) => {
    const db = getDb();
    res.json({ success: true, data: { records: db.fbrInvoices, totalCount: db.fbrInvoices.length } });
  });

  router.post('/FbrInvoice', (req, res) => {
    const db = getDb();
    const inv = {
      id: Date.now(),
      invoiceNumber: `FBR-INV-2026-${String(db.fbrInvoices.length + 2).padStart(3, '0')}`,
      status: 'Draft',
      logs: [],
      lines: [],
      ...req.body,
    };
    db.fbrInvoices.unshift(inv);
    saveDb();
    res.json({ success: true, data: inv });
  });

  router.get('/FbrInvoice/:id', (req, res) => {
    const inv = getDb().fbrInvoices.find((i) => String(i.id) === req.params.id || i.invoiceNumber === req.params.id);
    res.json({ success: true, data: inv ?? null });
  });

  router.put('/FbrInvoice/:id', (req, res) => {
    const db = getDb();
    const inv = db.fbrInvoices.find((i) => String(i.id) === req.params.id);
    if (inv) Object.assign(inv, req.body);
    saveDb();
    res.json({ success: true, data: inv });
  });

  router.delete('/FbrInvoice/:id', (req, res) => {
    const db = getDb();
    db.fbrInvoices = db.fbrInvoices.filter((i) => String(i.id) !== req.params.id);
    saveDb();
    res.json({ success: true });
  });

  router.get('/FbrInvoice/:id/logs', (req, res) => {
    const inv = getDb().fbrInvoices.find((i) => String(i.id) === req.params.id);
    res.json({ success: true, data: inv?.logs ?? [] });
  });

  router.post('/FbrInvoice/:id/approve', (req, res) => {
    const db = getDb();
    const inv = db.fbrInvoices.find((i) => String(i.id) === req.params.id);
    if (inv) {
      inv.status = 'Approved';
      inv.fbrInvoiceNo = String(Date.now()).slice(-12);
      inv.logs = inv.logs || [];
      inv.logs.push({ id: Date.now(), action: 'Approved', status: 'Success', timestamp: new Date().toISOString() });
      saveDb();
    }
    res.json({ success: true, data: inv });
  });

  router.get('/FbrInvoice/:id/pdf', (req, res) =>
    sendSimplePdfDownload(res, `fbr_invoice_${req.params.id}.pdf`, `FBR Tax Invoice #${req.params.id}`, ['Verified Digital Invoice'])
  );

  router.get('/FbrInvoice/:id/export', (req, res) => {
    const inv = getDb().fbrInvoices.find((i) => String(i.id) === req.params.id);
    sendCsvDownload(res, `fbr_invoice_${req.params.id}.csv`, inv?.lines ?? []);
  });

  // FBR Configurations & Setup
  router.get('/FbrConfiguration/buyers', (_req, res) => {
    res.json({
      success: true,
      data: [
        { ntn: '42101-8899112-3', name: 'Lahore Franchise Mart', province: 'Punjab', address: 'Gulberg III, Lahore' },
      ],
    });
  });

  router.get('/FbrConfiguration', (_req, res) => res.json({ success: true, data: getDb().fbrConfigurations }));
  router.get('/FbrConfiguration/:id', (req, res) => {
    const cfg = getDb().fbrConfigurations.find((c) => String(c.id) === req.params.id);
    res.json({ success: true, data: cfg ?? null });
  });
  router.post('/FbrConfiguration', (req, res) => {
    const db = getDb();
    const cfg = { id: Date.now(), ...req.body };
    db.fbrConfigurations.push(cfg);
    saveDb();
    res.json({ success: true, data: cfg });
  });
  router.put('/FbrConfiguration/:id', (req, res) => {
    const db = getDb();
    const cfg = db.fbrConfigurations.find((c) => String(c.id) === req.params.id);
    if (cfg) Object.assign(cfg, req.body);
    saveDb();
    res.json({ success: true, data: cfg });
  });
  router.delete('/FbrConfiguration/:id', (req, res) => {
    const db = getDb();
    db.fbrConfigurations = db.fbrConfigurations.filter((c) => String(c.id) !== req.params.id);
    saveDb();
    res.json({ success: true });
  });

  router.get('/FbrSetup/uoms', (_req, res) => res.json({ success: true, data: getDb().fbrUoms }));
  router.post('/FbrSetup/uoms', (req, res) => {
    const db = getDb();
    const rec = { id: Date.now(), isActive: true, ...req.body };
    db.fbrUoms.push(rec);
    saveDb();
    res.json({ success: true, data: rec });
  });
  router.put('/FbrSetup/uoms/:id', (req, res) => {
    const db = getDb();
    const rec = db.fbrUoms.find((u) => String(u.id) === req.params.id);
    if (rec) Object.assign(rec, req.body);
    saveDb();
    res.json({ success: true, data: rec });
  });
  router.delete('/FbrSetup/uoms/:id', (req, res) => {
    const db = getDb();
    db.fbrUoms = db.fbrUoms.filter((u) => String(u.id) !== req.params.id);
    saveDb();
    res.json({ success: true });
  });

  router.get('/FbrSetup/sale-types', (_req, res) => res.json({ success: true, data: getDb().fbrSaleTypes }));
  router.post('/FbrSetup/sale-types', (req, res) => {
    const db = getDb();
    const rec = { id: Date.now(), isActive: true, ...req.body };
    db.fbrSaleTypes.push(rec);
    saveDb();
    res.json({ success: true, data: rec });
  });
  router.put('/FbrSetup/sale-types/:id', (req, res) => {
    const db = getDb();
    const rec = db.fbrSaleTypes.find((s) => String(s.id) === req.params.id);
    if (rec) Object.assign(rec, req.body);
    saveDb();
    res.json({ success: true, data: rec });
  });
  router.delete('/FbrSetup/sale-types/:id', (req, res) => {
    const db = getDb();
    db.fbrSaleTypes = db.fbrSaleTypes.filter((s) => String(s.id) !== req.params.id);
    saveDb();
    res.json({ success: true });
  });

  return router;
}
