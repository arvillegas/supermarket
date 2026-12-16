import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { setSocketServer } from './realtime.js';
import { attachAuth } from './auth.js';
import { authRouter } from './routes/auth.js';
import { coreRouter } from './routes/core.js';
import { posRouter } from './routes/pos.js';
import { managerRouter } from './routes/manager.js';
import { erpRouter } from './routes/erp.js';
import { ecommerceRouter } from './routes/ecommerce.js';
import { reportsRouter } from './routes/reports.js';
import { retailPlusRouter } from './routes/retail-plus.js';
import { workforceRouter } from './routes/workforce.js';
import { financeRouter } from './routes/finance.js';
import { customerServiceRouter } from './routes/customer-service.js';
import { plusModulesRouter } from './routes/plus-modules.js';
import { biReportsRouter } from './routes/bi-reports.js';

const corsOriginRaw = (process.env.CORS_ORIGIN || '*').trim();
const corsOrigin: string | string[] =
  corsOriginRaw === '*'
    ? '*'
    : corsOriginRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: corsOrigin, methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
});

setSocketServer(io);

app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(attachAuth);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', store: process.env.STORE_NAME || 'FreshMarket USA', timestamp: new Date().toISOString() });
});

app.use('/api', authRouter);
app.use('/api', coreRouter);
app.use('/api/pos', posRouter);
app.use('/api', managerRouter);
app.use('/api', erpRouter);
app.use('/api', ecommerceRouter);
app.use('/api', reportsRouter);
app.use('/api', retailPlusRouter);
app.use('/api', workforceRouter);
app.use('/api', financeRouter);
app.use('/api', customerServiceRouter);
app.use('/api', plusModulesRouter);
app.use('/api', biReportsRouter);

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('API Error:', err);
  res.status(500).json({ error: err?.message || 'Internal Server Error' });
});

io.on('connection', (socket) => {
  console.log(`🔌 Realtime client connected: ${socket.id}`);
  socket.on('disconnect', () => {
    console.log(`🔌 Realtime client disconnected: ${socket.id}`);
  });
});

const port = Number(process.env.PORT || 4000);
httpServer.listen(port, () => {
  console.log(`🚀 FreshMarket USA Retail API running at http://localhost:${port}`);
});
