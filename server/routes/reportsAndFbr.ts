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
  const creditReceiptRows = [
    {
      storeName: 'Flagship Atrium Store',
      transDate: '2026-12-08',
      custId: 'CUST-FR-01',
      customer: 'Lahore Franchise Mart',
      tenderType: 'Bank Transfer',
      checkNumber: 'CHK-88412',
      register: 'REG-01',
      batchId: 'SHF-104',
      receipt: 'RCP-1001',
      opening: 54500,
      netAmount: 42500,
      discount: 0,
      closingBalance: 12000,
    },
    {
      storeName: 'Central Warehouse Hub',
      transDate: '2026-12-08',
      custId: 'CUST-WH-03',
      customer: 'Karachi Bulk Trading',
      tenderType: 'Cash',
      checkNumber: '-',
      register: 'REG-02',
      batchId: 'SHF-105',
      receipt: 'RCP-1002',
      opening: 93400,
      netAmount: 68900,
      discount: 0,
      closingBalance: 24500,
    },
  ];

  const customerBalanceRows = [
    { custAccount: 'CUST-FR-01', name: 'Lahore Franchise Mart', opening: 54500, debit: 42000, credit: 42500, closing: 54000 },
    { custAccount: 'CUST-WH-03', name: 'Karachi Bulk Trading', opening: 93400, debit: 35000, credit: 68900, closing: 59500 },
  ];

  const customerStatementRows = [
    { transDate: '2026-12-05', transactionId: 'TXN-9001', receipt: 'INV-4401', debit: 42000, credit: 0, balance: 96500, comments: 'Credit invoice' },
    { transDate: '2026-12-08', transactionId: 'TXN-9002', receipt: 'RCP-1001', debit: 0, credit: 42500, balance: 54000, comments: 'Payment received' },
  ];

  const creditSaleRows = [
    {
      transactionNo: 'TXN-70011',
      branch: 'Flagship Atrium Store',
      receipt: 'RCP-1001',
      registrationNo: 'REG-01',
      shiftID: 'SHF-104',
      businessDate: '2026-12-08',
      transTime: '14:22:10',
      custAccount: 'CUST-FR-01',
      customerName: 'Lahore Franchise Mart',
      creditSales: 42500,
    },
    {
      transactionNo: 'TXN-70012',
      branch: 'Central Warehouse Hub',
      receipt: 'RCP-1002',
      registrationNo: 'REG-02',
      shiftID: 'SHF-105',
      businessDate: '2026-12-08',
      transTime: '16:05:45',
      custAccount: 'CUST-WH-03',
      customerName: 'Karachi Bulk Trading',
      creditSales: 68900,
    },
  ];

  const customerAgingRows = [
    {
      custId: 'CUST-FR-01',
      custName: 'Lahore Franchise Mart',
      custGroup: 'Franchise',
      lastPaymentDate: '2026-12-08',
      creditDaysAllowed: 30,
      opening: 54500,
      days0_15: 22000,
      days16_30: 18000,
      days31_45: 14000,
      days46_90: 0,
      days90Plus: 0,
      closing: 54000,
      creditLimit: 150000,
      difference: 96000,
    },
    {
      custId: 'CUST-WH-03',
      custName: 'Karachi Bulk Trading',
      custGroup: 'Wholesale',
      lastPaymentDate: '2026-12-07',
      creditDaysAllowed: 45,
      opening: 93400,
      days0_15: 35000,
      days16_30: 24500,
      days31_45: 0,
      days46_90: 0,
      days90Plus: 0,
      closing: 59500,
      creditLimit: 250000,
      difference: 190500,
    },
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

  router.post('/Report/CreditSaleReceiptSummary', (_req, res) => res.json({ success: true, data: creditReceiptRows }));
  router.post('/Report/CustomerBalanceList', (_req, res) => res.json({ success: true, data: customerBalanceRows }));
  router.post('/Report/CustomerAccountStatement', (_req, res) => res.json({ success: true, data: customerStatementRows }));
  router.post('/Report/CreditSaleReport', (_req, res) => res.json({ success: true, data: creditSaleRows }));
  router.post('/Report/CustomerAgingReport', (_req, res) => res.json({ success: true, data: customerAgingRows }));

  router.post('/Report/ShiftReport', (req, res) => {
    const startDate = String(req.body?.fromDate || '2026-12-08').slice(0, 10);
    const closeDate = String(req.body?.todate || req.body?.toDate || startDate).slice(0, 10);
    const storeId = String(req.body?.storeId || 'STR-001');
    const terminalId = String(req.body?.terminalId || 'REG-01');
    res.json({
      success: true,
      data: [
        {
          storeId,
          terminalId,
          staffId: 'EMP-101',
          batchId: 'SHF-2026-104',
          startDate,
          closeDate,
          startTime: '09:00:00',
          closeTime: '21:30:00',
          salesTotal: 148500,
          giftCardsTotal: 0,
          returnsTotal: 2500,
          taxTotal: 22652,
          chargeTotal: 0,
          discountTotal: 4200,
          roundedAmountTotal: 0,
          paidToAccountTotal: 18500,
          incomeAmountTotal: 0,
          expenseAmountTotal: 1200,
          voidedSalesTotal: 950,
          customerOrdersPlaced: 4,
          customerOrdersEdited: 0,
          depositCollected: 12000,
          customerOrdersCanceled: 0,
          customerOrdersVoidedLines: 0,
          cancellationCharges: 0,
          depositRefunded: 0,
          depositRedeemed: 0,
          salesCount: 64,
          customersCount: 58,
          voidsCount: 1,
          noSaleCount: 2,
          tenderedAmountTotal: 150000,
          changeAmountTotal: 1500,
          startingAmountTotal: 10000,
          addedAmountTotal: 0,
          removedAmountTotal: 0,
          bankDropAmountTotal: 95000,
          safeDropAmountTotal: 40000,
          countedAmountTotal: 23500,
          overShortLabel: 'Over',
          overShortAbsAmountTotal: 0,
          tenderLines: [
            { tenderName: 'Cash', amount: 86500 },
            { tenderName: 'Card / POS', amount: 62000 },
          ],
        },
      ],
    });
  });

  router.post('/Report/StoreTransaction', (req, res) => {
    const receiptNo = String(req.body?.receiptId || '').trim() || 'RCP-1001';
    const txnId = String(req.body?.transactionId || '').trim() || 'TXN-70011';
    res.json({
      success: true,
      data: [
        {
          receiptNumber: receiptNo,
          transactionId: txnId,
          storeId: 'STR-001',
          storeName: 'Flagship Atrium Store',
          terminalId: 'REG-01',
          staffId: 'EMP-101',
          transDate: '2026-12-08',
          totalAmount: 42500,
          items: [
            { itemId: 'AFP-000051774', itemName: 'BED IR JF96 BASIC', qty: 5, price: 3890, total: 19450 },
            { itemId: 'GRO-000088102', itemName: 'BASMATI RICE SUPER KERNEL 5KG', qty: 10, price: 2150, total: 21500 },
          ],
        },
      ],
    });
  });

  router.post('/Report/*/ExportCsv', (_req, res) => sendCsvDownload(res, 'report.csv', creditReceiptRows));
  router.post('/Report/*/ExportExcel', (_req, res) => sendExcelDownload(res, 'report.xlsx', creditReceiptRows));
  router.post('/Report/*/ExportPdf', (_req, res) =>
    sendSimplePdfDownload(res, 'report.pdf', 'Dyno Pass ERP Report', ['Generated successfully', `Total Records: ${creditReceiptRows.length}`])
  );

  // ================= CUSTOMER ITEM REPAIR =================
  router.get('/CustomerItemRepair', (req, res) => {
    const db = getDb();
    let list = [...db.customerRepairs];
    if (req.query.Store) list = list.filter((r) => r.storeId === req.query.Store || r.store === req.query.Store);
    if (req.query.Status != null && req.query.Status !== '') {
      const qStat = String(req.query.Status);
      list = list.filter((r) => String(r.status) === qStat);
    }
    if (req.query.CaseId) list = list.filter((r) => r.caseId.toLowerCase().includes(String(req.query.CaseId).toLowerCase()));
    res.json({ success: true, data: { records: list, totalCount: list.length, totalPages: 1, pageSize: 50 } });
  });

  router.post('/CustomerItemRepair', (req, res) => {
    const db = getDb();
    const rec = {
      caseId: `REP-2026-${String(db.customerRepairs.length + 12).padStart(3, '0')}`,
      recId: Date.now(),
      storeId: req.body?.storeId || 'STR-001',
      store: req.body?.store || 'Flagship Atrium Store',
      receiverId: req.body?.receiverId || 'EMP-101',
      receiverName: req.body?.receiverName || 'Bilal Ahmed',
      serialNum: req.body?.serialNum || '',
      customerName: req.body?.customerName || 'Walk-in Customer',
      customerPhone: req.body?.customerPhone || '',
      status: req.body?.status ?? 0,
      noOfDays: 0,
      cReceiptNo: '',
      cCharges: 0,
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
  router.get('/CustomerItemRepair/Report', (req, res) => {
    let list = [...getDb().customerRepairs];
    if (req.query.store && req.query.store !== 'All') {
      const st = String(req.query.store).toLowerCase();
      list = list.filter((r) => String(r.storeId || '').toLowerCase() === st || String(r.store || '').toLowerCase() === st);
    }
    if (req.query.status != null && req.query.status !== '') {
      list = list.filter((r) => String(r.status) === String(req.query.status));
    }
    if (req.query.fromDate) {
      const fd = String(req.query.fromDate).slice(0, 10);
      list = list.filter((r) => String(r.createdDate || '').slice(0, 10) >= fd);
    }
    if (req.query.toDate) {
      const td = String(req.query.toDate).slice(0, 10);
      list = list.filter((r) => String(r.createdDate || '').slice(0, 10) <= td);
    }
    res.json({ success: true, data: list });
  });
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
    const cid = req.body?.caseId || req.body?.CaseId;
    const rec = db.customerRepairs.find((r) => r.caseId === cid);
    if (rec) {
      const nid = Date.now();
      const line = { id: nid, recId: nid, createdDateTime: new Date().toISOString(), ...req.body, caseId: cid };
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
      const l = r.lines.find(
        (x: any) =>
          (req.body?.recId != null && Number(x.recId) === Number(req.body.recId)) ||
          (req.body?.id != null && Number(x.id) === Number(req.body.id))
      );
      if (l) Object.assign(l, req.body);
    });
    saveDb();
    res.json({ success: true });
  });

  router.delete('/CustomerItemRepair/Lines/:id', (req, res) => {
    const db = getDb();
    db.customerRepairs.forEach((r) => {
      r.lines = r.lines.filter((x: any) => String(x.id) !== req.params.id && String(x.recId) !== req.params.id);
    });
    saveDb();
    res.json({ success: true });
  });

  router.put('/CustomerItemRepair/Lines/SyncCReceiptNo', (req, res) => {
    const db = getDb();
    const rec = db.customerRepairs.find((r) => r.caseId === req.body?.caseId);
    if (rec) {
      rec.cReceiptNo = String(req.body?.cReceiptNo ?? '');
      rec.lines.forEach((l: any) => {
        l.cReceiptNo = rec.cReceiptNo;
      });
      saveDb();
    }
    res.json({ success: true, data: req.body });
  });
  router.put('/CustomerItemRepair/Lines/SyncCCharge', (req, res) => {
    const db = getDb();
    const rec = db.customerRepairs.find((r) => r.caseId === req.body?.caseId);
    if (rec) {
      const val = Number(req.body?.cCharge ?? 0);
      rec.cCharges = val;
      rec.lines.forEach((l: any) => {
        l.cCharge = val;
        l.profit = val - Number(l.vAmount || 0);
      });
      saveDb();
    }
    res.json({ success: true, data: req.body });
  });
  router.put('/CustomerItemRepair/Lines/SyncVAmount', (req, res) => {
    const db = getDb();
    const rec = db.customerRepairs.find((r) => r.caseId === req.body?.caseId);
    if (rec) {
      const val = Number(req.body?.vAmount ?? 0);
      rec.lines.forEach((l: any) => {
        l.vAmount = val;
        l.profit = Number(l.cCharge || 0) - val;
      });
      saveDb();
    }
    res.json({ success: true, data: req.body });
  });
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
    const totalNetAmount = db.fbrInvoices.reduce((acc, inv) => acc + Number(inv.netAmount || inv.totalAmount || 0), 0);
    res.json({
      success: true,
      data: {
        items: db.fbrInvoices,
        totalCount: db.fbrInvoices.length,
        totalNetAmount,
      },
    });
  });

  router.post('/FbrInvoice', (req, res) => {
    const db = getDb();
    const seq = `FBR-INV-2026-${String(db.fbrInvoices.length + 2).padStart(3, '0')}`;
    const inv = {
      id: Date.now(),
      invoiceSequence: seq,
      invoiceNumber: seq,
      fbrInvoiceNumber: '',
      status: 'Draft',
      netAmount: Number(req.body?.netAmount || 0),
      logs: [],
      lines: [],
      ...req.body,
    };
    db.fbrInvoices.unshift(inv);
    saveDb();
    res.json({ success: true, data: inv });
  });

  router.get('/FbrInvoice/:id', (req, res) => {
    const inv = getDb().fbrInvoices.find((i) => String(i.id) === req.params.id || i.invoiceNumber === req.params.id || i.invoiceSequence === req.params.id);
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
    const user = (req as express.Request & { currentUser?: { username?: string } }).currentUser;
    const inv = db.fbrInvoices.find((i) => String(i.id) === req.params.id);
    if (inv) {
      const fbrNum = String(Date.now()).slice(-12);
      inv.status = 'Approved';
      inv.fbrInvoiceNumber = fbrNum;
      inv.fbrInvoiceNo = fbrNum;
      inv.approvedBy = user?.username || 'admin';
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
