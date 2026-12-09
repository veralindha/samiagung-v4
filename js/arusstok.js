/* ============================================================
 * ARUS STOK - riwayat stok masuk/keluar per produk
 * Data diambil sekali dari server, pencarian & filter dikerjakan
 * di browser sehingga langsung terasa saat mengetik.
 * ============================================================ */
let ARUS_ALL = [];
let ARUS_VIEW = [];
let ARUS_SHOWN = 0;
let ARUS_SATUAN = {};
const ARUS_PAGE_SIZE = 50;
const ARUS_BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const ARUS_BADGE = {
  'Stok Awal': 'badge-green',
  'Restok': 'badge-green',
  'Penjualan': 'badge-gold',
  'Pembatalan Penjualan': 'badge-blue',
  'Koreksi Stok': 'badge-gray',
  'Edit Produk': 'badge-gray'
};

function arusEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function arusNum(n) {
  return Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

function loadArusStokPage() {
  serverCall('getArusStok', [{}], function (res) {
    ARUS_ALL = res.rows || [];
    ARUS_SATUAN = {};
    (res.produkList || []).forEach(p => { ARUS_SATUAN[p.ID] = p.Satuan; });

    fillArusSelect('arus-filter-produk', 'Semua Produk',
      (res.produkList || []).map(p => ({ v: p.ID, t: p.NamaProduk })));
    fillArusSelect('arus-filter-jenis', 'Semua Jenis',
      (res.jenisList || []).map(j => ({ v: j, t: j })));

    if (res.terpotong) showToast('Hanya 5.000 catatan terbaru yang ditampilkan. Gunakan filter tanggal.', true);
    filterArusStok();
  });
}

/* Isi dropdown tanpa menghapus pilihan yang sedang aktif */
function fillArusSelect(id, labelSemua, opts) {
  const el = document.getElementById(id);
  const cur = el.value;
  el.innerHTML = '<option value="">' + labelSemua + '</option>' +
    opts.map(o => '<option value="' + arusEsc(o.v) + '">' + arusEsc(o.t) + '</option>').join('');
  if (opts.some(o => o.v === cur)) el.value = cur;
}

function filterArusStok() {
  const q = document.getElementById('arus-search').value.trim().toLowerCase();
  const produk = document.getElementById('arus-filter-produk').value;
  const jenis = document.getElementById('arus-filter-jenis').value;
  const dari = document.getElementById('arus-filter-dari').value;
  const sampai = document.getElementById('arus-filter-sampai').value;

  ARUS_VIEW = ARUS_ALL.filter(r => {
    if (produk && r.produkId !== produk) return false;
    if (jenis && r.jenis !== jenis) return false;
    const tgl = String(r.waktu).slice(0, 10);
    if (dari && tgl < dari) return false;
    if (sampai && tgl > sampai) return false;
    if (q) {
      const hay = (r.namaProduk + ' ' + r.jenis + ' ' + r.referensi + ' ' + r.catatan).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  ARUS_SHOWN = 0;
  document.getElementById('arus-table-body').innerHTML = '';
  renderArusRingkasan();
  tampilkanLebihBanyakArus();
}

function resetFilterArusStok() {
  ['arus-search', 'arus-filter-produk', 'arus-filter-jenis', 'arus-filter-dari', 'arus-filter-sampai']
    .forEach(id => { document.getElementById(id).value = ''; });
  filterArusStok();
}

function renderArusRingkasan() {
  let masuk = 0, keluar = 0;
  const satuan = new Set();
  ARUS_VIEW.forEach(r => { masuk += r.masuk; keluar += r.keluar; satuan.add(ARUS_SATUAN[r.produkId] || ''); });
  // jumlah dari produk berbeda satuan tidak bisa dijumlah dengan satuan
  const unit = satuan.size === 1 ? ' ' + [...satuan][0] : '';
  document.getElementById('arus-total-masuk').textContent = arusNum(masuk) + unit;
  document.getElementById('arus-total-keluar').textContent = arusNum(keluar) + unit;
  document.getElementById('arus-total-catatan').textContent = arusNum(ARUS_VIEW.length);
}

function waktuArus(w) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(w || '');
  if (!m) return { tgl: arusEsc(w || '-'), jam: '' };
  return { tgl: parseInt(m[3], 10) + ' ' + ARUS_BULAN[parseInt(m[2], 10) - 1] + ' ' + m[1], jam: m[4] + ':' + m[5] };
}

function tampilkanLebihBanyakArus() {
  const body = document.getElementById('arus-table-body');
  const countEl = document.getElementById('arus-count');
  const moreBtn = document.getElementById('arus-more');

  if (ARUS_VIEW.length === 0) {
    body.innerHTML = '<tr class="empty-row"><td colspan="8"><div class="empty-state"><div class="emoji">📭</div>' +
      (ARUS_ALL.length === 0 ? 'Belum ada catatan arus stok' : 'Tidak ada catatan yang cocok dengan pencarian/filter') + '</div></td></tr>';
    countEl.textContent = '';
    moreBtn.style.display = 'none';
    return;
  }

  const next = ARUS_VIEW.slice(ARUS_SHOWN, ARUS_SHOWN + ARUS_PAGE_SIZE);
  body.insertAdjacentHTML('beforeend', next.map(r => {
    const w = waktuArus(r.waktu);
    const sat = ARUS_SATUAN[r.produkId] ? arusEsc(ARUS_SATUAN[r.produkId]) : '';
    const stok = (r.stokSebelum == null || r.stokSesudah == null)
      ? '<span class="arus-muted">-</span>'
      : arusNum(r.stokSebelum) + ' → <strong>' + arusNum(r.stokSesudah) + '</strong>';
    return `
      <tr>
        <td class="nowrap">${w.tgl}<div class="arus-sub">${w.jam}</div></td>
        <td class="nowrap"><strong>${arusEsc(r.namaProduk)}</strong>${sat ? '<div class="arus-sub">satuan: ' + sat + '</div>' : ''}</td>
        <td><span class="badge badge-sm ${ARUS_BADGE[r.jenis] || 'badge-gray'}">${arusEsc(r.jenis)}</span></td>
        <td class="num nowrap arus-in">${r.masuk ? '+' + arusNum(r.masuk) : '<span class="arus-muted">-</span>'}</td>
        <td class="num nowrap arus-out">${r.keluar ? '−' + arusNum(r.keluar) : '<span class="arus-muted">-</span>'}</td>
        <td class="num nowrap">${stok}</td>
        <td class="arus-ref">${arusEsc(r.referensi) || '<span class="arus-muted">-</span>'}</td>
        <td class="arus-catatan">${arusEsc(r.catatan) || '<span class="arus-muted">-</span>'}</td>
      </tr>`;
  }).join(''));
  ARUS_SHOWN += next.length;

  countEl.textContent = 'Menampilkan ' + arusNum(ARUS_SHOWN) + ' dari ' + arusNum(ARUS_VIEW.length) + ' catatan';
  moreBtn.style.display = ARUS_SHOWN < ARUS_VIEW.length ? '' : 'none';
}
