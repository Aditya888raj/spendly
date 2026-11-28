require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');
const expenseRoutes = require('./routes/expenses');
const authRoutes = require('./routes/auth');
const budgetRoutes = require('./routes/budget');
const userRoutes = require('./routes/user');

const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Serves the frontend when running locally. On Vercel, the public folder is served automatically.
app.use(express.static(path.join(__dirname, 'public')));

// Connect to MongoDB once and reuse the connection
let connecting = null;
function connectDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connecting) {
    connecting = mongoose.connect(process.env.MONGO_URI).catch((err) => {
      connecting = null;
      throw err;
    });
  }
  return connecting;
}

// Make sure the database is connected before any API request
app.use('/api', async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    res.status(500).json({ message: 'Database connection failed' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/expenses', expenseRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/budget', budgetRoutes);
app.use('/api/user', userRoutes);

// Vercel uses this export
module.exports = app;

// Running locally with: node server.js
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  connectDB()
    .then(() => {
      console.log('MongoDB connected');
      app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
      });
    })
    .catch((err) => console.error('MongoDB connection failed:', err.message));
}