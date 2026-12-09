import type { Request, Router } from 'express';
import express from 'express';
import multer from 'multer';
import { requireAuth } from '../auth.ts';
import { sendCsvDownload, sendExcelDownload, sendSimplePdfDownload } from '../exportUtils.ts';
import { getDb, saveDb, type UserRecord } from '../store.ts';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

export function createOrdersRouter(): Router {
  const router = express.Router();
  router.use(requireAuth);

  // ================= TO CREATION =================
  router.get('/ToCreation', (req, res) => {
    const db = getDb();
    const search = String(req.query.Search || '').trim().toLowerCase();
    let list = [...db.toCreations];
    if (search) {
      list = list.filter(
        (t) =>
          t.transferNumber.toLowerCase().includes(search) ||
          t.fromWarehouse.toLowerCase().includes(search) ||
          t.toWarehouse.toLowerCase().includes(search)
      );
    }
    res.json({ success: true, data: { records: list, totalCount: list.length, totalPages: 1 } });
  });

  router.post('/ToCreation', (req, res) => {
    const db = getDb();
    const num = `TO-${String(db.toCreations.length + 102).padStart(6, '0')}`;
    const rec = {
      transferId: num,
      transferNumber: num,
      fromWarehouse: req.body?.fromWarehouse || 'WH-CENT',
      toWarehouse: req.body?.toWarehouse || 'WH-ATRI',
      status: 'Created',
      shipDate: '',
      receiveDate: '',
      remarksShipped: req.body?.remarksShipped || '',
      remarksReceived: '',
      createdDateTime: new Date().toISOString(),
      lines: [],
      tempLines: [],
    };
    db.toCreations.unshift(rec);
    db.transferOrders.unshift({ ...rec, logs: [{ id: 1, action: 'Created', user: 'admin', timestamp: new Date().toISOString(), notes: '' }] });
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.put('/ToCreation', (req, res) => {
    const db = getDb();
    const rec = db.toCreations.find((t) => t.transferId === req.body?.transferId || t.transferNumber === req.body?.transferNumber);
    if (rec) Object.assign(rec, req.body);
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.delete('/ToCreation', (req, res) => {
    const db = getDb();
    const tid = String(req.query.TransferId || '');
    db.toCreations = db.toCreations.filter((t) => t.transferId !== tid && t.transferNumber !== tid);
    saveDb();
    res.json({ success: true });
  });

  router.get('/ToCreation/TOCreationLines', (req, res) => {
    const db = getDb();
    const tid = String(req.query.TransferId || '');
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid);
    res.json({ success: true, data: rec?.lines ?? [] });
  });

  router.post('/ToCreation/TOCreationLines', (req, res) => {
    const db = getDb();
    const tid = String(req.body?.transferId || req.body?.transferNumber || '');
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid);
    if (rec) {
      const prod = db.products.find((p) => p.item === (req.body?.itemID || req.body?.itemId));
      const line = {
        id: Date.now(),
        lineNum: rec.lines.length + 1,
        transferId: rec.transferNumber,
        itemID: req.body?.itemID || req.body?.itemId,
        itemId: req.body?.itemID || req.body?.itemId,
        itemName: prod?.itemName || req.body?.itemName || '',
        barcode: prod?.barcode || '',
        qtyTransfer: Number(req.body?.qtyTransfer || 1),
        qtyReceived: 0,
        returnAction: req.body?.returnAction || '',
      };
      rec.lines.push(line);
      saveDb();
      res.json({ success: true, data: line });
      return;
    }
    res.status(404).json({ success: false, message: 'Transfer order not found.' });
  });

  router.put('/ToCreation/TOCreationLines', (req, res) => {
    const db = getDb();
    const rec = db.toCreations.find((t) => t.transferId === req.body?.transferId || t.transferNumber === req.body?.transferId);
    const line = rec?.lines.find((l: any) => Number(l.id) === Number(req.body?.id));
    if (line) {
      line.qtyTransfer = Number(req.body?.qtyTransfer ?? line.qtyTransfer);
      line.returnAction = req.body?.returnAction ?? line.returnAction;
      saveDb();
    }
    res.json({ success: true, data: line });
  });

  router.delete('/ToCreation/TOCreationLines', (req, res) => {
    const db = getDb();
    const tid = String(req.query.transferNumber || '');
    const ids: number[] = (Array.isArray(req.body) ? req.body : []).map(Number);
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid);
    if (rec) {
      rec.lines = rec.lines.filter((l: any) => !ids.includes(Number(l.id)));
      saveDb();
    }
    res.json({ success: true });
  });

  router.get('/ToCreation/TempToCreationLines', (req, res) => {
    const db = getDb();
    const tid = String(req.query.transferId || '');
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid);
    res.json({ success: true, data: rec?.tempLines ?? [] });
  });

  router.post('/ToCreation/TempToCreationLines', (req, res) => {
    const db = getDb();
    const tid = String(req.body?.transferId || '');
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid);
    if (rec) {
      rec.tempLines = rec.tempLines || [];
      rec.tempLines.push({ id: Date.now(), ...req.body });
      saveDb();
    }
    res.json({ success: true });
  });

  router.put('/ToCreation/TempToCreationLines', (req, res) => {
    const db = getDb();
    db.toCreations.forEach((t) => {
      const l = (t.tempLines || []).find((x: any) => x.id === req.body?.id);
      if (l) Object.assign(l, req.body);
    });
    saveDb();
    res.json({ success: true });
  });

  router.delete('/ToCreation/TempToCreationLines', (req, res) => {
    const db = getDb();
    const tid = String(req.query.transferId || '');
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid);
    if (rec) {
      rec.tempLines = [];
      saveDb();
    }
    res.json({ success: true });
  });

  router.post('/ToCreation/TempToCreationLines/Copy', (req, res) => {
    const db = getDb();
    const tid = String(req.query.transferId || '');
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid);
    if (rec && rec.tempLines?.length) {
      rec.lines.push(...rec.tempLines.map((l: any, idx: number) => ({ ...l, id: Date.now() + idx })));
      rec.tempLines = [];
      saveDb();
    }
    res.json({ success: true });
  });

  router.post('/ToCreation/Ship', (req, res) => {
    const db = getDb();
    const tid = String(req.body?.transferId || req.body?.transferNumber || '');
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid);
    if (rec) {
      rec.status = 'Shipped';
      rec.shipDate = new Date().toISOString().slice(0, 10);
      saveDb();
    }
    res.json({ success: true });
  });

  router.post('/ToCreation/Receive', (req, res) => {
    const db = getDb();
    const tid = String(req.body?.transferId || '');
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid);
    if (rec) {
      rec.status = 'Received';
      rec.receiveDate = new Date().toISOString().slice(0, 10);
      rec.remarksReceived = req.body?.remarks || '';
      saveDb();
    }
    res.json({ success: true });
  });

  router.post('/ToCreation/Import', upload.single('file'), (_req, res) => res.json({ success: true }));
  router.post('/ToCreation/ImportLines', upload.single('file'), (_req, res) => res.json({ success: true }));
  router.get('/ToCreation/GetTransferOrderInfoFromBYOD', (req, res) => {
    const db = getDb();
    const tid = String(req.query.transferId || '');
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid);
    res.json({ success: true, data: rec ?? null });
  });
  router.get('/ToCreation/GetMetaTransferOrderInfoFromBYOD', (_req, res) => {
    res.json({ success: true, data: getDb().toCreations });
  });
  router.get('/ToCreation/ExportCsv', (req, res) => {
    const db = getDb();
    const rec = db.toCreations.find((t) => t.transferId === req.query.transferId);
    sendCsvDownload(res, 'transfer_order.csv', rec?.lines ?? db.toCreations);
  });
  router.get('/ToCreation/ExportExcel', (req, res) => {
    const db = getDb();
    const rec = db.toCreations.find((t) => t.transferId === req.query.transferId);
    sendExcelDownload(res, 'transfer_order.xlsx', rec?.lines ?? db.toCreations);
  });
  router.get('/ToCreation/ExportPdf', (req, res) => {
    const tid = String(req.query.transferId || 'TO');
    sendSimplePdfDownload(res, `transfer_${tid}.pdf`, `Transfer Order ${tid}`, ['Status: Active']);
  });
  router.get('/ToCreation/:id', (req, res) => {
    const db = getDb();
    const tid = String(req.query.TransferId || req.params.id || '');
    const rec = db.toCreations.find((t) => t.transferId === tid || t.transferNumber === tid || t.transferNumber.endsWith(tid));
    res.json({ success: true, data: rec ?? null });
  });

  // ================= TRANSFER ORDER RECEIVING =================
  router.get('/TransferOrder', (_req, res) => res.json({ success: true, data: getDb().transferOrders }));
  router.get('/TransferOrder/New', (_req, res) => res.json({ success: true, data: getDb().transferOrders }));
  router.get('/TransferOrder/ItemsMetaInfo', (_req, res) => res.json({ success: true, data: getDb().products }));
  router.get('/TransferOrder/ItemInfo', (req, res) => {
    const q = String(req.query.ItemID || '').toLowerCase();
    const prod = getDb().products.find((p) => p.item.toLowerCase() === q || p.barcode === q);
    res.json({ success: true, data: prod ?? null });
  });
  router.get('/TransferOrder/ToReceivingLines', (req, res) => {
    const to = getDb().transferOrders.find((t) => t.transferId === req.query.ToId || t.transferNumber === req.query.ToId);
    res.json({ success: true, data: to?.lines ?? [] });
  });
  router.post('/TransferOrder/Submit', (req, res) => {
    const db = getDb();
    const to = db.transferOrders.find((t) => t.transferId === req.query.ToId);
    if (to) to.status = 'Submitted';
    saveDb();
    res.json({ success: true });
  });
  router.post('/TransferOrder/Approve', (req, res) => {
    const db = getDb();
    const to = db.transferOrders.find((t) => t.transferId === req.query.ToId);
    if (to) to.status = 'Approved';
    saveDb();
    res.json({ success: true });
  });
  router.post('/TransferOrder/Post', (_req, res) => res.json({ success: true }));
  router.post('/TransferOrder/CompleteTransferOrder', (req, res) => {
    const db = getDb();
    const to = db.transferOrders.find((t) => t.transferId === req.body?.transferOrderId);
    if (to) to.status = 'Completed';
    saveDb();
    res.json({ success: true });
  });
  router.post('/TransferOrder/Receiving', (_req, res) => res.json({ success: true }));
  router.put('/TransferOrder/ReceivingQuantity', (req, res) => {
    const db = getDb();
    db.transferOrders.forEach((to) => {
      const line = to.lines.find((l: any) => l.id === req.body?.id || l.itemId === req.body?.itemId);
      if (line) line.qtyReceived = Number(req.body?.qtyReceived ?? req.body?.quantity ?? line.qtyReceived);
    });
    saveDb();
    res.json({ success: true });
  });
  router.get('/TransferOrder/JobError', (_req, res) => res.json({ success: true, data: [] }));
  router.get('/TransferOrder/ApprovedByReport/:id', (req, res) =>
    sendSimplePdfDownload(res, `approved_${req.params.id}.pdf`, `Transfer Order ${req.params.id}`, ['Approved & Verified'])
  );
  router.get('/TransferOrder/DeltaReport/:id', (req, res) =>
    sendSimplePdfDownload(res, `delta_${req.params.id}.pdf`, `Delta Report ${req.params.id}`, ['Zero discrepancy'])
  );
  router.post('/TransferOrder/ExportCsv', (_req, res) => sendCsvDownload(res, 'transfer_orders.csv', getDb().transferOrders));
  router.post('/TransferOrder/ExportExcel', (_req, res) => sendExcelDownload(res, 'transfer_orders.xlsx', getDb().transferOrders));
  router.post('/TransferOrder/ToReceivingLines/ExportCsv', (req, res) => {
    const to = getDb().transferOrders.find((t) => t.transferId === req.query.ToId);
    sendCsvDownload(res, 'to_lines.csv', to?.lines ?? []);
  });
  router.post('/TransferOrder/ToReceivingLines/ExportExcel', (req, res) => {
    const to = getDb().transferOrders.find((t) => t.transferId === req.query.ToId);
    sendExcelDownload(res, 'to_lines.xlsx', to?.lines ?? []);
  });

  // ================= PURCHASE ORDERS =================
  router.get('/PurchaseOrder', (_req, res) => res.json({ success: true, data: getDb().purchaseOrders }));
  router.get('/PurchaseOrder/Lines', (req, res) => {
    const po = getDb().purchaseOrders.find((p) => p.purchId === req.query.Id);
    res.json({ success: true, data: po?.lines ?? [] });
  });
  router.post('/PurchaseOrder/Submit', (req, res) => {
    const db = getDb();
    const po = db.purchaseOrders.find((p) => p.purchId === req.query.Id);
    if (po) po.status = 'Submitted';
    saveDb();
    res.json({ success: true });
  });
  router.post('/PurchaseOrder/Post', (req, res) => {
    const db = getDb();
    const po = db.purchaseOrders.find((p) => p.purchId === req.query.Id);
    if (po) po.status = 'Received';
    saveDb();
    res.json({ success: true });
  });
  router.put('/PurchaseOrder/ReceivingQuantity', (req, res) => {
    const db = getDb();
    db.purchaseOrders.forEach((po) => {
      const line = po.lines.find((l: any) => l.id === req.body?.id || l.itemId === req.body?.itemId);
      if (line) line.receivedQty = Number(req.body?.receivedQty ?? req.body?.quantity ?? line.receivedQty);
    });
    saveDb();
    res.json({ success: true });
  });
  router.get('/PurchaseOrder/GetPurchaseOrderInfoFromBYOD', (req, res) => {
    const po = getDb().purchaseOrders.find((p) => p.purchId === req.query.poId);
    res.json({ success: true, data: po ?? null });
  });
  router.get('/PurchaseOrder/GetPoReceiptItemsFromBYOD', (_req, res) => res.json({ success: true, data: [] }));
  router.get('/PurchaseOrder/GetPackingSlipDocumentsFromBYOD', (_req, res) => res.json({ success: true, data: [] }));
  router.post('/PurchaseOrder/ExportCsv', (_req, res) => sendCsvDownload(res, 'purchase_orders.csv', getDb().purchaseOrders));
  router.post('/PurchaseOrder/ExportExcel', (_req, res) => sendExcelDownload(res, 'purchase_orders.xlsx', getDb().purchaseOrders));
  router.post('/PurchaseOrder/Lines/ExportCsv', (req, res) => {
    const po = getDb().purchaseOrders.find((p) => p.purchId === req.query.Id);
    sendCsvDownload(res, 'po_lines.csv', po?.lines ?? []);
  });
  router.post('/PurchaseOrder/Lines/ExportExcel', (req, res) => {
    const po = getDb().purchaseOrders.find((p) => p.purchId === req.query.Id);
    sendExcelDownload(res, 'po_lines.xlsx', po?.lines ?? []);
  });

  // ================= SALES ORDERS =================
  router.get('/SalesOrder/FranchiseCustomers', (_req, res) => {
    res.json({
      success: true,
      data: [
        { custAccount: 'CUST-FR-01', name: 'Lahore Franchise Mart', custGroup: 'Franchise' },
        { custAccount: 'CUST-FR-02', name: 'Islamabad Cash & Carry', custGroup: 'Franchise' },
        { custAccount: 'CUST-WH-03', name: 'Karachi Bulk Trading', custGroup: 'Wholesale' },
      ],
    });
  });

  router.get('/SalesOrder', (req, res) => {
    const db = getDb();
    const search = String(req.query.Search || '').toLowerCase();
    let list = [...db.salesOrders];
    if (search) list = list.filter((s) => s.salesId.toLowerCase().includes(search) || s.salesName.toLowerCase().includes(search));
    res.json({ success: true, data: { records: list, totalCount: list.length, totalPages: 1 } });
  });

  router.post('/SalesOrder', (req, res) => {
    const db = getDb();
    const so = {
      salesId: `SO-2026-${String(db.salesOrders.length + 9002)}`,
      custAccount: req.body?.custAccount || 'CUST-FR-01',
      salesName: req.body?.salesName || 'Franchise Order',
      custGroup: req.body?.custGroup || 'Franchise',
      salesStatus: 1,
      status: 'Open order',
      createdDateTime: new Date().toISOString(),
      lines: [],
      tempLines: [],
      packingSlips: [],
    };
    db.salesOrders.unshift(so);
    saveDb();
    res.json({ success: true, data: so });
  });

  router.get('/SalesOrder/:id', (req, res) => {
    const so = getDb().salesOrders.find((s) => s.salesId === req.params.id);
    res.json({ success: true, data: so ?? null });
  });

  router.delete('/SalesOrder/:id', (req, res) => {
    const db = getDb();
    db.salesOrders = db.salesOrders.filter((s) => s.salesId !== req.params.id);
    saveDb();
    res.json({ success: true });
  });

  router.get('/SalesOrder/SaleOrderLines/:id', (req, res) => {
    const so = getDb().salesOrders.find((s) => s.salesId === req.params.id);
    res.json({ success: true, data: so?.lines ?? [] });
  });

  router.post('/SalesOrder/SaleOrderLines', (req, res) => {
    const db = getDb();
    const so = db.salesOrders.find((s) => s.salesId === req.body?.salesId);
    if (so) {
      const line = { id: Date.now(), ...req.body };
      so.lines.push(line);
      saveDb();
      res.json({ success: true, data: line });
      return;
    }
    res.status(404).json({ success: false, message: 'Sales order not found' });
  });

  router.put('/SalesOrder/SaleOrderLines/:id', (req, res) => {
    const db = getDb();
    db.salesOrders.forEach((so) => {
      const l = so.lines.find((x: any) => String(x.id) === req.params.id);
      if (l) Object.assign(l, req.body);
    });
    saveDb();
    res.json({ success: true });
  });

  router.delete('/SalesOrder/SaleOrderLines/:id', (req, res) => {
    const db = getDb();
    db.salesOrders.forEach((so) => {
      so.lines = so.lines.filter((x: any) => String(x.id) !== req.params.id);
    });
    saveDb();
    res.json({ success: true });
  });

  router.get('/SalesOrder/TempLines/:id', (req, res) => {
    const so = getDb().salesOrders.find((s) => s.salesId === req.params.id);
    res.json({ success: true, data: so?.tempLines ?? [] });
  });
  router.post('/SalesOrder/TempLines', (req, res) => {
    const db = getDb();
    const so = db.salesOrders.find((s) => s.salesId === req.body?.salesId);
    if (so) {
      so.tempLines = so.tempLines || [];
      so.tempLines.push({ id: Date.now(), ...req.body });
      saveDb();
    }
    res.json({ success: true });
  });
  router.delete('/SalesOrder/TempLines/:id', (req, res) => {
    const db = getDb();
    const so = db.salesOrders.find((s) => s.salesId === req.params.id);
    if (so) {
      so.tempLines = [];
      saveDb();
    }
    res.json({ success: true });
  });
  router.post('/SalesOrder/ImportLines', upload.single('file'), (_req, res) => res.json({ success: true }));
  router.post('/SalesOrder/PackingSlip', (req, res) => {
    const db = getDb();
    const so = db.salesOrders.find((s) => s.salesId === req.body?.salesId);
    if (so) {
      so.salesStatus = 2;
      so.status = 'Delivered';
      saveDb();
    }
    res.json({ success: true });
  });
  router.post('/SalesOrder/CancelPackingSlip', (_req, res) => res.json({ success: true }));
  router.post('/SalesOrder/CancelSaleOrder/:id', (req, res) => {
    const db = getDb();
    const so = db.salesOrders.find((s) => s.salesId === req.params.id);
    if (so) {
      so.salesStatus = 4;
      so.status = 'Canceled';
      saveDb();
    }
    res.json({ success: true });
  });
  router.get('/SalesOrder/ExportCsv', (_req, res) => sendCsvDownload(res, 'sales_orders.csv', getDb().salesOrders));
  router.get('/SalesOrder/ExportExcel', (_req, res) => sendExcelDownload(res, 'sales_orders.xlsx', getDb().salesOrders));
  router.get('/SalesOrder/ExportPdf', (_req, res) => sendSimplePdfDownload(res, 'sales_orders.pdf', 'Sales Orders', ['Exported successfully']));

  // ================= MOVEMENT & TRANSFER JOURNALS =================
  router.get('/Journal/GetJournalInfoFromBYOD', (req, res) => {
    const db = getDb();
    const jid = String(req.query.journalId || '');
    const mj = db.movementJournals.find((j) => j.journalId === jid || j.journalNumber === jid);
    const tj = db.transferJournals.find((j) => j.journalId === jid || j.journalNumber === jid);
    res.json({ success: true, data: mj ?? tj ?? null });
  });

  router.get('/MovementJournal', (_req, res) => res.json({ success: true, data: getDb().movementJournals }));
  router.get('/MovementJournal/JournalNames', (_req, res) => {
    res.json({
      success: true,
      data: [
        { journalNameId: 'MOV-ADJ', description: 'Inventory Adjustment' },
        { journalNameId: 'MOV-DMG', description: 'Damaged / Spoilage Write-off' },
      ],
    });
  });
  router.get('/MovementJournal/:id', (req, res) => {
    const mj = getDb().movementJournals.find((j) => String(j.id) === req.params.id || j.journalNumber === req.params.id);
    res.json({ success: true, data: mj ?? null });
  });
  router.post('/MovementJournal', (req, res) => {
    const db = getDb();
    const nextId = Math.max(0, ...db.movementJournals.map((j) => j.id)) + 1;
    const mj = {
      id: nextId,
      journalNumber: `MJ-${String(nextId).padStart(4, '0')}`,
      journalId: `MJ-${String(nextId).padStart(4, '0')}`,
      name: req.body?.name || 'MOV-ADJ',
      description: req.body?.description || '',
      siteId: req.body?.siteId || 'SITE-01',
      wareHouse: req.body?.wareHouse || 'WH-ATRI',
      warehouse: req.body?.wareHouse || 'WH-ATRI',
      status: 'Open',
      posted: false,
      submitted: false,
      createdDateTime: new Date().toISOString(),
      lines: [],
      attachments: [],
    };
    db.movementJournals.unshift(mj);
    saveDb();
    res.json({ success: true, data: mj });
  });
  router.put('/MovementJournal', (req, res) => {
    const db = getDb();
    const mj = db.movementJournals.find((j) => j.id === Number(req.body?.id));
    if (mj) Object.assign(mj, req.body);
    saveDb();
    res.json({ success: true, data: mj });
  });
  router.delete('/MovementJournal/:id', (req, res) => {
    const db = getDb();
    db.movementJournals = db.movementJournals.filter((j) => String(j.id) !== req.params.id);
    saveDb();
    res.json({ success: true });
  });
  router.get('/MovementJournal/Lines/:id', (req, res) => {
    const mj = getDb().movementJournals.find((j) => String(j.id) === req.params.id);
    res.json({ success: true, data: mj?.lines ?? [] });
  });
  router.post('/MovementJournal/Lines', (req, res) => {
    const db = getDb();
    const mj = db.movementJournals.find((j) => String(j.id) === String(req.body?.journalId || req.body?.movementJournalId));
    if (mj) {
      const line = { id: Date.now(), ...req.body };
      mj.lines.push(line);
      saveDb();
      res.json({ success: true, data: line });
      return;
    }
    res.json({ success: true });
  });
  router.put('/MovementJournal/Lines', (req, res) => {
    const db = getDb();
    db.movementJournals.forEach((mj) => {
      const l = mj.lines.find((x: any) => x.id === req.body?.id);
      if (l) Object.assign(l, req.body);
    });
    saveDb();
    res.json({ success: true });
  });
  router.delete('/MovementJournal/Lines/:id', (req, res) => {
    const db = getDb();
    db.movementJournals.forEach((mj) => {
      mj.lines = mj.lines.filter((x: any) => String(x.id) !== req.params.id);
    });
    saveDb();
    res.json({ success: true });
  });
  router.patch('/MovementJournal/Submit/:id', (req, res) => {
    const db = getDb();
    const mj = db.movementJournals.find((j) => String(j.id) === req.params.id);
    if (mj) {
      mj.submitted = true;
      mj.status = 'Submitted';
      saveDb();
    }
    res.json({ success: true });
  });
  router.patch('/MovementJournal/Post/:id', (req, res) => {
    const db = getDb();
    const mj = db.movementJournals.find((j) => String(j.id) === req.params.id);
    if (mj) {
      mj.posted = true;
      mj.status = 'Posted';
      saveDb();
    }
    res.json({ success: true });
  });
  router.patch('/MovementJournal/Reject/:id', (req, res) => {
    const db = getDb();
    const mj = db.movementJournals.find((j) => String(j.id) === req.params.id);
    if (mj) {
      mj.submitted = false;
      mj.status = 'Open';
      saveDb();
    }
    res.json({ success: true });
  });
  router.post('/MovementJournal/ImportLines', upload.single('file'), (_req, res) => res.json({ success: true }));
  router.get('/MovementJournal/Attachments/:id', (req, res) => {
    const mj = getDb().movementJournals.find((j) => String(j.id) === req.params.id);
    res.json({ success: true, data: mj?.attachments ?? [] });
  });
  router.post('/MovementJournal/Attachments', upload.single('file'), (_req, res) => res.json({ success: true }));
  router.get('/MovementJournal/ExportExcel', (req, res) => sendExcelDownload(res, 'movement_journal.xlsx', getDb().movementJournals));
  router.get('/MovementJournal/ExportPdf', (_req, res) => sendSimplePdfDownload(res, 'movement_journal.pdf', 'Movement Journal', ['Generated']));

  // Transfer Journal
  router.get('/TransferJournal', (_req, res) => res.json({ success: true, data: getDb().transferJournals }));
  router.get('/TransferJournal/:id', (req, res) => {
    const tj = getDb().transferJournals.find((j) => String(j.id) === req.params.id || j.journalNumber === req.params.id);
    res.json({ success: true, data: tj ?? null });
  });
  router.post('/TransferJournal', (req, res) => {
    const db = getDb();
    const nextId = Math.max(0, ...db.transferJournals.map((j) => j.id)) + 1;
    const tj = {
      id: nextId,
      journalNumber: `TJ-${String(nextId).padStart(4, '0')}`,
      journalId: `TJ-${String(nextId).padStart(4, '0')}`,
      description: req.body?.description || '',
      transferId: req.body?.transferId || '',
      fromWarehouse: req.body?.fromWarehouse || 'WH-CENT',
      toWarehouse: req.body?.toWarehouse || 'WH-ATRI',
      status: 'Open',
      posted: false,
      createdDateTime: new Date().toISOString(),
      lines: [],
    };
    db.transferJournals.unshift(tj);
    saveDb();
    res.json({ success: true, data: tj });
  });
  router.put('/TransferJournal', (req, res) => {
    const db = getDb();
    const tj = db.transferJournals.find((j) => j.id === Number(req.body?.id));
    if (tj) Object.assign(tj, req.body);
    saveDb();
    res.json({ success: true, data: tj });
  });
  router.delete('/TransferJournal/:id', (req, res) => {
    const db = getDb();
    db.transferJournals = db.transferJournals.filter((j) => String(j.id) !== req.params.id);
    saveDb();
    res.json({ success: true });
  });
  router.patch('/TransferJournal/Post/:id', (req, res) => {
    const db = getDb();
    const tj = db.transferJournals.find((j) => String(j.id) === req.params.id);
    if (tj) {
      tj.posted = true;
      tj.status = 'Posted';
      saveDb();
    }
    res.json({ success: true });
  });
  router.get('/TransferJournal/Lines/:id', (req, res) => {
    const tj = getDb().transferJournals.find((j) => String(j.id) === req.params.id);
    res.json({ success: true, data: tj?.lines ?? [] });
  });
  router.post('/TransferJournal/Lines', (req, res) => {
    const db = getDb();
    const tj = db.transferJournals.find((j) => Number(j.id) === Number(req.body?.transferJournalId));
    if (tj) {
      const line = { id: Date.now(), ...req.body };
      tj.lines.push(line);
      saveDb();
      res.json({ success: true, data: line });
      return;
    }
    res.json({ success: true });
  });
  router.put('/TransferJournal/Lines', (req, res) => {
    const db = getDb();
    db.transferJournals.forEach((tj) => {
      const l = tj.lines.find((x: any) => x.id === req.body?.id);
      if (l) Object.assign(l, req.body);
    });
    saveDb();
    res.json({ success: true });
  });
  router.delete('/TransferJournal/Lines/:id', (req, res) => {
    const db = getDb();
    db.transferJournals.forEach((tj) => {
      tj.lines = tj.lines.filter((x: any) => String(x.id) !== req.params.id);
    });
    saveDb();
    res.json({ success: true });
  });
  router.post('/TransferJournal/ImportLines', upload.single('file'), (_req, res) => res.json({ success: true }));

  return router;
}
