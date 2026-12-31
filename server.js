
require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const transactionRoutes = require('./routes/transaction');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: true,
  credentials: true
}));

app.use(express.json());
app.use(cookieParser());

app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Koneksi MongoDB
let dbConnection;

async function connectDB() {
  if (mongoose.connection.readyState === 1) return;

  if (!dbConnection) {
    dbConnection = mongoose.connect(process.env.MONGODB_URI)
      .catch(err => {
        dbConnection = null;
        throw err;
      });
  }

  await dbConnection;
}

// Pastikan database siap sebelum request diproses
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('MongoDB connection failed:', err);
    res.status(500).json({
      error: 'Database connection failed'
    });
  }
});

// API Routes
app.use('/api/transactions', transactionRoutes);
app.use('/api/products', productRoutes);
app.use('/api/auth', authRoutes);

// Halaman admin private
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'private', 'admin.html'));
});

// Jalankan server lokal
if (require.main === module) {
  connectDB()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
      });
    })
    .catch(err => {
      console.error('MongoDB connection failed:', err);
    });
}

module.exports = app;
