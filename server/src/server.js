import 'dotenv/config';
import http from 'node:http';
import mongoose from 'mongoose';

const PORT = Number(process.env.PORT || 5000);
const MONGO_URI =
  process.env.MONGO_URI || 'mongodb://localhost:27017/capacity_connect?replicaSet=rs0';

// shortcut: minimal HTTP server for Phase 0 docker healthchecks; M2 replaces with Express app.js
const server = http.createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (path === '/health' && req.method === 'GET') {
    res.writeHead(200);
    res.end(
      JSON.stringify({
        success: true,
        data: { status: 'ok', service: 'capacity-connect-api', uptime: process.uptime() },
      })
    );
    return;
  }

  if (path === '/ready' && req.method === 'GET') {
    const mongoReady = mongoose.connection.readyState === 1;
    res.writeHead(mongoReady ? 200 : 503);
    res.end(
      JSON.stringify({
        success: mongoReady,
        data: { mongo: mongoReady ? 'connected' : 'disconnected' },
      })
    );
    return;
  }

  res.writeHead(404);
  res.end(
    JSON.stringify({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    })
  );
});

async function start() {
  if (process.env.MONGO_URI) {
    try {
      await mongoose.connect(MONGO_URI);
      console.info('MongoDB connected');
    } catch (err) {
      console.warn('MongoDB initial connection failed (will keep running):', err.message);
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.info(`Capacity Connect Phase 0 API listening on port ${PORT}`);
  });
}

const shutdown = () => {
  server.close(async () => {
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  });
  server.closeAllConnections?.();
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

start();
