require('dotenv').config();

const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

const projectRoutes = require('./routes/projectRoutes');
const gameRoutes = require('./routes/gameRoutes');
const authRoutes = require('./routes/authRoutes');
const architectRoutes = require('./routes/architectRoutes');
const exportRoutes = require('./routes/exportRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { initSockets } = require('./sockets');
const { seed } = require('./config/seed');

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/game_architect';
const isProduction = process.env.NODE_ENV === 'production';

// Refuse to start without a JWT secret: tokens would be forgeable.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error('JWT_SECRET is missing or shorter than 16 characters. Set it in .env (see .env.example).');
  process.exit(1);
}

const corsOrigin = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : '*';

const app = express();

// On Render/Railway/etc. requests arrive through one proxy; trust it so
// rate limiting sees the real client IP instead of the proxy's.
if (isProduction) app.set('trust proxy', 1);

// helmet sets safe HTTP headers; CSP is relaxed so the frontend in /public
// can load its own scripts/styles and RAWG cover images.
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '100kb' }));

app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: corsOrigin } });
app.set('io', io); // controllers broadcast via req.app.get('io')
initSockets(io);

app.get('/api', (req, res) => {
  res.json({ success: true, message: 'Game Architect API is running' });
});

app.get('/api/health', (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({
    success: dbUp,
    status: dbUp ? 'ok' : 'degraded',
    database: dbUp ? 'connected' : 'disconnected',
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/games', gameRoutes);
app.use('/api/architect', architectRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api', notFound);
app.use(errorHandler);

async function start() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    await seed();

    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  // io.close() disconnects sockets and closes the underlying HTTP server.
  io.close(() => {
    mongoose.connection.close().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();
