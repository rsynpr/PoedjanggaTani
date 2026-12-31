// =======================
// API CONFIG
// =======================
const API_BASE_URL = window.location.hostname === "localhost"
  ? "http://localhost:5000"
  : "https://poedjangga-tani.vercel.app";

// =======================
// Filter Produk
// =======================
function filterCards() {
  const input = document.getElementById('cari')?.value.toUpperCase() || "";
  const cards = document.querySelectorAll('.produk-card');
  let adaHasil = false;

  cards.forEach(card => {
    const title = card.getAttribute('data-title') || "";

    if (title.toUpperCase().includes(input)) {
      card.style.display = 'block';
      adaHasil = true;
    } else {
      card.style.display = 'none';
    }
  });

  if (adaHasil) {
    document.getElementById('produk')?.scrollIntoView({ behavior: 'smooth' });
  }
}

// =======================
// Tambah ke Keranjang
// =======================
function tambahKeKeranjang(id, nama, harga) {
  const token = localStorage.getItem("token");

  if (!token) {
    localStorage.setItem("redirectAfterLogin", "index.html");
    alert("Silakan login terlebih dahulu untuk mulai belanja.");
    window.location.href = "login.html";
    return;
  }

  const keranjang = JSON.parse(localStorage.getItem("keranjang")) || [];
  const index = keranjang.findIndex(item => item.id === id);

  if (index !== -1) {
    keranjang[index].jumlah += 1;
  } else {
    keranjang.push({ id, nama, harga, jumlah: 1 });
  }

  localStorage.setItem("keranjang", JSON.stringify(keranjang));
  updateJumlahKeranjang();

  console.log("Keranjang sekarang:", keranjang);
  alert("Produk ditambahkan ke keranjang!");
}

// =======================
// Beli Sekarang
// =======================
function belisekarang(id, nama, harga) {
  const token = localStorage.getItem("token");

  const item = [{ id, nama, harga, jumlah: 1 }];
  localStorage.setItem("keranjang", JSON.stringify(item));

  if (!token) {
    localStorage.setItem("redirectAfterLogin", "keranjang.html");
    alert("Silakan login terlebih dahulu untuk melanjutkan belanja.");
    window.location.href = "login.html";
    return;
  }

  localStorage.setItem("directBuy", "true");
  window.location.href = "keranjang.html";
}

// =======================
// Tampilkan Isi Keranjang
// =======================
function tampilkanKeranjang() {
  const list = document.getElementById("listKeranjang");
  const total = document.getElementById("totalHarga");

  if (!list || !total) return;

  const keranjang = JSON.parse(localStorage.getItem("keranjang")) || [];

  list.innerHTML = "";
  let totalHarga = 0;

  keranjang.forEach((item, index) => {
    if (!item.nama || typeof item.harga === 'undefined') return;

    const jumlah = item.jumlah || 1;
    const harga = item.harga || 0;
    const subtotal = harga * jumlah;

    totalHarga += subtotal;

    list.innerHTML += `
      <li class="list-group-item d-flex justify-content-between align-items-center">
        ${item.nama} × ${jumlah}
        <span>
          Rp${subtotal.toLocaleString('id-ID')}
          <button class="btn btn-sm btn-custom ms-2" onclick="hapusItem(${index})">
            <i class="fa-solid fa-trash" style="color: #ffffff;"></i>
          </button>
        </span>
      </li>
    `;
  });

  total.textContent = "Rp" + totalHarga.toLocaleString('id-ID');
}

// =======================
// Hapus Item Keranjang
// =======================
function hapusItem(index) {
  const keranjang = JSON.parse(localStorage.getItem("keranjang")) || [];

  keranjang.splice(index, 1);

  localStorage.setItem("keranjang", JSON.stringify(keranjang));

  tampilkanKeranjang();
  updateJumlahKeranjang();
}

// =======================
// Hapus Semua Keranjang
// =======================
function hapusSemuaItem() {
  localStorage.removeItem("keranjang");

  tampilkanKeranjang();
  updateJumlahKeranjang();
}

// =======================
// Enter to Search
// =======================
const input = document.getElementById('searchInput');
const button = document.getElementById('searchBtn');

if (input && button) {
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      button.click();
    }
  });
}

// =======================
// Load Keranjang
// =======================
if (document.getElementById('listKeranjang')) {
  tampilkanKeranjang();
}

// =======================
// Edit Profile
// =======================
const namaInput = document.getElementById("nama");
const emailInput = document.getElementById("email");
const teleponInput = document.getElementById("telepon");
const alamatInput = document.getElementById("alamat");
const btnEdit = document.querySelector(".btn-edit");

if (namaInput && emailInput && teleponInput && alamatInput && btnEdit) {
  document.addEventListener("DOMContentLoaded", () => {
    const data = JSON.parse(localStorage.getItem("profil")) || {};

    if (data.nama) namaInput.value = data.nama;
    if (data.email) emailInput.value = data.email;
    if (data.telepon) teleponInput.value = data.telepon;
    if (data.alamat) alamatInput.value = data.alamat;

    [namaInput, emailInput, teleponInput, alamatInput]
      .forEach(i => i.disabled = true);
  });

  btnEdit.addEventListener("click", function (e) {
    e.preventDefault();

    const isDisabled = namaInput.disabled;

    if (isDisabled) {
      [namaInput, emailInput, teleponInput, alamatInput]
        .forEach(i => i.disabled = false);

      btnEdit.textContent = "Simpan Profil";
      btnEdit.classList.remove("btn-edit");
      btnEdit.classList.add("btn-success");

    } else {
      const data = {
        nama: namaInput.value,
        email: emailInput.value,
        telepon: teleponInput.value,
        alamat: alamatInput.value
      };

      localStorage.setItem("profil", JSON.stringify(data));

      [namaInput, emailInput, teleponInput, alamatInput]
        .forEach(i => i.disabled = true);

      btnEdit.textContent = "Edit Profil";
      btnEdit.classList.remove("btn-success");
      btnEdit.classList.add("btn-edit");

      alert("Data berhasil disimpan.");
    }
  });
}

// =======================
// Google Maps
// =======================
function bukaMaps() {
  const alamat = document.getElementById("alamat")?.value || "";

  if (alamat.trim() !== "") {
    const query = encodeURIComponent(alamat);

    window.open(
      `https://www.google.com/maps/search/?api=1&query=${query}`,
      "_blank"
    );
  } else {
    alert("Silakan isi alamat terlebih dahulu.");
  }
}

// =======================
// Fetch with Token USER
// =======================
async function fetchWithToken(url, options = {}) {
  let token = localStorage.getItem("token");

  if (!token) return null;

  const requestOptions = { ...options };
  const headers = { ...(requestOptions.headers || {}) };

  headers.Authorization = "Bearer " + token;

  // Jangan mengatur Content-Type untuk FormData.
  if (
    !(requestOptions.body instanceof FormData) &&
    requestOptions.body !== undefined
  ) {
    headers["Content-Type"] =
      headers["Content-Type"] || "application/json";
  }

  requestOptions.headers = headers;
  requestOptions.credentials = "include";

  let response = await fetch(url, requestOptions);

  // Jika access token kedaluwarsa, coba refresh token user.
  if (response.status === 401 || response.status === 403) {
    const refresh = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        role: "user"
      })
    });

    if (!refresh.ok) {
      localStorage.removeItem("token");
      localStorage.removeItem("expiresAt");
      return null;
    }

    const data = await refresh.json();

    if (!data.accessToken) {
      localStorage.removeItem("token");
      localStorage.removeItem("expiresAt");
      return null;
    }

    localStorage.setItem("token", data.accessToken);

    requestOptions.headers.Authorization =
      "Bearer " + data.accessToken;

    response = await fetch(url, requestOptions);
  }

  return response;
}

// =======================
// Toggle Popup Keranjang
// =======================
function toggleKeranjangPopup() {
  const popup = document.getElementById("popupKeranjang");
  const overlay = document.getElementById("keranjangOverlay");

  if (!popup || !overlay) return;

  const isVisible = popup.style.transform === "translateX(0%)";

  if (isVisible) {
    popup.style.transform = "translateX(100%)";
    overlay.style.display = "none";
  } else {
    popup.style.transform = "translateX(0%)";
    overlay.style.display = "block";

    tampilkanIsiKeranjang();
  }
}

// =======================
// Tampilkan Popup Keranjang
// =======================
function tampilkanIsiKeranjang() {
  const isi = document.getElementById("isiKeranjang");
  const totalContainer = document.getElementById("keranjangTotal");

  if (!isi || !totalContainer) return;

  const keranjang = JSON.parse(localStorage.getItem("keranjang")) || [];

  isi.innerHTML = "";

  if (keranjang.length === 0) {
    isi.innerHTML = `
      <p class="text-muted text-center mt-4">
        Keranjang masih kosong.
      </p>
    `;

    totalContainer.innerHTML = "";
    return;
  }

  let total = 0;

  keranjang.forEach((item, index) => {
    const subtotal = item.harga * item.jumlah;

    total += subtotal;

    isi.innerHTML += `
      <div class="keranjang-item">
        <div class="info">
          <strong>${item.nama}</strong><br>
          <small>
            Rp${item.harga.toLocaleString('id-ID')} x ${item.jumlah}
          </small>
        </div>

        <div class="controls">
          <button
            class="btn btn-sm btn-outline-secondary"
            onclick="ubahJumlah(${index}, -1)"
          >–</button>

          <span>${item.jumlah}</span>

          <button
            class="btn btn-sm btn-outline-secondary"
            onclick="ubahJumlah(${index}, 1)"
          >+</button>

          <button
            class="btn btn-sm btn-danger"
            onclick="hapusItemKeranjang(${index})"
          >
            <i class="fa fa-trash"></i>
          </button>
        </div>
      </div>
    `;
  });

  totalContainer.innerHTML = `
    <div class="mt-3">
      <div class="d-flex justify-content-between mb-2">
        <strong>Total:</strong>
        <strong>Rp${total.toLocaleString('id-ID')}</strong>
      </div>

      <a href="keranjang.html" class="btn btn-detail w-100">
        Lihat Detail
      </a>
    </div>
  `;
}

// =======================
// Hapus Item Popup
// =======================
function hapusItemKeranjang(index) {
  let keranjang = JSON.parse(localStorage.getItem("keranjang")) || [];

  keranjang.splice(index, 1);

  localStorage.setItem("keranjang", JSON.stringify(keranjang));

  tampilkanIsiKeranjang();
  updateJumlahKeranjang();
}

// =======================
// Update Jumlah Keranjang
// =======================
function updateJumlahKeranjang() {
  const keranjang = JSON.parse(
    localStorage.getItem("keranjang")
  ) || [];

  const keranjangCount = document.getElementById("keranjangCount");

  if (keranjangCount) {
    keranjangCount.textContent = keranjang.length;
  }
}

// =======================
// Ubah Jumlah Keranjang
// =======================
function ubahJumlah(index, delta) {
  const keranjang = JSON.parse(localStorage.getItem("keranjang")) || [];

  if (!keranjang[index]) return;

  keranjang[index].jumlah += delta;

  if (keranjang[index].jumlah <= 0) {
    keranjang.splice(index, 1);
  }

  localStorage.setItem("keranjang", JSON.stringify(keranjang));

  tampilkanIsiKeranjang();
  updateJumlahKeranjang();
}

// =======================
// Toggle Popup Riwayat
// =======================
function toggleRiwayatPopup() {
  const panel = document.getElementById('popupRiwayat');
  const overlay = document.getElementById('riwayatOverlay');

  if (!panel || !overlay) return;

  if (panel.classList.contains('active')) {
    panel.classList.remove('active');
    overlay.style.display = 'none';
  } else {
    panel.classList.add('active');
    overlay.style.display = 'block';

    loadRiwayatMini();
  }
}

// =======================
// Load Riwayat Mini
// =======================
async function loadRiwayatMini() {
  const container = document.getElementById("isiRiwayat");
  const countBadge = document.getElementById("riwayatCount");

  if (!container) return;

  container.innerHTML = `
    <p class="text-muted text-center">Memuat...</p>
  `;

  try {
    const token = localStorage.getItem("token");

    if (!token) {
      container.innerHTML = `
        <p class="text-danger text-center">
          Anda belum login.
        </p>
      `;

      if (countBadge) countBadge.style.display = "none";
      return;
    }

    const res = await fetchWithToken(
      `${API_BASE_URL}/api/transactions/mine`
    );

    if (!res) {
      container.innerHTML = `
        <p class="text-danger text-center">
          Sesi login berakhir. Silakan login kembali.
        </p>
      `;

      if (countBadge) countBadge.style.display = "none";
      return;
    }

    const data = await res.json();

    if (!res.ok || !Array.isArray(data)) {
      throw new Error(
        data?.message ||
        data?.error ||
        "Format data transaksi tidak sesuai."
      );
    }

    const belumSelesai = data.filter(
      trx => trx.statusPenyelesaian !== 'selesai'
    );

    const totalCount = data.length;

    if (countBadge) {
      if (belumSelesai.length > 0) {
        countBadge.textContent = belumSelesai.length;
        countBadge.style.display = "inline-block";
      } else {
        countBadge.style.display = "none";
      }
    }

    if (!data.length) {
      container.innerHTML = `
        <p class="text-muted text-center mt-4">
          Belum ada transaksi.
        </p>
      `;

      return;
    }

    let totalSemua = 0;

    const htmlRiwayat = data.slice(0, 5).map(trx => {
      const idTrx = trx._id.slice(-6);
      const total = trx.total;

      totalSemua += total;

      const status =
        trx.statusPenyelesaian ||
        trx.statusPengiriman ||
        trx.statusPembayaran ||
        "belum";

      const badgeClass = getBadgeColor(status);

      const tanggal = new Date(trx.createdAt).toLocaleDateString(
        'id-ID',
        {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        }
      );

      return `
        <div class="keranjang-item">
          <div class="info">
            <strong>ID: ${idTrx}</strong><br>
            <small>${tanggal}</small><br>
            <span class="badge bg-${badgeClass}">
              ${status}
            </span>
          </div>

          <div class="controls">
            <span>
              <strong>Rp${total.toLocaleString('id-ID')}</strong>
            </span>
          </div>
        </div>
      `;
    }).join("");

    container.innerHTML = htmlRiwayat + `
      <div class="mt-3 border-top pt-2">

        <div class="d-flex justify-content-between small mb-2 text-muted">
          Menampilkan ${Math.min(5, totalCount)} dari ${totalCount} transaksi
        </div>

        <div class="d-flex justify-content-between mb-2">
          <strong>Total semua transaksi:</strong>
          <strong>Rp${totalSemua.toLocaleString('id-ID')}</strong>
        </div>

        <a href="riwayat.html" class="btn btn-detail w-100">
          Lihat Selengkapnya
        </a>

      </div>
    `;

  } catch (err) {
    console.error("Gagal memuat riwayat:", err);

    container.innerHTML = `
      <p class="text-danger text-center">
        Gagal memuat riwayat.
      </p>
    `;

    if (countBadge) countBadge.style.display = "none";
  }
}

// =======================
// Load Riwayat Otomatis
// =======================
window.addEventListener("DOMContentLoaded", loadRiwayatMini);

// =======================
// Badge Status Transaksi
// =======================
function getBadgeColor(status) {
  const map = {
    pending: "warning",
    diterima: "success",
    dikirim: "info",
    selesai: "success",
    batal: "danger"
  };

  return map[status] || "secondary";
}

// =======================
// Update Keranjang Saat Halaman Dibuka
// =======================
document.addEventListener("DOMContentLoaded", () => {
  updateJumlahKeranjang();
});