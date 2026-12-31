
const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const Product = require('../models/Product');
const fs = require('fs');
const path = require('path');

// ==========================================
// HELPER: ESCAPE HTML
// ==========================================
const escapeHtml = (value) => {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[char]);
};

// ==========================================
// HELPER: UPDATE PRODUCT STOCK
// ==========================================
const updateProductStock = async (items, action, session) => {
  const quantities = new Map();

  for (const item of items) {
    const productId = String(item.product?._id || item.product);

    quantities.set(
      productId,
      (quantities.get(productId) || 0) + item.quantity
    );
  }

  for (const [productId, quantity] of quantities) {
    let product;

    if (action === 'deduct') {
      product = await Product.findOneAndUpdate(
        {
          _id: productId,
          stok: { $gte: quantity }
        },
        {
          $inc: {
            stok: -quantity,
            terjual: quantity
          }
        },
        {
          new: true,
          session
        }
      );

      if (!product) {
        throw new Error(
          'Produk tidak ditemukan atau stok tidak mencukupi.'
        );
      }
    }

    if (action === 'restore') {
      product = await Product.findByIdAndUpdate(
        productId,
        {
          $inc: {
            stok: quantity,
            terjual: -quantity
          }
        },
        {
          new: true,
          session
        }
      );

      if (!product) {
        throw new Error(
          'Produk tidak ditemukan saat mengembalikan stok.'
        );
      }
    }
  }
};

// ==========================================
// CREATE TRANSACTION
// ==========================================
exports.createTransaction = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    let savedTransaction;

    await session.withTransaction(async () => {
      const {
        items,
        alamat,
        metodePembayaran,
        nohp
      } = req.body;

      if (!Array.isArray(items) || items.length === 0) {
        throw new Error('Item tidak boleh kosong.');
      }

      if (!alamat || !nohp) {
        throw new Error(
          'Alamat dan nomor telepon wajib diisi.'
        );
      }

      if (!['cod', 'transfer', 'ewallet'].includes(metodePembayaran)) {
        throw new Error('Metode pembayaran tidak valid.');
      }

      let total = 0;

      for (const item of items) {
        if (
          !item.product ||
          !mongoose.Types.ObjectId.isValid(item.product) ||
          !Number.isInteger(item.quantity) ||
          item.quantity < 1
        ) {
          throw new Error(
            'Data produk atau jumlah tidak valid.'
          );
        }

        const product = await Product.findById(
          item.product
        ).session(session);

        if (!product) {
          throw new Error('Produk tidak ditemukan.');
        }

        total += product.harga * item.quantity;
      }

      // COD langsung mengurangi stok saat checkout
      if (metodePembayaran === 'cod') {
        await updateProductStock(
          items,
          'deduct',
          session
        );
      }

      const trx = new Transaction({
        user: req.user.id,
        items,
        alamat,
        nohp,
        metodePembayaran,
        total,
        statusPembayaran:
          metodePembayaran === 'cod'
            ? 'diterima'
            : 'pending'
      });

      savedTransaction = await trx.save({ session });
    });

    res.status(201).json({
      _id: savedTransaction._id,
      total: savedTransaction.total,
      metodePembayaran: savedTransaction.metodePembayaran
    });

  } catch (err) {
    console.error('Create transaction error:', err);

    res.status(400).json({
      message: 'Gagal membuat transaksi',
      error: err.message
    });

  } finally {
    await session.endSession();
  }
};

// ==========================================
// GET USER TRANSACTIONS
// ==========================================
exports.getUserTransactions = async (req, res) => {
  try {
    const transaksi = await Transaction.find({
      user: req.user.id
    })
      .populate('items.product')
      .sort({ createdAt: -1 });

    res.json(transaksi);

  } catch (err) {
    console.error('Get user transactions error:', err);

    res.status(500).json({
      message: 'Gagal memuat transaksi',
      error: err.message
    });
  }
};

// ==========================================
// GET ALL TRANSACTIONS (ADMIN)
// ==========================================
exports.getAllTransactions = async (req, res) => {
  try {
    const transaksi = await Transaction.find()
      .populate('user', 'nama email nohp')
      .populate('items.product')
      .sort({ createdAt: -1 });

    res.json(transaksi);

  } catch (err) {
    console.error('Get all transactions error:', err);

    res.status(500).json({
      message: 'Gagal memuat transaksi',
      error: err.message
    });
  }
};

// ==========================================
// UPLOAD PAYMENT PROOF
// ==========================================
exports.uploadProof = async (req, res) => {
  try {
    const { id } = req.params;

    if (!req.file) {
      return res.status(400).json({
        message: 'File tidak ditemukan.'
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      fs.unlink(req.file.path, () => {});

      return res.status(400).json({
        message: 'ID transaksi tidak valid.'
      });
    }

    const trx = await Transaction.findOne({
      _id: id,
      user: req.user.id
    });

    if (!trx) {
      fs.unlink(req.file.path, () => {});

      return res.status(404).json({
        message: 'Transaksi tidak ditemukan.'
      });
    }

    if (trx.metodePembayaran === 'cod') {
      fs.unlink(req.file.path, () => {});

      return res.status(400).json({
        message: 'Pembayaran COD tidak memerlukan bukti transfer.'
      });
    }

    if (
      trx.statusPembayaran === 'diterima' ||
      trx.statusPenyelesaian === 'batal'
    ) {
      fs.unlink(req.file.path, () => {});

      return res.status(400).json({
        message: 'Bukti pembayaran tidak dapat diubah.'
      });
    }

    const oldProof = trx.buktiBayar;

    trx.buktiBayar = req.file.filename;
    trx.statusPembayaran = 'menunggu konfirmasi';

    await trx.save();

    if (oldProof) {
      const oldPath = path.join(
        __dirname,
        '..',
        'uploads',
        'bukti',
        oldProof
      );

      fs.unlink(oldPath, err => {
        if (err && err.code !== 'ENOENT') {
          console.error(
            'Gagal menghapus bukti lama:',
            err
          );
        }
      });
    }

    res.json({
      message: 'Bukti berhasil diunggah.',
      trx
    });

  } catch (err) {
    console.error('Upload proof error:', err);

    if (req.file?.path) {
      fs.unlink(req.file.path, () => {});
    }

    res.status(500).json({
      message: 'Gagal unggah bukti',
      error: err.message
    });
  }
};

// ==========================================
// RESET PAYMENT PROOF
// ==========================================
exports.resetProof = async (req, res) => {
  try {
    const trx = await Transaction.findOne({
      _id: req.params.id,
      user: req.user.id
    });

    if (!trx) {
      return res.status(404).json({
        message: 'Transaksi tidak ditemukan.'
      });
    }

    if (
      trx.statusPembayaran === 'diterima' ||
      trx.statusPenyelesaian === 'batal'
    ) {
      return res.status(400).json({
        message: 'Bukti pembayaran tidak dapat direset.'
      });
    }

    const oldProof = trx.buktiBayar;

    trx.buktiBayar = '';
    trx.statusPembayaran = 'pending';

    await trx.save();

    if (oldProof) {
      const filePath = path.join(
        __dirname,
        '..',
        'uploads',
        'bukti',
        oldProof
      );

      fs.unlink(filePath, err => {
        if (err && err.code !== 'ENOENT') {
          console.error(
            'Gagal menghapus bukti:',
            err
          );
        }
      });
    }

    res.json({
      message: 'Bukti berhasil direset.',
      trx
    });

  } catch (err) {
    console.error('Reset proof error:', err);

    res.status(500).json({
      message: 'Gagal reset bukti',
      error: err.message
    });
  }
};

// ==========================================
// UPDATE TRANSACTION STATUS (ADMIN)
// ==========================================
exports.updateTransactionStatus = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const trx = await Transaction.findById(
        req.params.id
      ).session(session);

      if (!trx) {
        throw new Error('Transaksi tidak ditemukan.');
      }

      if (trx.statusPenyelesaian === 'batal') {
        throw new Error('Transaksi sudah dibatalkan.');
      }

      const {
        pembayaran,
        pengiriman,
        penyelesaian
      } = req.body;

      // Status pembayaran
      if (pembayaran) {
        const allowed = [
          'pending',
          'menunggu konfirmasi',
          'diterima',
          'gagal'
        ];

        if (!allowed.includes(pembayaran)) {
          throw new Error(
            'Status pembayaran tidak valid.'
          );
        }

        if (
          trx.statusPembayaran === 'diterima' &&
          pembayaran !== 'diterima'
        ) {
          throw new Error(
            'Pembayaran yang sudah diterima tidak bisa diubah kembali.'
          );
        }

        if (
          pembayaran === 'diterima' &&
          trx.metodePembayaran !== 'cod' &&
          !trx.buktiBayar
        ) {
          throw new Error(
            'Tidak bisa menerima pembayaran tanpa bukti.'
          );
        }

        // Transfer dan e-wallet mengurangi stok
        // hanya saat pembayaran pertama kali diterima
        if (
          trx.statusPembayaran !== 'diterima' &&
          pembayaran === 'diterima' &&
          trx.metodePembayaran !== 'cod'
        ) {
          await updateProductStock(
            trx.items,
            'deduct',
            session
          );
        }

        trx.statusPembayaran = pembayaran;
      }

      // Status pengiriman
      if (pengiriman) {
        if (!['belum', 'dikirim'].includes(pengiriman)) {
          throw new Error(
            'Status pengiriman tidak valid.'
          );
        }

        if (
          pengiriman === 'dikirim' &&
          trx.statusPembayaran !== 'diterima'
        ) {
          throw new Error('Transaksi belum dibayar.');
        }

        trx.statusPengiriman = pengiriman;
      }

      // Status penyelesaian
      if (penyelesaian) {
        if (!['belum', 'selesai'].includes(penyelesaian)) {
          throw new Error(
            'Status penyelesaian tidak valid.'
          );
        }

        if (
          penyelesaian === 'selesai' &&
          trx.statusPengiriman !== 'dikirim'
        ) {
          throw new Error('Pesanan belum dikirim.');
        }

        trx.statusPenyelesaian = penyelesaian;
      }

      await trx.save({ session });
    });

    const updated = await Transaction.findById(
      req.params.id
    ).populate('items.product');

    res.json({
      message: 'Status berhasil diperbarui.',
      trx: updated
    });

  } catch (err) {
    console.error('Update transaction error:', err);

    res.status(400).json({
      message: 'Gagal update status',
      error: err.message
    });

  } finally {
    await session.endSession();
  }
};

// ==========================================
// CANCEL TRANSACTION
// ==========================================
exports.cancelTransaction = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const trx = await Transaction.findOne({
        _id: req.params.id,
        user: req.user.id
      }).session(session);

      if (!trx) {
        throw new Error('Transaksi tidak ditemukan.');
      }

      if (trx.statusPenyelesaian === 'batal') {
        throw new Error('Transaksi sudah dibatalkan.');
      }

      if (trx.statusPengiriman === 'dikirim') {
        throw new Error(
          'Pesanan sudah dikirim dan tidak bisa dibatalkan.'
        );
      }

      if (
        trx.statusPembayaran === 'diterima' &&
        trx.metodePembayaran !== 'cod'
      ) {
        throw new Error(
          'Pembayaran sudah diterima. Hubungi admin untuk pembatalan.'
        );
      }

      // Stok COD dikembalikan ketika dibatalkan
      if (trx.metodePembayaran === 'cod') {
        await updateProductStock(
          trx.items,
          'restore',
          session
        );
      }

      trx.statusPenyelesaian = 'batal';

      await trx.save({ session });
    });

    const updated = await Transaction.findById(
      req.params.id
    ).populate('items.product');

    res.json({
      message: 'Transaksi berhasil dibatalkan.',
      trx: updated
    });

  } catch (err) {
    console.error('Cancel transaction error:', err);

    res.status(400).json({
      message: 'Gagal membatalkan transaksi',
      error: err.message
    });

  } finally {
    await session.endSession();
  }
};

// ==========================================
// GET SINGLE TRANSACTION
// ==========================================
exports.getSingleTransaction = async (req, res) => {
  try {
    const trx = await Transaction.findOne({
      _id: req.params.id,
      user: req.user.id
    }).populate('items.product');

    if (!trx) {
      return res.status(404).json({
        message: 'Transaksi tidak ditemukan.'
      });
    }

    res.json(trx);

  } catch (err) {
    console.error('Get single transaction error:', err);

    res.status(500).json({
      message: 'Gagal memuat transaksi',
      error: err.message
    });
  }
};

// ==========================================
// GET RECEIPT
// ==========================================
exports.getReceipt = async (req, res) => {
  try {
    const trx = await Transaction.findOne({
      _id: req.params.id,
      user: req.user.id
    }).populate('items.product');

    if (!trx) {
      return res.status(404).send(
        'Transaksi tidak ditemukan.'
      );
    }

    const tanggal = new Date(
      trx.createdAt
    ).toLocaleString('id-ID');

    const rows = trx.items.map(item => {
      const nama = escapeHtml(
        item.product?.nama || '(Produk dihapus)'
      );

      const harga = item.product?.harga || 0;
      const jumlah = item.quantity;
      const subtotal = harga * jumlah;

      return `
        <tr>
          <td>${nama}</td>
          <td>Rp${harga.toLocaleString('id-ID')}</td>
          <td>${jumlah}</td>
          <td>Rp${subtotal.toLocaleString('id-ID')}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1"
        >

        <title>Struk Transaksi - Poedjangga Tani</title>

        <style>
          * {
            box-sizing: border-box;
          }

          body {
            font-family: Arial, sans-serif;
            padding: 25px;
            color: #222;
            margin: 0;
          }

          .toolbar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 30px;
            gap: 12px;
          }

          .toolbar button {
            padding: 11px 20px;
            border: none;
            border-radius: 7px;
            font-size: 14px;
            font-weight: bold;
            cursor: pointer;
          }

          .btn-back {
            background: #e5e7eb;
            color: #222;
          }

          .btn-print {
            background: #16a34a;
            color: white;
          }

          .toolbar button:hover {
            opacity: 0.85;
          }

          h2 {
            text-align: center;
            color: #1bad20;
            margin-bottom: 30px;
          }

          .info {
            line-height: 1.8;
            margin-bottom: 20px;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
          }

          th,
          td {
            border: 1px solid #ccc;
            padding: 10px;
            text-align: left;
          }

          th {
            background: #f5f5f5;
          }

          .total {
            font-weight: bold;
            text-align: right;
          }

          .center {
            text-align: center;
            margin-top: 30px;
          }

          @media (max-width: 600px) {
            body {
              padding: 15px;
            }

            table {
              font-size: 12px;
            }

            th,
            td {
              padding: 7px;
            }

            .toolbar button {
              padding: 10px 14px;
            }
          }

          @media print {
            .toolbar {
              display: none !important;
            }

            body {
              padding: 0;
            }
          }
        </style>
      </head>

      <body>

        <div class="toolbar">
  <button class="btn-back" onclick="goBack()">
    ← Kembali ke Riwayat
  </button>

  <button class="btn-print" onclick="window.print()">
    Cetak Struk
  </button>
</div>

<script>
  function goBack() {
    if (window.opener && !window.opener.closed) {
      window.close();
    } else {
      window.location.href = '/riwayat.html';
    }
  }
</script>
        <h2>Struk Transaksi - Poedjangga Tani</h2>

        <div class="info">
          <p>
            <strong>ID Transaksi:</strong>
            ${escapeHtml(trx._id)}
          </p>

          <p>
            <strong>Tanggal:</strong>
            ${escapeHtml(tanggal)}
          </p>

          <p>
            <strong>Metode Pembayaran:</strong>
            ${escapeHtml(trx.metodePembayaran)}
          </p>

          <p>
            <strong>Status Pembayaran:</strong>
            ${escapeHtml(trx.statusPembayaran)}
          </p>

          <p>
            <strong>Alamat:</strong>
            ${escapeHtml(trx.alamat)}
          </p>
        </div>

        <table>
          <thead>
            <tr>
              <th>Produk</th>
              <th>Harga</th>
              <th>Jumlah</th>
              <th>Subtotal</th>
            </tr>
          </thead>

          <tbody>
            ${rows}

            <tr>
              <td colspan="3" class="total">
                Total
              </td>

              <td>
                <strong>
                  Rp${Number(trx.total).toLocaleString('id-ID')}
                </strong>
              </td>
            </tr>
          </tbody>
        </table>

        <p class="center">
          Terima kasih telah berbelanja di Poedjangga Tani!
        </p>

      </body>
      
      </html>
    `;

    res.send(html);

  } catch (err) {
    console.error('Get receipt error:', err);

    res.status(500).send(
      'Gagal memuat struk transaksi.'
    );
  }
};
