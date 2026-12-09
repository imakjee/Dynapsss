import crypto from 'node:crypto';
import type { Request, Response, Router } from 'express';
import express from 'express';
import multer from 'multer';
import { hashPassword, requireAuth } from '../auth.ts';
import { sendCsvDownload } from '../exportUtils.ts';
import { getDb, saveDb, type UserRecord } from '../store.ts';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

function sanitizeUser(u: UserRecord) {
  const db = getDb();
  return {
    userId: u.userId,
    userInfoId: u.userId,
    username: u.username,
    userName: u.username,
    adAccountName: u.username,
    fullName: u.fullName,
    email: u.email,
    userStatus: u.isActive ? 'Active' : 'Inactive',
    isActive: u.isActive,
    isFranchiseUser: u.isFranchiseUser,
    domainId: u.domainId,
    roleIds: u.roleIds,
    roles: db.roles.filter((r) => u.roleIds.includes(r.roleId)),
    storeIds: u.storeIds,
    stores: db.stores.filter((s) => u.storeIds.includes(s.storeId)),
    sections: u.sections,
    twoFactorEnabled: u.twoFactorEnabled,
    createdAt: u.createdAt,
  };
}

export function createAdminRouter(): Router {
  const router = express.Router();
  router.use(requireAuth);

  // --- Users ---
  router.get('/Users', (_req, res) => {
    const db = getDb();
    res.json({ success: true, data: db.users.map(sanitizeUser) });
  });

  router.post('/Users', (req, res) => {
    const db = getDb();
    const username = String(req.body?.username || req.body?.userName || '').trim();
    const password = String(req.body?.password || '').trim();
    if (!username) {
      res.status(400).json({ success: false, message: 'Username is required.' });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      res.status(409).json({ success: false, message: 'Username already exists.' });
      return;
    }
    const newUser: UserRecord = {
      userId: `usr-${crypto.randomUUID().slice(0, 8)}`,
      username,
      fullName: String(req.body?.fullName || username).trim(),
      email: String(req.body?.email || `${username}@dynopass.local`).trim(),
      passwordHash: hashPassword(password || crypto.randomBytes(12).toString('hex')),
      isActive: req.body?.isActive !== false,
      isFranchiseUser: Boolean(req.body?.isFranchiseUser),
      domainId: req.body?.domainId,
      roleIds: Array.isArray(req.body?.roleIds) ? req.body.roleIds : ['role-operator'],
      storeIds: Array.isArray(req.body?.storeIds) ? req.body.storeIds : [],
      sections: Array.isArray(req.body?.sections) ? req.body.sections : [],
      twoFactorEnabled: false,
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);
    saveDb();
    res.json({ success: true, data: sanitizeUser(newUser) });
  });

  router.delete('/Users', (req, res) => {
    const db = getDb();
    const ids: string[] = Array.isArray(req.body) ? req.body : [req.body?.userId].filter(Boolean);
    db.users = db.users.filter((u) => !ids.includes(u.userId) || u.username.toLowerCase() === 'admin');
    saveDb();
    res.json({ success: true });
  });

  router.put('/Users/:id/franchise', (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.userId === req.params.id);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }
    user.isFranchiseUser = Boolean(req.body?.isFranchiseUser);
    saveDb();
    res.json({ success: true, data: sanitizeUser(user) });
  });

  router.get('/Users/:id/roles', (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.userId === req.params.id);
    const roles = user ? db.roles.filter((r) => user.roleIds.includes(r.roleId)) : [];
    res.json({ success: true, data: roles });
  });

  router.put('/Users/:id/roles/bulk', (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.userId === req.params.id);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }
    const roleIds = Array.isArray(req.body) ? req.body : Array.isArray(req.body?.roleIds) ? req.body.roleIds : [];
    user.roleIds = roleIds.map(String);
    saveDb();
    res.json({ success: true });
  });

  router.get('/Users/:id/stores', (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.userId === req.params.id);
    const stores = user
      ? db.stores.filter((s) => user.storeIds.includes(s.storeId) || user.storeIds.includes(s.storeName))
      : [];
    res.json({ success: true, data: stores });
  });

  router.put('/Users/:id/stores/bulk', (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.userId === req.params.id);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }
    const rawList = Array.isArray(req.body) ? req.body : Array.isArray(req.body?.storeIds) ? req.body.storeIds : [];
    const mapped = rawList.map((val: unknown) => {
      const sVal = String(val);
      const found = db.stores.find((s) => s.storeId === sVal || s.storeName === sVal);
      return found ? found.storeId : sVal;
    });
    user.storeIds = mapped;
    saveDb();
    res.json({ success: true });
  });

  router.get('/Users/:id/sections', (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.userId === req.params.id);
    res.json({ success: true, data: user?.sections ?? [] });
  });

  router.put('/Users/:id/sections/bulk', (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.userId === req.params.id);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }
    user.sections = Array.isArray(req.body) ? req.body.map(String) : [];
    saveDb();
    res.json({ success: true });
  });

  // --- Roles & Permissions ---
  router.get('/Roles', (_req, res) => {
    const db = getDb();
    res.json({ success: true, data: db.roles });
  });

  router.post('/Roles', (req, res) => {
    const db = getDb();
    const roleName = String(req.body?.roleName || req.body?.name || '').trim();
    if (!roleName) {
      res.status(400).json({ success: false, message: 'Role name is required.' });
      return;
    }
    const newRole = {
      roleId: `role-${crypto.randomUUID().slice(0, 8)}`,
      roleName,
      description: String(req.body?.description || '').trim(),
    };
    db.roles.push(newRole);
    saveDb();
    res.json({ success: true, data: newRole });
  });

  router.delete('/Roles', (req, res) => {
    const db = getDb();
    const ids: string[] = Array.isArray(req.body) ? req.body : [req.body?.roleId].filter(Boolean);
    db.roles = db.roles.filter((r) => !ids.includes(r.roleId) || r.roleName.toLowerCase() === 'admin');
    saveDb();
    res.json({ success: true });
  });

  router.get('/Roles/journal-names', (req, res) => {
    const db = getDb();
    const names = Array.from(new Set(db.movementJournals.map((j) => j.name).concat(['MOV-ADJ', 'MOV-DMG', 'TRN-WH'])));
    res.json({ success: true, data: names.map((n) => ({ id: n, journalNameId: n, name: n })) });
  });

  router.get('/Roles/:id/permissions', (req, res) => {
    const db = getDb();
    const rolePerms = db.rolePermissions.filter((rp) => rp.roleId === req.params.id);
    res.json({
      success: true,
      data: {
        resourceAccess: rolePerms.map((rp) => ({
          resourceId: rp.resourceId,
          permissions: rp.allowedPermissions,
        })),
        journalNameIds: db.roleJournalNames[req.params.id] ?? [],
      },
    });
  });

  router.put('/Roles/:id/permissions/bulk', (req, res) => {
    const db = getDb();
    const roleId = req.params.id;
    const resourcesInput = Array.isArray(req.body?.resources) ? req.body.resources : [];
    const journalNameIds = Array.isArray(req.body?.journalNameIds) ? req.body.journalNameIds : [];

    db.rolePermissions = db.rolePermissions.filter((rp) => rp.roleId !== roleId);
    for (const item of resourcesInput) {
      const resourceId = Number(item.resourceId);
      const permIds: number[] = Array.isArray(item.permissionIds) ? item.permissionIds.map(Number) : [];
      const permNames = permIds
        .map((pid) => db.permissionsList.find((p) => p.id === pid)?.name)
        .filter((n): n is string => Boolean(n));
      if (permNames.length > 0) {
        db.rolePermissions.push({ roleId, resourceId, allowedPermissions: permNames });
      }
    }
    db.roleJournalNames[roleId] = journalNameIds.map(String);
    saveDb();
    res.json({ success: true });
  });

  router.get('/Permission', (_req, res) => {
    const db = getDb();
    res.json({ success: true, data: db.permissionsList });
  });

  // --- Resources ---
  router.get('/Resource', (_req, res) => {
    const db = getDb();
    res.json({ success: true, data: db.resources });
  });

  router.post('/Resource', (req, res) => {
    const db = getDb();
    const nextId = Math.max(0, ...db.resources.map((r) => r.id)) + 1;
    const rec = {
      id: nextId,
      name: String(req.body?.name || 'New Resource').trim(),
      parentID: req.body?.parentID != null ? Number(req.body.parentID) : null,
      link: req.body?.link ? String(req.body.link) : undefined,
      type: req.body?.type ? String(req.body.type) : undefined,
      position: Number(req.body?.position || db.resources.length + 1),
    };
    db.resources.push(rec);
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.put('/Resource', (req, res) => {
    const db = getDb();
    const id = Number(req.body?.id);
    const rec = db.resources.find((r) => r.id === id);
    if (!rec) {
      res.status(404).json({ success: false, message: 'Resource not found.' });
      return;
    }
    if (req.body?.name != null) rec.name = String(req.body.name);
    if (req.body?.parentID !== undefined) rec.parentID = req.body.parentID == null ? null : Number(req.body.parentID);
    if (req.body?.link !== undefined) rec.link = req.body.link ? String(req.body.link) : undefined;
    if (req.body?.type !== undefined) rec.type = req.body.type ? String(req.body.type) : undefined;
    if (req.body?.position != null) rec.position = Number(req.body.position);
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.delete('/Resource', (req, res) => {
    const db = getDb();
    const ids: number[] = (Array.isArray(req.body) ? req.body : [req.body?.id]).map(Number).filter(Number.isFinite);
    db.resources = db.resources.filter((r) => !ids.includes(r.id));
    saveDb();
    res.json({ success: true });
  });

  router.get('/Resource/Export', (_req, res) => {
    const db = getDb();
    sendCsvDownload(res, 'resources.csv', db.resources as unknown as Record<string, unknown>[]);
  });

  router.post('/Resource/Import', upload.single('file'), (_req, res) => {
    res.json({ success: true, message: 'Resources imported successfully.' });
  });

  // --- Stores ---
  router.get('/Store', (_req, res) => {
    const db = getDb();
    res.json({ success: true, data: db.stores });
  });

  router.get('/Store/UserAssignedWarehouse', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const assigned = db.stores.filter((s) => user.storeIds.length === 0 || user.storeIds.includes(s.storeId));
    res.json({ success: true, data: assigned.map((s) => ({ ...s, warehouseId: s.warehouseID, name: s.warehouseID })) });
  });

  router.get('/Store/Warehouse', (_req, res) => {
    const db = getDb();
    res.json({
      success: true,
      data: db.stores.map((s) => ({
        warehouseId: s.warehouseID,
        warehouseID: s.warehouseID,
        warehouseName: s.storeName,
        storeId: s.storeId,
        siteId: s.siteId,
      })),
    });
  });

  router.get('/Store/UserStoresWtihWarehouse', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const assigned = db.stores.filter((s) => user.storeIds.length === 0 || user.storeIds.includes(s.storeId));
    res.json({ success: true, data: assigned });
  });

  // --- Domains ---
  router.get('/Domain', (_req, res) => {
    const db = getDb();
    res.json({ success: true, data: db.domains });
  });

  router.post('/Domain', (req, res) => {
    const db = getDb();
    const domain = {
      id: `dom-${crypto.randomUUID().slice(0, 8)}`,
      domainName: String(req.body?.domainName || '').trim(),
      description: String(req.body?.description || '').trim(),
      isActive: req.body?.isActive !== false,
      createdAt: new Date().toISOString(),
    };
    db.domains.push(domain);
    saveDb();
    res.json({ success: true, data: domain });
  });

  router.put('/Domain', (req, res) => {
    const db = getDb();
    const d = db.domains.find((x) => x.id === req.body?.id);
    if (!d) {
      res.status(404).json({ success: false, message: 'Domain not found.' });
      return;
    }
    Object.assign(d, req.body);
    saveDb();
    res.json({ success: true, data: d });
  });

  router.delete('/Domain', (req, res) => {
    const db = getDb();
    const ids: string[] = Array.isArray(req.body) ? req.body : [req.body?.id].filter(Boolean);
    db.domains = db.domains.filter((d) => !ids.includes(d.id));
    saveDb();
    res.json({ success: true });
  });

  router.get('/Domain/:id/Users', (_req, res) => {
    const db = getDb();
    res.json({ success: true, data: db.users.map(sanitizeUser) });
  });

  // --- D365 Client Config ---
  router.get('/D365ClientConfig', (_req, res) => {
    res.json(getDb().d365Configs);
  });

  router.post('/D365ClientConfig', (req, res) => {
    const db = getDb();
    const rec = { id: Date.now(), ...req.body, isActive: Boolean(req.body?.isActive) };
    db.d365Configs.push(rec);
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.put('/D365ClientConfig', (req, res) => {
    const db = getDb();
    const rec = db.d365Configs.find((c) => c.id === req.body?.id);
    if (rec) Object.assign(rec, req.body);
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.patch('/D365ClientConfig/:id/activate', (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    db.d365Configs.forEach((c) => {
      c.isActive = c.id === id;
    });
    saveDb();
    res.json({ success: true });
  });

  router.delete('/D365ClientConfig/:id', (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    db.d365Configs = db.d365Configs.filter((c) => c.id !== id);
    saveDb();
    res.json({ success: true });
  });

  router.post('/D365ClientConfig/TestCredentials', (_req, res) => {
    res.json({ success: true, message: 'D365 connection verified successfully.' });
  });

  // --- Devices & Device Menu & PDT Users ---
  router.get('/DeviceInfo', (_req, res) => {
    res.json({ success: true, data: getDb().devices });
  });

  router.get('/DeviceInfo/:id', (req, res) => {
    const dev = getDb().devices.find((d) => d.id === req.params.id || d.deviceId === req.params.id);
    res.json({ success: true, data: dev ?? null });
  });

  router.put('/DeviceInfo', (req, res) => {
    const db = getDb();
    const dev = db.devices.find((d) => d.id === req.body?.id || d.deviceId === req.body?.deviceId);
    if (dev) Object.assign(dev, req.body);
    saveDb();
    res.json({ success: true, data: dev });
  });

  router.put('/DeviceInfo/SetDeviceStatus', (req, res) => {
    const db = getDb();
    const dev = db.devices.find((d) => d.id === req.body?.id || d.deviceId === req.body?.deviceId);
    if (dev) {
      dev.status = req.body?.status ?? (req.body?.isApproved ? 'Approved' : 'Rejected');
      dev.isApproved = Boolean(req.body?.isApproved ?? dev.status === 'Approved');
      dev.isActive = Boolean(req.body?.isActive ?? dev.isApproved);
      saveDb();
    }
    res.json({ success: true, data: dev });
  });

  router.get('/DeviceMenu', (_req, res) => {
    res.json({ success: true, data: getDb().deviceMenus });
  });

  router.post('/DeviceMenu', (req, res) => {
    const db = getDb();
    const item = { id: Date.now(), isActive: true, ...req.body };
    db.deviceMenus.push(item);
    saveDb();
    res.json({ success: true, data: item });
  });

  router.put('/DeviceMenu', (req, res) => {
    const db = getDb();
    const item = db.deviceMenus.find((m) => m.id === req.body?.id);
    if (item) Object.assign(item, req.body);
    saveDb();
    res.json({ success: true, data: item });
  });

  router.put('/DeviceMenu/SetStatus', (req, res) => {
    const db = getDb();
    const item = db.deviceMenus.find((m) => m.id === req.body?.id);
    if (item) item.isActive = Boolean(req.body?.isActive);
    saveDb();
    res.json({ success: true });
  });

  router.delete('/DeviceMenu', (req, res) => {
    const db = getDb();
    const ids = Array.isArray(req.body) ? req.body : [req.body?.id];
    db.deviceMenus = db.deviceMenus.filter((m) => !ids.includes(m.id));
    saveDb();
    res.json({ success: true });
  });

  router.get('/FlowEmployee', (_req, res) => {
    res.json({
      success: true,
      data: getDb().pdtUsers.map((p) => ({
        employeeID: p.employeeCode,
        employeeName: p.fullName,
        employeeDepartment: 'Warehouse Operations',
        deviceID: 'PDT-ATRI-01',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastActivityAt: new Date().toISOString(),
      })),
    });
  });

  router.get('/PdtUser', (_req, res) => {
    res.json({ success: true, data: getDb().pdtUsers });
  });

  router.get('/PdtUser/:id', (req, res) => {
    const u = getDb().pdtUsers.find((p) => String(p.id) === req.params.id);
    res.json({ success: true, data: u ?? null });
  });

  router.post('/PdtUser', (req, res) => {
    const db = getDb();
    const u = { id: Date.now(), isActive: true, ...req.body };
    db.pdtUsers.push(u);
    saveDb();
    res.json({ success: true, data: u });
  });

  router.put('/PdtUser', (req, res) => {
    const db = getDb();
    const u = db.pdtUsers.find((p) => p.id === req.body?.id);
    if (u) Object.assign(u, req.body);
    saveDb();
    res.json({ success: true, data: u });
  });

  router.put('/PdtUser/SetStatus', (req, res) => {
    const db = getDb();
    const u = db.pdtUsers.find((p) => p.id === req.body?.id);
    if (u) u.isActive = Boolean(req.body?.isActive);
    saveDb();
    res.json({ success: true });
  });

  router.delete('/PdtUser', (req, res) => {
    const db = getDb();
    const ids = Array.isArray(req.body) ? req.body : [req.body?.id];
    db.pdtUsers = db.pdtUsers.filter((p) => !ids.includes(p.id));
    saveDb();
    res.json({ success: true });
  });

  router.post('/PdtUser/:id/ResetPassword', (_req, res) => {
    res.json({ success: true, data: { message: 'PDT user password reset successfully.' } });
  });

  // --- Global Settings, Demand Types, Geofences, Return Actions, 2FA ---
  router.get('/GlobelSettings', (_req, res) => {
    res.json({ success: true, data: getDb().globalSettings });
  });

  router.put('/GlobelSettings', (req, res) => {
    const db = getDb();
    db.globalSettings = { ...db.globalSettings, ...req.body };
    saveDb();
    res.json({ success: true, data: db.globalSettings });
  });

  router.get('/DemandType', (_req, res) => {
    res.json({ success: true, data: getDb().demandTypes });
  });

  router.post('/DemandType', (req, res) => {
    const db = getDb();
    const item = { id: Date.now(), demandType: String(req.body?.demandType || '').trim() };
    db.demandTypes.push(item);
    saveDb();
    res.json({ success: true, data: item });
  });

  router.delete('/DemandType/:id', (req, res) => {
    const db = getDb();
    db.demandTypes = db.demandTypes.filter((d) => String(d.id) !== req.params.id);
    saveDb();
    res.json({ success: true });
  });

  router.get('/GeofencingSettings', (_req, res) => {
    res.json({ success: true, data: getDb().geofences });
  });

  router.put('/GeofencingSettings', (req, res) => {
    const db = getDb();
    const existing = db.geofences.find((g) => g.id === req.body?.id || g.storeId === req.body?.storeId);
    if (existing) Object.assign(existing, req.body);
    else db.geofences.push({ id: Date.now(), ...req.body });
    saveDb();
    res.json({ success: true, data: existing ?? req.body });
  });

  router.delete('/GeofencingSettings', (req, res) => {
    const db = getDb();
    const ids = Array.isArray(req.body) ? req.body : [req.body?.id];
    db.geofences = db.geofences.filter((g) => !ids.includes(g.id));
    saveDb();
    res.json({ success: true });
  });

  router.post('/GeofencingSettings/Import', upload.single('file'), (_req, res) => {
    res.json({ success: true, message: 'Geofencing settings imported.' });
  });

  router.get('/ReturnAction', (_req, res) => {
    res.json({ success: true, data: getDb().returnActions });
  });

  router.post('/ReturnAction', (req, res) => {
    const db = getDb();
    const rec = { id: Date.now(), isActive: true, ...req.body };
    db.returnActions.push(rec);
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.put('/ReturnAction/:id', (req, res) => {
    const db = getDb();
    const rec = db.returnActions.find((r) => String(r.id) === req.params.id);
    if (rec) Object.assign(rec, req.body);
    saveDb();
    res.json({ success: true, data: rec });
  });

  router.delete('/ReturnAction/:id', (req, res) => {
    const db = getDb();
    db.returnActions = db.returnActions.filter((r) => String(r.id) !== req.params.id);
    saveDb();
    res.json({ success: true });
  });

  // --- Two-Factor Setup ---
  router.get('/TwoFactorSetup/status', (req, res) => {
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    res.json({ success: true, data: { enabled: user.twoFactorEnabled } });
  });

  router.post('/TwoFactorSetup/setup', (req, res) => {
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const secret = crypto.randomBytes(10).toString('hex').toUpperCase();
    user.twoFactorSecret = secret;
    saveDb();
    const otpauthUrl = `otpauth://totp/DynoPass:${encodeURIComponent(user.username)}?secret=${secret}&issuer=DynoPass`;
    res.json({ success: true, data: { secret, manualKey: secret, qrCodeUri: otpauthUrl, otpauthUrl } });
  });

  router.post('/TwoFactorSetup/confirm', (req, res) => {
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const code = String(req.body?.code || '').trim();
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ success: false, message: 'Enter a valid 6-digit authenticator code.' });
      return;
    }
    user.twoFactorEnabled = true;
    saveDb();
    res.json({ success: true, data: { enabled: true } });
  });

  router.post('/TwoFactorSetup/cancel', (_req, res) => {
    res.json({ success: true });
  });

  router.post('/TwoFactorSetup/disable', (req, res) => {
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    user.twoFactorEnabled = false;
    user.twoFactorSecret = undefined;
    saveDb();
    res.json({ success: true, data: { enabled: false } });
  });

  // --- Favorites & Grid Preferences ---
  router.get('/Favorites', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    res.json({ success: true, data: db.favorites[user.userId] ?? [] });
  });

  router.post('/Favorites', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const list = db.favorites[user.userId] ?? [];
    const itemKey = String(req.body?.itemKey || '');
    const itemType = String(req.body?.itemType || 'module');
    if (itemKey && !list.some((f) => f.itemKey === itemKey)) {
      list.push({ itemKey, itemType });
      db.favorites[user.userId] = list;
      saveDb();
    }
    res.json({ success: true, data: list });
  });

  router.delete('/Favorites', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const itemKey = String(req.query.itemKey || '');
    db.favorites[user.userId] = (db.favorites[user.userId] ?? []).filter((f) => f.itemKey !== itemKey);
    saveDb();
    res.json({ success: true });
  });

  router.get('/user-grid-preferences', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const key = `${user.userId}:${req.query.pageKey}:${req.query.gridKey}`;
    const prefs = db.gridPreferences[key];
    res.json({ success: true, data: prefs ? { preferencesJson: prefs } : null });
  });

  router.put('/user-grid-preferences', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const key = `${user.userId}:${req.body?.pageKey}:${req.body?.gridKey}`;
    db.gridPreferences[key] = String(req.body?.preferencesJson || '{}');
    saveDb();
    res.json({ success: true });
  });

  router.delete('/user-grid-preferences', (req, res) => {
    const db = getDb();
    const user = (req as Request & { currentUser: UserRecord }).currentUser;
    const key = `${user.userId}:${req.query.pageKey}:${req.query.gridKey}`;
    delete db.gridPreferences[key];
    saveDb();
    res.json({ success: true });
  });

  return router;
}
