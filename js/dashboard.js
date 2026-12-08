let chartBulanan = null;
let chartProduk = null;

/* Tampilan grafik (warna & gaya saja), mengikuti tema terang/gelap */
const CHART_THEMES = {
  light: {
    line: '#3F7D68', fill: 'rgba(63,125,104,0.10)', point: '#FFFFFF',
    bar: '#5E9C86', barHover: '#3F7D68', grid: '#EDF2EF', text: '#6B7A73',
    tipBg: '#1F2D27', tipTitle: '#FFFFFF', tipBody: '#E5F0EA'
  },
  dark: {
    line: '#6DBFA2', fill: 'rgba(109,191,162,0.14)', point: '#16201B',
    bar: '#5FA88F', barHover: '#8CCBB2', grid: '#25342D', text: '#9DAEA6',
    tipBg: '#EAF2EE', tipTitle: '#14201A', tipBody: '#2B3B34'
  }
};

function chartTheme() {
  return CHART_THEMES[document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'];
}

function applyChartDefaults() {
  if (!window.Chart) return;
  Chart.defaults.font.family = "'DM Sans', 'Inter', 'Segoe UI', sans-serif";
  Chart.defaults.font.size = 12;
  Chart.defaults.color = chartTheme().text;
}

function chartTooltip() {
  const T = chartTheme();
  return {
    backgroundColor: T.tipBg,
    titleColor: T.tipTitle,
    bodyColor: T.tipBody,
    padding: 10,
    cornerRadius: 10,
    displayColors: false,
    boxPadding: 4
  };
}

function formatTickRupiah(v) {
  if (v >= 1000000) return 'Rp ' + (v / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
  if (v >= 1000) return 'Rp ' + (v / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' rb';
  return 'Rp ' + v;
}

function loadDashboardPage() {
  serverCall('getDashboardStats', [], renderDashboard);
}

let LAST_DASHBOARD_STATS = null;

function renderDashboard(stats) {
  LAST_DASHBOARD_STATS = stats;
  document.getElementById('stat-omzet').textContent = formatRupiah(stats.totalOmzetBulanIni);
  document.getElementById('stat-transaksi').textContent = stats.transaksiBulanIni;
  document.getElementById('stat-produk').textContent = stats.totalProduk;
  document.getElementById('stat-pelanggan').textContent = stats.totalPelanggan;

  renderLowStock(stats.produkStokMenipis);
  renderTopProduk(stats.perProduk);
  renderChartBulanan(stats.per6Bulan);
  renderChartProduk(stats.perProduk);
}

function renderLowStock(list) {
  const el = document.getElementById('low-stock-list');
  if (!list || list.length === 0) {
    el.innerHTML = '<div class="empty-state"><div class="emoji">✅</div>Semua stok aman</div>';
    return;
  }
  el.innerHTML = list.map(p => `
    <div class="low-stock-item">
      <span>${p.NamaProduk}</span>
      <span class="badge badge-red">${p.Stok} ${p.Satuan} tersisa</span>
    </div>
  `).join('');
}

function renderTopProduk(list) {
  const el = document.getElementById('top-produk-list');
  if (!list || list.length === 0) {
    el.innerHTML = '<div class="empty-state"><div class="emoji">📭</div>Belum ada data penjualan</div>';
    return;
  }
  el.innerHTML = list.slice(0, 5).map((p, i) => `
    <div class="low-stock-item">
      <span>${i + 1}. ${p.nama}</span>
      <span class="badge badge-gold">${formatRupiah(p.total)}</span>
    </div>
  `).join('');
}

function renderChartBulanan(data) {
  const T = chartTheme();
  const ctx = document.getElementById('chart-bulanan');
  const labels = data.map(d => {
    const parts = d.bulan.split('-');
    const bulanNama = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    return bulanNama[parseInt(parts[1], 10) - 1] + ' ' + parts[0].slice(2);
  });
  const values = data.map(d => d.total);

  applyChartDefaults();
  if (chartBulanan) chartBulanan.destroy();
  chartBulanan = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Omzet',
        data: values,
        borderColor: T.line,
        backgroundColor: T.fill,
        borderWidth: 2.5,
        fill: true,
        tension: 0.35,
        pointBackgroundColor: T.point,
        pointBorderColor: T.line,
        pointBorderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6
      }]
    },
    options: {
      plugins: {
        legend: { display: false },
        tooltip: Object.assign({}, chartTooltip(), {
          callbacks: { label: c => ' ' + formatRupiah(c.parsed.y) }
        })
      },
      scales: {
        y: { ticks: { callback: formatTickRupiah, color: T.text }, grid: { color: T.grid }, border: { display: false } },
        x: { ticks: { color: T.text }, grid: { display: false }, border: { display: false } }
      }
    }
  });
}

function renderChartProduk(list) {
  const T = chartTheme();
  const ctx = document.getElementById('chart-produk');
  const top = list.slice(0, 6);
  applyChartDefaults();
  if (chartProduk) chartProduk.destroy();
  chartProduk = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: top.map(p => p.nama),
      datasets: [{
        label: 'Qty Terjual',
        data: top.map(p => p.qty),
        backgroundColor: T.bar,
        hoverBackgroundColor: T.barHover,
        borderRadius: 8,
        maxBarThickness: 44
      }]
    },
    options: {
      plugins: { legend: { display: false }, tooltip: chartTooltip() },
      scales: {
        y: { beginAtZero: true, ticks: { color: T.text }, grid: { color: T.grid }, border: { display: false } },
        x: { ticks: { color: T.text }, grid: { display: false }, border: { display: false } }
      }
    }
  });
}

/* Gambar ulang grafik saat tema berganti (tanpa memuat ulang data) */
document.addEventListener('themechange', function () {
  if (!LAST_DASHBOARD_STATS) return;
  renderChartBulanan(LAST_DASHBOARD_STATS.per6Bulan);
  renderChartProduk(LAST_DASHBOARD_STATS.perProduk);
});
