// =========================================================================
// KONFIGURASI UTAMA (WAJIB DIISI)
// =========================================================================
// Ganti tulisan di dalam tanda kutip dengan URL Web App dari Google Apps Script Anda
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyta9sxnM7dm1d9gapFw41h_XwI_Y059n8hKfDrXvw8bgS4MedIK6d7j7n9YDGeknOKFw/exec";

// PIN untuk membuka Dashboard Admin (Bisa Anda ubah sesuai keinginan)
const ADMIN_PIN = "212027"; 

let allTicketsData = [];
let currentFilter = "ALL";
let isAdminLoggedIn = false;

const themeToggleBtn = document.getElementById("themeToggleBtn");
themeToggleBtn.addEventListener("click", () => {
  const isDark = document.body.dataset.theme !== "dark";
  document.body.dataset.theme = isDark ? "dark" : "light";
  themeToggleBtn.innerHTML = isDark ? '<span aria-hidden="true">&#9728;&#65039;</span>' : '<span aria-hidden="true">&#127769;</span>';
  themeToggleBtn.setAttribute("aria-label", `Aktifkan mode ${isDark ? "terang" : "gelap"}`);
  themeToggleBtn.setAttribute("aria-pressed", String(isDark));
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"\x27]/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "\x27": "&#39;",
  })[char]);
}

// =========================================================================
// 1. NAVIGASI TAB (CHECK-IN PESERTA vs DASHBOARD ADMIN)
// =========================================================================
const tabBtns = document.querySelectorAll(".tab-btn");
const sections = document.querySelectorAll(".view-section");

tabBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    tabBtns.forEach((b) => b.classList.remove("active"));
    sections.forEach((s) => s.classList.remove("active"));

    btn.classList.add("active");
    const target = btn.getAttribute("data-target");
    document.getElementById(target).classList.add("active");

    // Jika admin sudah login dan berpindah ke tab Dashboard, otomatis muat data terbaru
    if (target === "admin-section" && isAdminLoggedIn) {
      fetchTicketsData();
    }
  });
});

// =========================================================================
// 2. PROSES CHECK-IN & VALIDASI TIKET (HALAMAN PESERTA)
// =========================================================================
const checkinForm = document.getElementById("checkinForm");
const submitBtn = document.getElementById("submitBtn");
const btnText = submitBtn.querySelector(".btn-text");
const loader = submitBtn.querySelector(".loader");
const resultBox = document.getElementById("resultBox");

checkinForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const kode = document.getElementById("kodeTiket").value.trim().toUpperCase();
  const nama = document.getElementById("namaLengkap").value.trim();
  const kategoriEl = document.querySelector('input[name="kategori"]:checked');
  const kategori = kategoriEl ? kategoriEl.value : "Siswa";

  if (!kode || !nama) return;

  // Cek apakah URL Google Script sudah diganti
  if (SCRIPT_URL === "PASTE_URL_WEB_APP_GOOGLE_SCRIPT_DISINI" || !SCRIPT_URL.startsWith("http")) {
    resultBox.className = "result-box invalid";
    resultBox.innerHTML = `⚠️ <strong>Konfigurasi Belum Selesai!</strong><br>Admin belum memasukkan URL Google Apps Script ke dalam file <code>script.js</code>.`;
    resultBox.classList.remove("hidden");
    return;
  }

  // Aktifkan status loading pada tombol
  submitBtn.disabled = true;
  btnText.textContent = "Memverifikasi Tiket...";
  loader.classList.remove("hidden");
  resultBox.classList.add("hidden");

  try {
    const response = await fetch(SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify({ kode, nama, kategori }),
    });

    const result = await response.json();

    resultBox.className = "result-box"; // Reset class warna kotak hasil

    if (result.status === "valid") {
      resultBox.classList.add("valid");
      resultBox.innerHTML = `✅ <strong>TIKET VALID!</strong><br>${escapeHtml(result.message)}`;
      checkinForm.reset(); // Kosongkan form setelah berhasil check-in
    } else if (result.status === "double") {
      resultBox.classList.add("double");
      resultBox.innerHTML = `⚠️ <strong>PERINGATAN DOUBLE TICKET!</strong><br>${escapeHtml(result.message)}`;
    } else {
      resultBox.classList.add("invalid");
      resultBox.innerHTML = `❌ <strong>TIKET DITOLAK / PALSU!</strong><br>${escapeHtml(result.message)}`;
    }

    resultBox.classList.remove("hidden");
  } catch (error) {
    resultBox.className = "result-box invalid";
    resultBox.innerHTML = `❌ <strong>Gagal Terhubung ke Server!</strong><br>Pastikan koneksi internet stabil dan deployment Google Apps Script diatur ke akses "Siapa saja (Anyone)".`;
    resultBox.classList.remove("hidden");
  } finally {
    // Kembalikan tombol ke keadaan normal
    submitBtn.disabled = false;
    btnText.textContent = "Verifikasi & Masuk Acara";
    loader.classList.add("hidden");
  }
});

// =========================================================================
// 3. SISTEM LOGIN & KEAMANAN DASHBOARD ADMIN
// =========================================================================
const adminLoginForm = document.getElementById("adminLoginForm");
const adminLoginBox = document.getElementById("adminLoginBox");
const adminDashboardContent = document.getElementById("adminDashboardContent");

adminLoginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const pinInput = document.getElementById("adminPin").value.trim();

  if (pinInput === ADMIN_PIN) {
    isAdminLoggedIn = true;
    adminLoginBox.classList.add("hidden");
    adminDashboardContent.classList.remove("hidden");
    fetchTicketsData();
  } else {
    alert("PIN Panitia salah! Silakan masukkan PIN yang benar.");
    document.getElementById("adminPin").value = "";
  }
});

document.getElementById("logoutAdminBtn").addEventListener("click", () => {
  isAdminLoggedIn = false;
  document.getElementById("adminPin").value = "";
  adminDashboardContent.classList.add("hidden");
  adminLoginBox.classList.remove("hidden");
});

// =========================================================================
// 4. AMBIL DATA DARI GOOGLE SHEETS & TAMPILKAN DI DASHBOARD ADMIN
// =========================================================================
async function fetchTicketsData() {
  const tbody = document.getElementById("ticketTableBody");
  tbody.innerHTML = `<tr><td colspan="6" class="empty-state">⏳ Mengambil data terbaru dari Google Sheets...</td></tr>`;

  try {
    const res = await fetch(SCRIPT_URL);
    const json = await res.json();

    if (json.status === "success") {
      allTicketsData = json.data || [];
      updateStatistics();
      renderTable();

      const now = new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      document.getElementById("lastUpdated").textContent = `Terakhir diperbarui pukul ${now} WIB`;
    } else {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state">⚠️ Data gagal dibaca dari Spreadsheet.</td></tr>`;
    }
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">❌ Gagal memuat data. Pastikan URL Apps Script di script.js sudah benar.</td></tr>`;
  }
}

// Tombol Refresh Manual
document.getElementById("refreshBtn").addEventListener("click", fetchTicketsData);

// =========================================================================
// 5. HITUNG STATISTIK KEHADIRAN & PROGRESS BAR
// =========================================================================
function updateStatistics() {
  const total = allTicketsData.length;
  const hadirList = allTicketsData.filter(
    (t) => String(t.Status || "").trim().toUpperCase() === "HADIR"
  );
  const hadir = hadirList.length;
  const belum = total - hadir;
  const persen = total > 0 ? Math.round((hadir / total) * 100) : 0;

  // Hitung rincian berdasarkan kategori (Siswa, Guru, Tamu)
  let siswa = 0;
  let guru = 0;
  let tamu = 0;

  hadirList.forEach((t) => {
    const kat = String(t.Kategori || "").toLowerCase();
    if (kat.includes("siswa")) siswa++;
    else if (kat.includes("guru")) guru++;
    else if (kat.includes("tamu")) tamu++;
  });

  document.getElementById("statTotal").textContent = total;
  document.getElementById("statHadir").textContent = hadir;
  document.getElementById("statBelum").textContent = belum;
  document.getElementById("statPersen").textContent = `${persen}% dari total tiket`;
  document.getElementById("progressBar").style.width = `${persen}%`;

  document.getElementById("countSiswa").textContent = siswa;
  document.getElementById("countGuru").textContent = guru;
  document.getElementById("countTamu").textContent = tamu;
}

// =========================================================================
// 6. RENDER TABEL, PENCARIAN & FILTER STATUS
// =========================================================================
function renderTable() {
  const tbody = document.getElementById("ticketTableBody");
  const keyword = document.getElementById("searchInput").value.toLowerCase().trim();

  const filtered = allTicketsData.filter((item) => {
    const status = String(item.Status || "BELUM").trim().toUpperCase();

    // Filter berdasarkan tombol status (Semua / Sudah Hadir / Belum Hadir)
    const matchStatus =
      currentFilter === "ALL" ||
      (currentFilter === "HADIR" && status === "HADIR") ||
      (currentFilter === "BELUM" && status !== "HADIR");

    // Filter berdasarkan kolom pencarian
    const textCombined = `${item.Kode_Tiket || ""} ${item.Nama_Terdaftar || ""} ${item.Nama_Hadir || ""} ${item.Kategori || ""}`.toLowerCase();
    const matchKeyword = textCombined.includes(keyword);

    return matchStatus && matchKeyword;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Tidak ada data tiket yang cocok dengan pencarian atau filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((row) => {
      const isHadir = String(row.Status || "").trim().toUpperCase() === "HADIR";
      return `
        <tr>
          <td><strong>${escapeHtml(row.Kode_Tiket || "-")}</strong></td>
          <td>${escapeHtml(row.Nama_Terdaftar || "-")}</td>
          <td>${row.Nama_Hadir ? escapeHtml(row.Nama_Hadir) : "<span class='not-filled'>Belum diisi</span>"}</td>
          <td>${escapeHtml(row.Kategori || "-")}</td>
          <td>
            <span class="badge ${isHadir ? "badge-hadir" : "badge-belum"}">
              ${isHadir ? "HADIR" : "BELUM HADIR"}
            </span>
          </td>
          <td>${escapeHtml(row.Waktu_Checkin || "-")}</td>
        </tr>
      `;
    })
    .join("");
}

// Event listener untuk tombol filter status
document.querySelectorAll(".filter-btn").forEach((btn) => {
btn.addEventListener("click", () => {
document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
btn.classList.add("active");
currentFilter = btn.getAttribute("data-filter");
renderTable();
});
});
// Event listener untuk input pencarian real-time
document.getElementById("searchInput").addEventListener("input", renderTable);
//

// =========================================================================
// 7. FITUR UNDUH LAPORAN KEHADIRAN (.CSV)
// =========================================================================
document.getElementById("exportCsvBtn").addEventListener("click", () => {
if (allTicketsData.length === 0) {
alert("Belum ada data tiket untuk diunduh.");
return;
}
const headers = [
"Kode_Tiket",
"Nama_Terdaftar",
"Nama_Hadir",
"Kategori",
"Status",
"Waktu_Checkin",
];
const csvRows = [
headers.join(","),
...allTicketsData.map((row) =>
headers
.map((field) => `"${String(row[field] ?? "").replace(/"/g, '""')}"`)
.join(",")
),
];
const blob = new Blob(["\uFEFF", csvRows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = "Laporan_Kehadiran_ASTARAKA_18.csv";
document.body.appendChild(a);
a.click();
document.body.removeChild(a);
setTimeout(() => URL.revokeObjectURL(url), 1000);
});

