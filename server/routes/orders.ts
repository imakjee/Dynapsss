import path from 'node:path';
import type { Request, Router } from 'express';
import express from 'express';
import multer from 'multer';
import { requireAuth } from '../auth.ts';
import { sendCsvDownload, sendExcelDownload, sendSimplePdfDownload } from '../exportUtils.ts';
import { getDb, saveDb, type UserRecord } from '../store.ts';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

function normalizeToId(raw: unknown): string {
  const s = String(raw ?? '').trim().toUpperCase();
  if (!s) return '';
  const m = s.match(/^(?:TO-?)?0*(\d+)$/i);
  if (m) return `TO-${m[1]}`;
  return s;
}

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
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const nowIso = new Date().toISOString();
    const num = `TO-${String(db.toCreations.length + 102).padStart(6, '0')}`;
    const fromWh = req.body?.fromWarehouse || 'WH-CENT';
    const toWh = req.body?.toWarehouse || 'WH-ATRI';
    const rec = {
      transferId: num,
      transferNumber: num,
      fromWarehouse: fromWh,
      toWarehouse: toWh,
      status: 'Created',
      shipDate: '',
      receiptDate: '',
      receiveDate: '',
      createdDate: nowIso.slice(0, 10),
      createdBy: user.username,
      modifiedBy: user.username,
      remarksShipped: req.body?.remarksShipped || '',
      remarksReceived: '',
      createdDateTime: nowIso,
      lines: [],
      tempLines: [],
    };
    db.toCreations.unshift(rec);
    const nextToId = Math.max(0, ...db.transferOrders.map((t) => Number(t.id) || 0)) + 1;
    db.transferOrders.unshift({
      id: nextToId,
      transferId: num,
      transferNumber: num,
      inventLocationIdFrom: fromWh,
      inventLocationIdTo: toWh,
      fromWarehouse: fromWh,
      toWarehouse: toWh,
      transferStatus: 'Created',
      status: 'Created',
      journalId: '',
      postingDate: '',
      shipDate: '',
      receiveDate: '',
      remarksShipped: rec.remarksShipped,
      remarksReceived: '',
      gmRemarks: rec.remarksShipped,
      backJobStatus: 'Pending',
      createdBy: user.username,
      createdAt: nowIso,
      modifiedBy: user.username,
      modifiedAt: nowIso,
      lines: [],
      logs: [{ id: 1, action: 'Created', user: user.username, timestamp: nowIso, notes: '' }],
    });
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.put('/ToCreation', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.body?.transferId || req.body?.transferNumber);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
    if (rec) Object.assign(rec, req.body);
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.delete('/ToCreation', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.query.TransferId || req.query.transferId);
    db.toCreations = db.toCreations.filter(
      (t) => normalizeToId(t.transferId) !== target && normalizeToId(t.transferNumber) !== target
    );
    saveDb();
    res.json({ success: true });
  });

  router.get('/ToCreation/TOCreationLines', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.query.TransferId || req.query.transferId);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
    res.json({ success: true, data: rec?.lines ?? [] });
  });

  router.post('/ToCreation/TOCreationLines', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.body?.transferId || req.body?.transferNumber);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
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
      const toRec = db.transferOrders.find((t) => normalizeToId(t.transferId) === target);
      if (toRec) {
        toRec.lines.push({ ...line, qtyShipped: line.qtyTransfer });
      }
      saveDb();
      res.json({ success: true, data: line });
      return;
    }
    res.status(404).json({ success: false, message: 'Transfer order not found.' });
  });

  router.put('/ToCreation/TOCreationLines', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.body?.transferId || req.body?.transferNumber);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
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
    const target = normalizeToId(req.query.transferNumber || req.query.TransferId);
    const ids: number[] = (Array.isArray(req.body) ? req.body : []).map(Number);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
    if (rec) {
      rec.lines = rec.lines.filter((l: any) => !ids.includes(Number(l.id)));
      saveDb();
    }
    res.json({ success: true });
  });

  router.get('/ToCreation/TempToCreationLines', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.query.transferId);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
    res.json({ success: true, data: rec?.tempLines ?? [] });
  });

  router.post('/ToCreation/TempToCreationLines', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.body?.transferId);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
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
      const l = (t.tempLines || []).find((x: any) => Number(x.id) === Number(req.body?.id));
      if (l) Object.assign(l, req.body);
    });
    saveDb();
    res.json({ success: true });
  });

  router.delete('/ToCreation/TempToCreationLines', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.query.transferId);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
    if (rec) {
      rec.tempLines = [];
      saveDb();
    }
    res.json({ success: true });
  });

  router.post('/ToCreation/TempToCreationLines/Copy', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.query.transferId);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
    if (rec && rec.tempLines?.length) {
      rec.lines.push(...rec.tempLines.map((l: any, idx: number) => ({ ...l, id: Date.now() + idx })));
      rec.tempLines = [];
      saveDb();
    }
    res.json({ success: true });
  });

  router.post('/ToCreation/Ship', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const target = normalizeToId(req.body?.transferId || req.body?.transferNumber);
    const today = new Date().toISOString().slice(0, 10);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
    if (rec) {
      rec.status = 'Shipped';
      rec.shipDate = today;
      rec.modifiedBy = user.username;
    }
    const toRec = db.transferOrders.find((t) => normalizeToId(t.transferId) === target);
    if (toRec) {
      toRec.status = 'Shipped';
      toRec.transferStatus = 'Shipped';
      toRec.shipDate = today;
      toRec.postingDate = new Date().toISOString();
      toRec.modifiedBy = user.username;
      toRec.modifiedAt = new Date().toISOString();
    }
    saveDb();
    res.json({ success: true });
  });

  router.post('/ToCreation/Receive', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const target = normalizeToId(req.body?.transferId || req.body?.transferNumber);
    const today = new Date().toISOString().slice(0, 10);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
    if (rec) {
      rec.status = 'Received';
      rec.receiveDate = today;
      rec.receiptDate = today;
      rec.remarksReceived = req.body?.remarks || '';
      rec.modifiedBy = user.username;
    }
    const toRec = db.transferOrders.find((t) => normalizeToId(t.transferId) === target);
    if (toRec) {
      toRec.status = 'Received';
      toRec.transferStatus = 'Received';
      toRec.receiveDate = today;
      toRec.remarksReceived = req.body?.remarks || '';
      toRec.modifiedBy = user.username;
      toRec.modifiedAt = new Date().toISOString();
    }
    saveDb();
    res.json({ success: true });
  });

  router.post('/ToCreation/Import', upload.single('file'), (_req, res) => res.json({ success: true }));
  router.post('/ToCreation/ImportLines', upload.single('file'), (_req, res) => res.json({ success: true }));
  router.get('/ToCreation/GetTransferOrderInfoFromBYOD', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.query.transferId);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target);
    if (!rec) {
      res.status(404).json({ message: 'Transfer order not found in BYOD.' });
      return;
    }
    const statusMap: Record<string, number> = { Created: 0, Shipped: 1, Received: 2 };
    res.json({
      header: {
        transferId: rec.transferId,
        inventLocationIdFrom: rec.fromWarehouse,
        inventLocationIdTo: rec.toWarehouse,
        transferStatus: typeof rec.status === 'number' ? rec.status : (statusMap[rec.status] ?? 0),
        shipDate: rec.shipDate || '',
        receiveDate: rec.receiveDate || rec.receiptDate || '',
      },
      lines: (rec.lines || []).map((l: any, idx: number) => ({
        lineNum: l.lineNum ?? idx + 1,
        transferId: rec.transferId,
        itemId: l.itemID || l.itemId,
        barcode: l.barcode || '',
        qtyTransfer: Number(l.qtyTransfer ?? 0),
        shipDate: rec.shipDate || '',
        receiveDate: rec.receiveDate || rec.receiptDate || '',
        itemName: l.itemName || '',
        returnAction: l.returnAction || '',
      })),
    });
  });
  router.get('/ToCreation/GetMetaTransferOrderInfoFromBYOD', (_req, res) => {
    res.json({ success: true, data: getDb().toCreations });
  });
  router.get('/ToCreation/ExportCsv', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.query.transferId);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target);
    sendCsvDownload(res, 'transfer_order.csv', rec?.lines ?? db.toCreations);
  });
  router.get('/ToCreation/ExportExcel', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.query.transferId);
    const rec = db.toCreations.find((t) => normalizeToId(t.transferId) === target);
    sendExcelDownload(res, 'transfer_order.xlsx', rec?.lines ?? db.toCreations);
  });
  router.get('/ToCreation/ExportPdf', (req, res) => {
    const tid = String(req.query.transferId || 'TO');
    sendSimplePdfDownload(res, `transfer_${tid}.pdf`, `Transfer Order ${tid}`, ['Status: Active']);
  });
  router.get('/ToCreation/:id', (req, res) => {
    const db = getDb();
    const target = normalizeToId(req.query.TransferId || req.params.id);
    const rec = db.toCreations.find(
      (t) => normalizeToId(t.transferId) === target || normalizeToId(t.transferNumber) === target
    );
    res.json({ success: true, data: rec ?? null });
  });

  // ================= TRANSFER ORDER RECEIVING =================
  const findToOrder = (idOrNum: unknown) => {
    const raw = String(idOrNum ?? '').trim();
    const norm = normalizeToId(raw);
    return getDb().transferOrders.find(
      (t) => String(t.id) === raw || normalizeToId(t.transferId) === norm || normalizeToId(t.transferNumber) === norm
    );
  };

  router.get('/TransferOrder', (_req, res) => res.json({ success: true, data: getDb().transferOrders }));
  router.get('/TransferOrder/New', (_req, res) => res.json({ success: true, data: getDb().transferOrders }));
  router.get('/TransferOrder/ItemsMetaInfo', (_req, res) => {
    const items = getDb().products.map((p) => ({
      ...p,
      itemID: p.item,
      itemId: p.item,
      packagingQty: 1,
    }));
    res.json({ success: true, data: items });
  });
  router.get('/TransferOrder/ItemInfo', (req, res) => {
    const q = String(req.query.ItemID || '').trim().toLowerCase();
    const prod = getDb().products.find((p) => p.item.toLowerCase() === q || p.barcode.toLowerCase() === q);
    if (!prod) {
      res.status(404).json({ success: false, message: 'Item not found.' });
      return;
    }
    res.json({
      success: true,
      data: {
        ...prod,
        itemID: prod.item,
        itemId: prod.item,
        packagingQty: 1,
      },
    });
  });
  router.get('/TransferOrder/ToReceivingLines', (req, res) => {
    const to = findToOrder(req.query.ToId);
    res.json({ success: true, data: to?.lines ?? [] });
  });
  router.post('/TransferOrder/Submit', (req, res) => {
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const to = findToOrder(req.query.ToId);
    if (to) {
      to.status = 'Submitted';
      to.transferStatus = 'Submitted';
      to.modifiedBy = user.username;
      to.modifiedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ success: true });
  });
  router.post('/TransferOrder/Approve', (req, res) => {
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const to = findToOrder(req.query.ToId);
    if (to) {
      to.status = 'Approved';
      to.transferStatus = 'Approved';
      to.modifiedBy = user.username;
      to.modifiedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ success: true });
  });
  router.post('/TransferOrder/Post', (req, res) => {
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const ids = Array.isArray(req.body) ? req.body : [req.query.ToId || req.body?.toId].filter(Boolean);
    for (const id of ids) {
      const to = findToOrder(id);
      if (to) {
        to.status = 'Posted';
        to.transferStatus = 'Posted';
        to.modifiedBy = user.username;
        to.modifiedAt = new Date().toISOString();
      }
    }
    saveDb();
    res.json({ success: true });
  });
  router.post('/TransferOrder/CompleteTransferOrder', (req, res) => {
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const to = findToOrder(req.body?.transferOrderId || req.query.ToId);
    if (to) {
      to.status = 'Completed';
      to.transferStatus = 'Completed';
      to.modifiedBy = user.username;
      to.modifiedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ success: true });
  });
  router.post('/TransferOrder/Receiving', (req, res) => {
    const to = findToOrder(req.body?.toId || req.body?.transferId || req.query.ToId);
    if (to) {
      if (req.body?.itemId && req.body?.receivedQuantity != null) {
        const line = to.lines.find((l: any) => l.itemId === req.body.itemId || l.itemID === req.body.itemId);
        if (line) {
          line.qtyReceived = Number(req.body.receivedQuantity);
        }
      } else {
        to.status = 'Received';
        to.transferStatus = 'Received';
      }
      to.modifiedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ success: true });
  });
  router.put('/TransferOrder/ReceivingQuantity', (req, res) => {
    const db = getDb();
    db.transferOrders.forEach((to) => {
      const line = to.lines.find(
        (l: any) =>
          (req.body?.id != null && Number(l.id) === Number(req.body.id)) ||
          (req.body?.itemId && (l.itemId === req.body.itemId || l.itemID === req.body.itemId))
      );
      if (line) line.qtyReceived = Number(req.body?.qtyReceived ?? req.body?.quantity ?? line.qtyReceived);
    });
    saveDb();
    res.json({ success: true });
  });
  router.get('/TransferOrder/JobError', (_req, res) => res.json({ success: true, data: [] }));
  router.get('/TransferOrder/Attachment/:id', (req, res) =>
    sendSimplePdfDownload(res, `attachment_${req.params.id}.pdf`, `Transfer Order ${req.params.id} Attachment`, ['Supporting dispatch document'])
  );
  router.get('/TransferOrder/ApprovedByReport/:id', (req, res) =>
    sendSimplePdfDownload(res, `approved_${req.params.id}.pdf`, `Transfer Order ${req.params.id}`, ['Approved & Verified'])
  );
  router.get('/TransferOrder/DeltaReport/:id', (req, res) =>
    sendSimplePdfDownload(res, `delta_${req.params.id}.pdf`, `Delta Report ${req.params.id}`, ['Zero discrepancy'])
  );
  router.post('/TransferOrder/ExportCsv', (_req, res) => sendCsvDownload(res, 'transfer_orders.csv', getDb().transferOrders));
  router.post('/TransferOrder/ExportExcel', (_req, res) => sendExcelDownload(res, 'transfer_orders.xlsx', getDb().transferOrders));
  router.post('/TransferOrder/ToReceivingLines/ExportCsv', (req, res) => {
    const to = findToOrder(req.query.ToId);
    sendCsvDownload(res, 'to_lines.csv', to?.lines ?? []);
  });
  router.post('/TransferOrder/ToReceivingLines/ExportExcel', (req, res) => {
    const to = findToOrder(req.query.ToId);
    sendExcelDownload(res, 'to_lines.xlsx', to?.lines ?? []);
  });

  // ================= PURCHASE ORDERS =================
  const findPo = (idOrPurchId: unknown) => {
    const key = String(idOrPurchId ?? '').trim();
    return getDb().purchaseOrders.find((p) => String(p.id) === key || p.purchId === key);
  };

  router.get('/PurchaseOrder', (_req, res) => res.json({ success: true, data: getDb().purchaseOrders }));
  router.get('/PurchaseOrder/Lines', (req, res) => {
    const po = findPo(req.query.Id);
    res.json({ success: true, data: po?.lines ?? [] });
  });
  router.post('/PurchaseOrder/Submit', (req, res) => {
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const po = findPo(req.query.Id);
    if (po) {
      po.status = 'Submitted';
      po.modifiedBy = user.username;
      po.modifiedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ success: true });
  });
  router.post('/PurchaseOrder/Post', (req, res) => {
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const po = findPo(req.query.Id);
    if (po) {
      po.status = 'Posted';
      po.modifiedBy = user.username;
      po.modifiedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ success: true });
  });
  router.put('/PurchaseOrder/ReceivingQuantity', (req, res) => {
    const db = getDb();
    db.purchaseOrders.forEach((po) => {
      const line = po.lines.find(
        (l: any) =>
          (req.body?.id != null && Number(l.id) === Number(req.body.id)) ||
          (req.body?.itemId && l.itemId === req.body.itemId)
      );
      if (line) {
        const qty = Number(req.body?.quantityReceived ?? req.body?.receivedQty ?? req.body?.quantity ?? line.quantityReceived ?? 0);
        line.quantityReceived = qty;
        line.receivedQty = qty;
        line.remainQty = Math.max(0, Number(line.quantityOrdered ?? line.orderedQty ?? 0) - qty);
      }
    });
    saveDb();
    res.json({ success: true });
  });
  router.get('/PurchaseOrder/GetPurchaseOrderInfoFromBYOD', (req, res) => {
    const po = findPo(req.query.poId);
    if (!po) {
      res.status(404).json({ message: 'Purchase order not found in BYOD.' });
      return;
    }
    res.json({
      header: {
        purchId: po.purchId,
        inventSiteId: po.siteId || 'SITE-01',
        vendorID: po.vendorAccount || po.vendorID || 'VND-1001',
        vendorName: po.vendorName || '',
        vendorAddress: po.vendorAddress || 'Karachi, Pakistan',
        storeAddress: po.storeAddress || 'Central Warehouse Hub',
        dateTimeCreated: po.createdAt || new Date().toISOString(),
        purchaseType: po.purchaseType ?? 3,
        documentStatus: po.documentStatus ?? 1,
        interCompanySalesId: po.interCompanySalesId || '',
      },
      packingSlips:
        Array.isArray(po.packingSlips) && po.packingSlips.length > 0
          ? po.packingSlips
          : [
              {
                recid: po.id,
                purchId: po.purchId,
                packingSlipId: `GRN-${po.purchId}`,
                purchaseType: po.purchaseType ?? 3,
                deliveryDate: po.deliveryDate || new Date().toISOString().slice(0, 10),
                changedBy: po.modifiedBy || po.createdBy || 'admin',
                changedDateTime: po.modifiedAt || new Date().toISOString(),
              },
            ],
    });
  });
  router.get('/PurchaseOrder/GetPoReceiptItemsFromBYOD', (req, res) => {
    const po = findPo(req.query.recId);
    const lines = (po?.lines ?? []).map((l: any, idx: number) => ({
      purchId: po?.purchId || '',
      lineNum: l.lineNumber ?? idx + 1,
      itemId: l.itemId,
      itemDescription: l.itemName || '',
      ordered: Number(l.quantityOrdered ?? l.orderedQty ?? 0),
      qty: Number(l.quantityReceived ?? l.receivedQty ?? 0),
      retailPrice: Number(l.retailPrice ?? l.unitPrice ?? 0),
      uom: l.uom || 'PCS',
      packing: l.packing ?? 1,
      source: 'Local',
      origin: 'Pakistan',
      costledgervoucher: `CLV-${po?.purchId || '001'}`,
    }));
    res.json(lines);
  });
  router.get('/PurchaseOrder/GetPackingSlipDocumentsFromBYOD', (_req, res) => res.json([]));
  router.get('/PurchaseOrder/GetPackingSlipInvoice', (req, res) =>
    sendSimplePdfDownload(res, 'packing_slip_invoice.pdf', 'Packing Slip Invoice', [
      `Branch: ${String(req.query.branch || 'All')}`,
      `Document: ${String(req.query.fileUrl || 'GRN')}`,
    ])
  );
  router.post('/PurchaseOrder/ExportCsv', (_req, res) => sendCsvDownload(res, 'purchase_orders.csv', getDb().purchaseOrders));
  router.post('/PurchaseOrder/ExportExcel', (_req, res) => sendExcelDownload(res, 'purchase_orders.xlsx', getDb().purchaseOrders));
  router.post('/PurchaseOrder/Lines/ExportCsv', (req, res) => {
    const po = findPo(req.query.Id);
    sendCsvDownload(res, 'po_lines.csv', po?.lines ?? []);
  });
  router.post('/PurchaseOrder/Lines/ExportExcel', (req, res) => {
    const po = findPo(req.query.Id);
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
      const prod = db.products.find((p) => p.item === req.body?.itemId || p.barcode === req.body?.itemId);
      const nextLineNum =
        req.body?.lineNum != null ? Number(req.body.lineNum) : Math.max(0, ...so.lines.map((l: any) => Number(l.lineNum) || 0)) + 1;
      const line = {
        ...req.body,
        id: Date.now(),
        lineNum: nextLineNum,
        itemId: prod?.item || req.body?.itemId,
        itemName: prod?.itemName || req.body?.itemName || '',
        salesQty: Number(req.body?.salesQty ?? 1),
      };
      so.lines.push(line);
      saveDb();
      res.json({ success: true, data: line });
      return;
    }
    res.status(404).json({ success: false, message: 'Sales order not found' });
  });

  router.put('/SalesOrder/SaleOrderLines/:salesId/:lineNum', (req, res) => {
    const db = getDb();
    const so = db.salesOrders.find((s) => s.salesId === req.params.salesId);
    const l = so?.lines.find((x: any) => String(x.lineNum) === req.params.lineNum || String(x.id) === req.params.lineNum);
    if (l) {
      Object.assign(l, req.body);
      saveDb();
    }
    res.json({ success: true, data: l });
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
    if (Array.isArray(req.body)) {
      const targets = req.body.map(Number);
      const so = db.salesOrders.find((s) => s.salesId === req.params.id);
      if (so) {
        so.lines = so.lines.filter((x: any) => !targets.includes(Number(x.lineNum)) && !targets.includes(Number(x.id)));
      }
    } else {
      db.salesOrders.forEach((so) => {
        so.lines = so.lines.filter((x: any) => String(x.id) !== req.params.id);
      });
    }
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
    const journal = mj ?? tj;
    if (!journal) {
      res.status(404).json({ message: 'Journal not found in BYOD.' });
      return;
    }
    res.json({
      header: {
        journalId: journal.journalNumber || journal.journalId,
        journalNameId: journal.journalNameId || journal.name || 'TRN-WH',
        description: journal.description || '',
        inventSiteId: journal.siteId || 'SITE-01',
        inventLocationId: journal.wareHouse || journal.warehouse || journal.fromWarehouse || 'WH-ATRI',
        status: journal.posted ? 'Posted' : 'Open',
      },
      lines: (journal.lines || []).map((l: any, idx: number) => ({
        lineNum: l.lineNumber ?? idx + 1,
        itemId: l.itemId,
        barcode: l.barcode || '',
        itemName: l.itemName || '',
        fromWarehouse: journal.fromWarehouse || journal.wareHouse || '',
        toWarehouse: journal.toWarehouse || '',
        qty: Number(l.qty ?? 0),
        unit: l.unit || 'PCS',
        retailPrice: Number(l.costPrice ?? l.retailPrice ?? 0),
        createdDate: l.createdAt || journal.createdAt || new Date().toISOString(),
        inventOnHand: 0,
        counted: Number(l.qty ?? 0),
      })),
    });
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
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const nowIso = new Date().toISOString();
    const nextId = Math.max(0, ...db.movementJournals.map((j) => Number(j.id) || 0)) + 1;
    const mj = {
      id: nextId,
      journalNumber: `MJ-${String(nextId).padStart(4, '0')}`,
      journalId: `MJ-${String(nextId).padStart(4, '0')}`,
      journalNameId: req.body?.name || 'MOV-ADJ',
      name: req.body?.name || 'MOV-ADJ',
      description: req.body?.description || '',
      siteId: req.body?.siteId || 'SITE-01',
      wareHouse: req.body?.wareHouse || 'WH-ATRI',
      warehouse: req.body?.wareHouse || 'WH-ATRI',
      status: 0,
      numOfLines: 0,
      posted: false,
      submitted: false,
      createdBy: user.username,
      createdAt: nowIso,
      createdDateTime: nowIso,
      updatedAt: nowIso,
      lines: [],
      attachments: [],
    };
    db.movementJournals.unshift(mj);
    saveDb();
    res.json({ success: true, data: mj });
  });
  router.put('/MovementJournal', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const mj = db.movementJournals.find((j) => Number(j.id) === Number(req.body?.id));
    if (mj) {
      Object.assign(mj, req.body);
      if (req.body?.name) mj.journalNameId = req.body.name;
      mj.updatedBy = user.username;
      mj.updatedAt = new Date().toISOString();
      saveDb();
    }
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
      const prod = db.products.find((p) => p.item === req.body?.itemId || p.barcode === req.body?.itemId);
      const qty = Number(req.body?.qty ?? req.body?.quantity ?? 1);
      const line = {
        id: Date.now(),
        journalId: mj.id,
        movementJournalId: mj.id,
        lineNumber: mj.lines.length + 1,
        itemId: prod?.item || req.body?.itemId,
        itemName: prod?.itemName || req.body?.itemName || '',
        barcode: prod?.barcode || '',
        unit: prod?.uom || req.body?.unit || 'PCS',
        qty,
        costPrice: prod?.cost ?? 0,
        lineAmount: (prod?.cost ?? 0) * qty,
        createdAt: new Date().toISOString(),
      };
      mj.lines.push(line);
      mj.numOfLines = mj.lines.length;
      mj.updatedAt = new Date().toISOString();
      saveDb();
      res.json({ success: true, data: line });
      return;
    }
    res.json({ success: true });
  });
  router.put('/MovementJournal/Lines', (req, res) => {
    const db = getDb();
    db.movementJournals.forEach((mj) => {
      const l = mj.lines.find((x: any) => Number(x.id) === Number(req.body?.id));
      if (l) Object.assign(l, req.body);
    });
    saveDb();
    res.json({ success: true });
  });
  router.delete('/MovementJournal/Lines/:id', (req, res) => {
    const db = getDb();
    db.movementJournals.forEach((mj) => {
      mj.lines = mj.lines.filter((x: any) => String(x.id) !== req.params.id);
      mj.numOfLines = mj.lines.length;
    });
    saveDb();
    res.json({ success: true });
  });
  router.patch('/MovementJournal/Submit/:id', (req, res) => {
    const db = getDb();
    const user = (req as unknown as { currentUser: UserRecord }).currentUser;
    const mj = db.movementJournals.find((j) => String(j.id) === req.params.id);
    if (mj) {
      mj.submitted = true;
      mj.submittedBy = user.username;
      mj.status = 1;
      mj.updatedBy = user.username;
      mj.updatedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ success: true });
  });
  router.patch('/MovementJournal/Post/:id', (req, res) => {
    const db = getDb();
    const user = (req as unknown as { currentUser: UserRecord }).currentUser;
    const mj = db.movementJournals.find((j) => String(j.id) === req.params.id);
    if (mj) {
      mj.posted = true;
      mj.postedBy = user.username;
      mj.status = 2;
      mj.updatedBy = user.username;
      mj.updatedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ success: true });
  });
  router.patch('/MovementJournal/Reject/:id', (req, res) => {
    const db = getDb();
    const user = (req as unknown as { currentUser: UserRecord }).currentUser;
    const mj = db.movementJournals.find((j) => String(j.id) === req.params.id);
    if (mj) {
      mj.submitted = false;
      mj.status = 0;
      mj.updatedBy = user.username;
      mj.updatedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ success: true });
  });
  router.post('/MovementJournal/ImportLines', upload.single('file'), (_req, res) => res.json({ success: true }));
  router.get('/MovementJournal/Attachments/:id', (req, res) => {
    const mj = getDb().movementJournals.find((j) => String(j.id) === req.params.id);
    res.json({ success: true, data: mj?.attachments ?? [] });
  });
  router.post('/MovementJournal/Attachments', upload.any(), (req, res) => {
    const db = getDb();
    const jid = req.body?.journalId || req.body?.movementJournalId;
    const mj = db.movementJournals.find((j) => String(j.id) === String(jid));
    const files = Array.isArray(req.files) ? req.files : [];
    if (mj && files.length > 0) {
      mj.attachments = mj.attachments || [];
      for (const f of files) {
        mj.attachments.push({
          id: Date.now(),
          fileName: f.originalname,
          name: f.originalname,
          size: f.size,
          uploadedAt: new Date().toISOString(),
        });
      }
      saveDb();
    }
    res.json({ success: true, data: mj?.attachments ?? [] });
  });
  router.get('/MovementJournal/AttachmentFile/:fileName', (req, res) => {
    const safeName = path.basename(String(req.params.fileName || 'attachment.pdf'));
    sendSimplePdfDownload(res, safeName.endsWith('.pdf') ? safeName : `${safeName}.pdf`, `Movement Journal Attachment: ${safeName}`, [
      'Uploaded journal supporting file',
    ]);
  });
  router.get('/MovementJournal/ExportCsv', (req, res) => {
    const db = getDb();
    const mj = req.query.id ? db.movementJournals.find((j) => String(j.id) === String(req.query.id)) : null;
    sendCsvDownload(res, 'movement_journal.csv', mj ? mj.lines : db.movementJournals);
  });
  router.get('/MovementJournal/ExportExcel', (req, res) => {
    const db = getDb();
    const mj = req.query.id ? db.movementJournals.find((j) => String(j.id) === String(req.query.id)) : null;
    sendExcelDownload(res, 'movement_journal.xlsx', mj ? mj.lines : db.movementJournals);
  });
  router.get('/MovementJournal/ExportPdf', (req, res) =>
    sendSimplePdfDownload(res, 'movement_journal.pdf', `Movement Journal ${req.query.id ? `#${req.query.id}` : ''}`, ['Generated'])
  );

  // Transfer Journal
  router.get('/TransferJournal', (_req, res) => res.json({ success: true, data: getDb().transferJournals }));
  router.get('/TransferJournal/ExportPdf', (req, res) =>
    sendSimplePdfDownload(res, 'transfer_journal.pdf', `Transfer Journal ${req.query.id ? `#${req.query.id}` : ''}`, ['Generated'])
  );
  router.get('/TransferJournal/ExportExcel', (req, res) => {
    const db = getDb();
    const tj = req.query.id ? db.transferJournals.find((j) => String(j.id) === String(req.query.id)) : null;
    sendExcelDownload(res, 'transfer_journal.xlsx', tj ? tj.lines : db.transferJournals);
  });
  router.get('/TransferJournal/ExportCsv', (req, res) => {
    const db = getDb();
    const tj = req.query.id ? db.transferJournals.find((j) => String(j.id) === String(req.query.id)) : null;
    sendCsvDownload(res, 'transfer_journal.csv', tj ? tj.lines : db.transferJournals);
  });
  router.get('/TransferJournal/:id', (req, res) => {
    const tj = getDb().transferJournals.find((j) => String(j.id) === req.params.id || j.journalNumber === req.params.id);
    res.json({ success: true, data: tj ?? null });
  });
  router.post('/TransferJournal', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const nowIso = new Date().toISOString();
    const nextId = Math.max(0, ...db.transferJournals.map((j) => Number(j.id) || 0)) + 1;
    const tj = {
      id: nextId,
      journalNumber: `TJ-${String(nextId).padStart(4, '0')}`,
      journalId: `TJ-${String(nextId).padStart(4, '0')}`,
      name: 'TRN-WH',
      description: req.body?.description || '',
      transferId: req.body?.transferId || '',
      fromWarehouse: req.body?.fromWarehouse || 'WH-CENT',
      toWarehouse: req.body?.toWarehouse || 'WH-ATRI',
      status: 0,
      numOfLines: 0,
      posted: false,
      createdBy: user.username,
      createdByName: user.fullName,
      createdAt: nowIso,
      createdDateTime: nowIso,
      postedBy: '',
      postedByName: '',
      updatedBy: user.username,
      updatedByName: user.fullName,
      updatedAt: nowIso,
      lines: [],
    };
    db.transferJournals.unshift(tj);
    saveDb();
    res.json({ success: true, data: tj });
  });
  router.put('/TransferJournal', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const tj = db.transferJournals.find((j) => Number(j.id) === Number(req.body?.id));
    if (tj) {
      Object.assign(tj, req.body);
      tj.updatedBy = user.username;
      tj.updatedByName = user.fullName;
      tj.updatedAt = new Date().toISOString();
      saveDb();
    }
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
    const user = (req as unknown as { currentUser: UserRecord }).currentUser;
    const tj = db.transferJournals.find((j) => String(j.id) === req.params.id);
    if (tj) {
      tj.posted = true;
      tj.status = 1;
      tj.postedBy = user.username;
      tj.postedByName = user.fullName;
      tj.updatedBy = user.username;
      tj.updatedAt = new Date().toISOString();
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
    const tj = db.transferJournals.find((j) => Number(j.id) === Number(req.body?.transferJournalId || req.body?.journalId));
    if (tj) {
      const prod = db.products.find((p) => p.item === req.body?.itemId || p.barcode === req.body?.itemId);
      const quantity = Number(req.body?.quantity ?? req.body?.qty ?? 1);
      const nowIso = new Date().toISOString();
      const line = {
        id: Date.now(),
        lineNumber: tj.lines.length + 1,
        transferJournalId: tj.id,
        itemId: prod?.item || req.body?.itemId,
        itemName: prod?.itemName || req.body?.itemName || '',
        barcode: prod?.barcode || '',
        unit: prod?.uom || req.body?.unit || 'PCS',
        qty: quantity,
        quantity,
        price: prod?.price ?? 0,
        createdAt: nowIso,
      };
      tj.lines.push(line);
      tj.numOfLines = tj.lines.length;
      tj.updatedAt = nowIso;
      saveDb();
      res.json({ success: true, data: line });
      return;
    }
    res.json({ success: true });
  });
  router.put('/TransferJournal/Lines', (req, res) => {
    const db = getDb();
    db.transferJournals.forEach((tj) => {
      const l = tj.lines.find((x: any) => Number(x.id) === Number(req.body?.id));
      if (l) {
        Object.assign(l, req.body);
        if (req.body?.quantity != null) l.qty = Number(req.body.quantity);
        if (req.body?.qty != null && req.body?.quantity == null) l.quantity = Number(req.body.qty);
      }
    });
    saveDb();
    res.json({ success: true });
  });
  router.delete('/TransferJournal/Lines/:id', (req, res) => {
    const db = getDb();
    db.transferJournals.forEach((tj) => {
      tj.lines = tj.lines.filter((x: any) => String(x.id) !== req.params.id);
      tj.numOfLines = tj.lines.length;
    });
    saveDb();
    res.json({ success: true });
  });
  router.post('/TransferJournal/ImportLines', upload.single('file'), (_req, res) => res.json({ success: true }));

  return router;
}
