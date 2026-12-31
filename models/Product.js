
const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  nama: {
    type: String,
    required: true,
    trim: true
  },

  harga: {
    type: Number,
    required: true,
    min: 0
  },

  stok: {
    type: Number,
    default: 0,
    min: 0,
    validate: {
      validator: Number.isInteger,
      message: 'Stok harus berupa bilangan bulat.'
    }
  },

  gambar: {
    type: String,
    default: ''
  },

  kategori: {
    type: String,
    enum: ['sayur', 'buah'],
    required: true
  },

  satuan: {
    type: String,
    required: true,
    trim: true
  },

  terjual: {
    type: Number,
    default: 0,
    min: 0,
    validate: {
      validator: Number.isInteger,
      message: 'Jumlah terjual harus berupa bilangan bulat.'
    }
  },

  createdAt: {
    type: Date,
    default: Date.now
  }

});

module.exports = mongoose.model('Product', productSchema);
