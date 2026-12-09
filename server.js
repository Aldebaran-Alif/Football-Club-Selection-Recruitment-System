const express = require('express');
const session = require('express-session');
const path = require('path');
const cors = require('cors');

const publicRoutes = require('./routes/public');
const playerRoutes = require('./routes/players');
const clubRoutes = require('./routes/clubs');
const adminRoutes = require('./routes/admin');
const { getConfig } = require('./services/countdown');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(session({
  secret: 'football-selection-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 }
}));

app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', publicRoutes);
app.use('/api/players', playerRoutes);
app.use('/api/clubs', clubRoutes);
app.use('/api/admin', adminRoutes);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', config: getConfig() });
});

app.listen(PORT, () => {
  console.log(`Football Club Selection System running at http://localhost:${PORT}`);
  console.log('Admin login: password "admin123"');
});
