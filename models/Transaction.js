
const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  items: [
    {
      product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true
      },
      quantity: {
        type: Number,
        required: true,
        min: 1,
        validate: {
          validator: Number.isInteger,
          message: 'Jumlah produk harus berupa bilangan bulat.'
        }
      }
    }
  ],

  nohp: {
    type: String,
    required: true,
    trim: true
  },

  alamat: {
    type: String,
    required: true,
    trim: true
  },

  metodePembayaran: {
    type: String,
    enum: ['cod', 'transfer', 'ewallet'],
    required: true
  },

  buktiBayar: {
    type: String,
    default: ''
  },

  statusPembayaran: {
    type: String,
    enum: ['pending', 'menunggu konfirmasi', 'diterima', 'gagal'],
    default: 'pending'
  },

  statusPengiriman: {
    type: String,
    enum: ['belum', 'dikirim'],
    default: 'belum'
  },

  statusPenyelesaian: {
    type: String,
    enum: ['belum', 'selesai', 'batal'],
    default: 'belum'
  },

  total: {
    type: Number,
    required: true,
    min: 0
  }

}, {
  timestamps: true
});

// Index untuk mempercepat pencarian transaksi berdasarkan pengguna
transactionSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
