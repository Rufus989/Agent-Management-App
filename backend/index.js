const express = require('express');
const http = require('http');
const cors = require('cors');
const session = require('express-session');
const RedisStore = require('connect-redis').default;
const { createClient } = require('redis');
const { Server } = require('socket.io');
const db = require('./db');
const agentsRouter = require('./routes/agents');
const authRouter = require('./routes/auth');
const teamRouter = require('./routes/team');
const boardRouter = require('./routes/board');
const { ensureAuthenticated } = require('./middleware');
require('dotenv').config();

const PORT = process.env.PORT || 4000;
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const SESSION_SECRET = process.env.SESSION_SECRET || 'hermes-secret';

const redisClient = createClient({ url: REDIS_URL });
redisClient.connect().catch((err) => {
  console.error('Redis connection error', err);
});

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: true,
    credentials: true,
  },
});

const sessionMiddleware = session({
  store: new RedisStore({ client: redisClient }),
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false,
    maxAge: 1000 * 60 * 60 * 24,
  },
});

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(sessionMiddleware);

app.use('/api/auth', authRouter);
app.use('/api/agents', ensureAuthenticated, agentsRouter);
app.use('/api/team', ensureAuthenticated, teamRouter);
app.use('/api/board', ensureAuthenticated, boardRouter);

app.get('/api/session', (req, res) => {
  req.session.views = (req.session.views || 0) + 1;
  res.json({ message: 'Session active', views: req.session.views });
});

app.get('/api/ping', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

io.engine.use(sessionMiddleware);

io.on('connection', (socket) => {
  console.log('Socket connected', socket.id);
  socket.emit('welcome', { message: 'Connected to Hermes socket server.' });

  socket.on('agentMessage', (payload) => {
    const update = {
      ...payload,
      timestamp: new Date().toISOString(),
    };
    io.emit('agentUpdate', update);
  });

  socket.on('disconnect', () => {
    console.log('Socket disconnected', socket.id);
  });
});

server.listen(PORT, () => {
  console.log(`Hermes backend running on http://localhost:${PORT}`);
});
