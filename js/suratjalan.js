/* ============================================================
 * PDF SURAT JALAN & NOTA (dibuat di browser dengan pdf-lib)
 * Kertas: lebar 11 inci x tinggi 9,5 inci (landscape), tata letak
 * mengikuti contoh nota CV Sami Agung.
 * ============================================================ */
const SJ_PAGE_W = 11 * 72;     // 792 pt
const SJ_PAGE_H = 9.5 * 72;    // 684 pt
const SJ_MAX_ROWS = 16;        // jumlah baris barang per halaman

const SJ_COMPANY = {
  nama: 'CV SAMI AGUNG JATIREJO',
  alamat: 'Jl Kalipait No.36 Glagahagung Kec. Purwoharjo Kab. Banyuwangi',
  telp: '0812-2463-9045',
  ttd: 'CV SAMI AGUNG',
  bank: [
    { bank: 'BCA', nama: 'SAMI AGUNG JATIREJO CV', noRek: '898-088-1181' },
    { bank: 'BRI', nama: 'CV SAMI AGUNG JATIREJO', noRek: '6115-01-000021-56-8' }
  ]
};

function sjFormatAngka(n) {
  n = Math.round(Number(n) || 0);
  return (n < 0 ? '-' : '') + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function sjTerbilang(n) {
  n = Math.floor(Math.abs(Number(n) || 0));
  const sat = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan'];
  function c(x) {
    x = Math.floor(x);
    if (x < 12) return sat[x];
    if (x < 20) return (c(x - 10) + ' Belas').trim();
    if (x < 100) return (c(Math.floor(x / 10)) + ' Puluh ' + c(x % 10)).trim();
    if (x < 200) return ('Seratus ' + c(x - 100)).trim();
    if (x < 1000) return (c(Math.floor(x / 100)) + ' Ratus ' + c(x % 100)).trim();
    if (x < 2000) return ('Seribu ' + c(x - 1000)).trim();
    if (x < 1e6) return (c(Math.floor(x / 1e3)) + ' Ribu ' + c(x % 1e3)).trim();
    if (x < 1e9) return (c(Math.floor(x / 1e6)) + ' Juta ' + c(x % 1e6)).trim();
    if (x < 1e12) return (c(Math.floor(x / 1e9)) + ' Miliar ' + c(x % 1e9)).trim();
    return (c(Math.floor(x / 1e12)) + ' Triliun ' + c(x % 1e12)).trim();
  }
  return n === 0 ? 'Nol' : c(n).replace(/\s+/g, ' ').trim();
}

/* Tanggal "2026-11-26" atau Date -> "26 November 2026" */
function sjFormatTanggal(t) {
  let d = t instanceof Date ? t : new Date(String(t).slice(0, 10) + 'T00:00:00');
  if (isNaN(d.getTime())) return String(t || '');
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

/* Font standar PDF hanya mendukung Latin-1: ganti karakter lain dengan "?" */
function sjBersih(s) {
  return String(s == null ? '' : s).replace(/[^\x20-\x7E -ÿ]/g, '?');
}

let SJ_LOGO_BYTES = null;
async function sjMuatLogo() {
  if (SJ_LOGO_BYTES) return SJ_LOGO_BYTES;
  try {
    const res = await fetch('logo-nota.jpg');
    if (!res.ok) return null;
    SJ_LOGO_BYTES = await res.arrayBuffer();
    return SJ_LOGO_BYTES;
  } catch (e) { return null; }
}

/**
 * data = {
 *   noSuratJalan, tanggal (string/Date),
 *   pelanggan: { Nama, Alamat, Kontak },
 *   kendaraan, sopir, noPO (opsional),
 *   items: [{ produkId, namaProduk, namaSubProduk, qty, satuan, harga, total }]
 * }
 * Mengembalikan PDF sebagai string base64.
 */
async function buatPdfSuratJalan(data) {
  if (!window.PDFLib) throw new Error('Library PDF belum termuat.');
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const W = SJ_PAGE_W, H = SJ_PAGE_H;

  const pdf = await PDFDocument.create();
  const fReg = await pdf.embedFont(StandardFonts.Helvetica);
  const fBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fIt = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const logoBytes = await sjMuatLogo();
  let logo = null;
  if (logoBytes) { try { logo = await pdf.embedJpg(logoBytes); } catch (e) { logo = null; } }

  const black = rgb(0, 0, 0);
  const items = data.items || [];
  const grandTotal = items.reduce((s, i) => s + (Number(i.total) || 0), 0);
  const pages = Math.max(1, Math.ceil(items.length / SJ_MAX_ROWS));

  const L = 34, R = W - 34;           // batas kiri/kanan isi
  const COL = [34, 64, 134, 400, 460, 510, 630, 758]; // batas kolom tabel
  const ROW_H = 17, HEAD_H = 20;

  for (let pi = 0; pi < pages; pi++) {
    const page = pdf.addPage([W, H]);
    const Y = y => H - y;            // y dihitung dari atas halaman
    const line = (x1, y1, x2, y2, t) => page.drawLine({ start: { x: x1, y: Y(y1) }, end: { x: x2, y: Y(y2) }, thickness: t || 0.8, color: black });
    const box = (x, y, w, h, t) => { line(x, y, x + w, y, t); line(x, y + h, x + w, y + h, t); line(x, y, x, y + h, t); line(x + w, y, x + w, y + h, t); };
    const text = (s, x, y, o) => {
      o = o || {};
      const font = o.font || fReg, size = o.size || 10.5;
      s = sjBersih(s);
      const w = font.widthOfTextAtSize(s, size);
      let px = x;
      if (o.align === 'center') px = x - w / 2;
      else if (o.align === 'right') px = x - w;
      page.drawText(s, { x: px, y: Y(y), size: size, font: font, color: black });
      return w;
    };
    const fit = (s, font, size, maxW) => {          // potong teks yang terlalu panjang
      s = sjBersih(s);
      if (font.widthOfTextAtSize(s, size) <= maxW) return s;
      while (s.length > 1 && font.widthOfTextAtSize(s + '..', size) > maxW) s = s.slice(0, -1);
      return s + '..';
    };
    const wrap = (s, font, size, maxW, maxLines) => {
      const words = sjBersih(s).split(/\s+/).filter(Boolean);
      const out = []; let cur = '';
      words.forEach(w => {
        const t = cur ? cur + ' ' + w : w;
        if (font.widthOfTextAtSize(t, size) <= maxW || !cur) cur = t;
        else { out.push(cur); cur = w; }
      });
      if (cur) out.push(cur);
      if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = fit(out[maxLines - 1] + ' ...', font, size, maxW); }
      return out;
    };

    /* ---- bingkai halaman ---- */
    box(14, 14, W - 28, H - 28, 1);

    /* ---- kop: logo + identitas perusahaan ---- */
    if (logo) page.drawImage(logo, { x: L, y: Y(24 + 72), width: 100, height: 72 });
    text(SJ_COMPANY.nama, 144, 44, { font: fBold, size: 13 });
    wrap(SJ_COMPANY.alamat, fIt, 10.5, 215, 2).forEach((ln, i) => text(ln, 144, 60 + i * 13.5, { font: fIt }));
    text('Telp. ' + SJ_COMPANY.telp, 144, 60 + 2 * 13.5, { font: fIt });

    /* ---- judul + info ---- */
    box(500, 28, R - 500, 30, 1);
    text('SURAT JALAN & NOTA', (500 + R) / 2, 48.5, { font: fBold, size: 15, align: 'center' });
    const info = [
      ['Tgl Invoice', sjFormatTanggal(data.tanggal)],
      ['No. Invoice', data.noSuratJalan || ''],
      ['Plat Nomor', data.kendaraan || ''],
      ['Sopir', data.sopir || ''],
      ['No. PO', data.noPO || '']
    ];
    info.forEach((r, i) => {
      const y = 84 + i * 14;
      text(r[0], 500, y);
      text(':', 566, y);
      text(fit(r[1], fReg, 10.5, R - 578), 578, y);
    });

    /* ---- kepada yth ---- */
    const p = data.pelanggan || {};
    text('KEPADA YTH:', L, 114, { font: fBold });
    text(fit(p.Nama || '-', fReg, 10.5, 400), L, 128);
    const alm = wrap(p.Alamat || '', fReg, 10.5, 400, 2);
    alm.forEach((ln, i) => text(ln, L, 141 + i * 13));
    const yTelp = 141 + Math.max(alm.length, 1) * 13;
    text('Telp.   ' + (p.Kontak || '-'), L, yTelp);

    /* ---- tabel barang ---- */
    const tTop = 178;
    const tBody = SJ_MAX_ROWS * ROW_H;
    const tBottom = tTop + HEAD_H + tBody;
    box(L, tTop, R - L, tBottom - tTop, 1);
    line(L, tTop + HEAD_H, R, tTop + HEAD_H, 1);
    for (let c = 1; c < COL.length - 1; c++) line(COL[c], tTop, COL[c], tBottom, 0.8);
    const heads = ['No', 'KODE', 'NAMA BARANG', 'QTY', 'UNIT', 'UNIT PRICE', 'SUB TOTAL'];
    heads.forEach((h, c) => text(h, (COL[c] + COL[c + 1]) / 2, tTop + 14, { font: fBold, size: 10.5, align: 'center' }));

    const chunk = items.slice(pi * SJ_MAX_ROWS, (pi + 1) * SJ_MAX_ROWS);
    chunk.forEach((it, i) => {
      const y = tTop + HEAD_H + i * ROW_H + 12.5;
      const nama = String(it.namaProduk || '') + (it.namaSubProduk ? ' - ' + it.namaSubProduk : '');
      text(String(pi * SJ_MAX_ROWS + i + 1), (COL[0] + COL[1]) / 2, y, { align: 'center' });
      text(fit(String(it.produkId || '-').replace(/-/g, ''), fReg, 10.5, COL[2] - COL[1] - 8), COL[1] + 5, y);
      text(fit(nama.toUpperCase(), fReg, 10.5, COL[3] - COL[2] - 10), COL[2] + 5, y);
      text(String(it.qty), (COL[3] + COL[4]) / 2, y, { align: 'center' });
      text(String(it.satuan || ''), (COL[4] + COL[5]) / 2, y, { align: 'center' });
      text(sjFormatAngka(it.harga), COL[6] - 7, y, { align: 'right' });
      text(sjFormatAngka(it.total), COL[7] - 7, y, { align: 'right' });
    });

    const last = pi === pages - 1;
    if (!last) {
      text('Bersambung ke halaman berikutnya...', R, tBottom + 16, { font: fIt, align: 'right' });
    } else {
      /* ---- sub total / ppn / total ---- */
      const bx = 560, bw = R - bx, rh = 18, divX = 652;
      box(bx, tBottom, bw, rh * 3, 1);
      line(divX, tBottom, divX, tBottom + rh * 3, 0.8);
      [['SUB TOTAL', sjFormatAngka(grandTotal), false], ['PPN', '-', false], ['TOTAL', sjFormatAngka(grandTotal), true]].forEach((r, i) => {
        const y = tBottom + i * rh + 13;
        const f = r[2] ? fBold : fReg;
        text(r[0], divX - 6, y, { font: f, align: 'right' });
        text(r[1], R - 7, y, { font: f, align: 'right' });
      });

      /* ---- terbilang ---- */
      text('Terbilang:', L, tBottom + 15, { font: fIt });
      box(L, tBottom + 21, 446, 34, 1);
      const tb = sjTerbilang(grandTotal) + ' Rupiah';
      let size = 10.5;
      while (size > 8 && fIt.widthOfTextAtSize(sjBersih(tb), size) > 430) size -= 0.5;
      const tbLines = wrap(tb, fIt, size, 430, 2);
      const startY = tbLines.length === 1 ? tBottom + 42 : tBottom + 35;
      tbLines.forEach((ln, i) => text(ln, L + 223, startY + i * 12, { font: fIt, size: size, align: 'center' }));

      /* ---- rekening + tanda tangan ---- */
      const yPay = tBottom + 3 * rh + 22;
      text('Hormat kami,', (bx + R) / 2 + 20, tBottom + 3 * rh + 16, { align: 'center' });
      text('Pembayaran ditujukan kepada:', L, yPay);
      const yb = yPay + 22;
      [['Bank', L], ['Nama', 130], ['No Rekening', 340]].forEach(h => {
        const w = text(h[0], h[1], yb, { font: fIt });
        line(h[1], yb + 2, h[1] + w, yb + 2, 0.7);
      });
      SJ_COMPANY.bank.forEach((b, i) => {
        const y = yb + 17 + i * 16;
        text(b.bank, L, y, { font: fIt });
        text(b.nama, 130, y, { font: fIt });
        text(b.noRek, 340, y, { font: fIt });
      });
      text(SJ_COMPANY.ttd, (bx + R) / 2 + 20, yb + 17 + 16, { align: 'center' });
    }

    if (pages > 1) text('Hal. ' + (pi + 1) + '/' + pages, R, H - 20, { size: 8, align: 'right' });
  }

  return pdf.saveAsBase64();
}
