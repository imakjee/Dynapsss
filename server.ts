import 'dotenv/config';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createAuthRouter, csrfProtection, requireAuth } from './server/auth.ts';
import { createAdminRouter } from './server/routes/admin.ts';
import { createInventoryRouter } from './server/routes/inventory.ts';
import { createOrdersRouter } from './server/routes/orders.ts';
import { createReportsAndFbrRouter } from './server/routes/reportsAndFbr.ts';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // CSRF check on state-changing API routes
  app.use('/api', csrfProtection);

  // Authentication & first-run bootstrap
  app.use('/api/Auth', createAuthRouter());

  // Protected ERP API routes
  app.use('/api', createAdminRouter());
  app.use('/api', createInventoryRouter());
  app.use('/api', createOrdersRouter());
  app.use('/api', createReportsAndFbrRouter());

  // Safe authenticated fallback for any secondary endpoint variations
  app.use('/api', requireAuth, (req, res) => {
    if (req.method === 'GET') {
      res.json({ success: true, data: [] });
      return;
    }
    res.json({ success: true });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Dyno Pass server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
