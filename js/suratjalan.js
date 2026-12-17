/* ============================================================
 * PDF SURAT JALAN & NOTA (dibuat di browser dengan pdf-lib)
 * Kertas: lebar 21 cm x tinggi 14 cm (landscape), tata letak
 * mengikuti contoh nota CV Sami Agung.
 * ============================================================ */
const SJ_PAGE_W = 21 / 2.54 * 72;    // 21 cm = 595,28 pt
const SJ_PAGE_H = 14 / 2.54 * 72;    // 14 cm = 396,85 pt
const SJ_TOP_EXTRA = 1 / 2.54 * 72;  // tambahan margin atas 1 cm = 28,35 pt
const SJ_MAX_ROWS = 7;               // jumlah baris barang per halaman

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
  const sat = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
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

  const L = 24, R = W - 24;           // batas kiri/kanan isi
  const COL = [24, 46, 104, 300, 350, 388, 466, 571]; // batas kolom tabel
  const ROW_H = 14.5, HEAD_H = 19;
  const FS = 11.5;                    // ukuran huruf isi

  for (let pi = 0; pi < pages; pi++) {
    const page = pdf.addPage([W, H]);
    const Y = y => H - y - SJ_TOP_EXTRA;   // y dihitung dari atas, sudah termasuk margin atas tambahan
    const line = (x1, y1, x2, y2, t) => page.drawLine({ start: { x: x1, y: Y(y1) }, end: { x: x2, y: Y(y2) }, thickness: t || 0.6, color: black });
    const box = (x, y, w, h, t) => { line(x, y, x + w, y, t); line(x, y + h, x + w, y + h, t); line(x, y, x, y + h, t); line(x + w, y, x + w, y + h, t); };
    const text = (s, x, y, o) => {
      o = o || {};
      const font = o.font || fReg, size = o.size || FS;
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
    // box(8, 8, W - 16, H - 16 - SJ_TOP_EXTRA, 0.8);

    /* ---- kop: logo + identitas perusahaan ---- */
    if (logo) page.drawImage(logo, { x: L, y: Y(14 + 47), width: 65, height: 47 });
    text(SJ_COMPANY.nama, 98, 27, { font: fBold, size: 13 });
    wrap(SJ_COMPANY.alamat, fIt, 11, 205, 2).forEach((ln, i) => text(ln, 98, 41 + i * 12.5, { font: fIt, size: 11 }));
    text('Telp. ' + SJ_COMPANY.telp, 98, 41 + 2 * 12.5, { font: fIt, size: 11 });

    /* ---- judul + info ---- */
    const rx = 360;
    box(rx, 14, R - rx, 26, 0.8);
    text('SURAT JALAN & NOTA', (rx + R) / 2, 32.5, { font: fBold, size: 14.5, align: 'center' });
    const info = [
      ['Tgl Invoice', sjFormatTanggal(data.tanggal)],
      ['No. Invoice', data.noSuratJalan || ''],
      ['Plat Nomor', data.kendaraan || ''],
      ['Sopir', data.sopir || ''],
      ['No. PO', data.noPO || '']
    ];
    info.forEach((r, i) => {
      const y = 57 + i * 13;
      text(r[0], rx, y);
      text(':', rx + 67, y);
      text(fit(r[1], fReg, FS, R - rx - 76), rx + 75, y);
    });

    /* ---- kepada yth ---- */
    const p = data.pelanggan || {};
    text('KEPADA YTH:', L, 78, { font: fBold });
    text(fit(p.Nama || '-', fReg, FS, 325), L, 91);
    const alm = wrap(p.Alamat || '', fReg, FS, 325, 2);
    alm.forEach((ln, i) => text(ln, L, 104 + i * 13));
    const yTelp = 104 + Math.max(alm.length, 1) * 13;
    text('Telp.   ' + (p.Kontak || '-'), L, yTelp);

    /* ---- tabel barang ---- */
    const tTop = 136;
    const tBody = SJ_MAX_ROWS * ROW_H;
    const tBottom = tTop + HEAD_H + tBody;
    box(L, tTop, R - L, tBottom - tTop, 0.8);
    line(L, tTop + HEAD_H, R, tTop + HEAD_H, 0.8);
    for (let c = 1; c < COL.length - 1; c++) line(COL[c], tTop, COL[c], tBottom, 0.6);
    const heads = ['No', 'KODE', 'NAMA BARANG', 'QTY', 'UNIT', 'UNIT PRICE', 'SUB TOTAL'];
    heads.forEach((h, c) => text(fit(h, fBold, FS, COL[c + 1] - COL[c] - 2), (COL[c] + COL[c + 1]) / 2, tTop + 13.5, { font: fBold, align: 'center' }));

    const chunk = items.slice(pi * SJ_MAX_ROWS, (pi + 1) * SJ_MAX_ROWS);
    chunk.forEach((it, i) => {
      const y = tTop + HEAD_H + i * ROW_H + 11.5;
      const nama = String(it.namaProduk || '') + (it.namaSubProduk ? ' - ' + it.namaSubProduk : '');
      text(String(pi * SJ_MAX_ROWS + i + 1), (COL[0] + COL[1]) / 2, y, { align: 'center' });
      text(fit(String(it.produkId || '-').replace(/-/g, ''), fReg, FS, COL[2] - COL[1] - 6), COL[1] + 3, y);
      text(fit(nama.toUpperCase(), fReg, FS, COL[3] - COL[2] - 8), COL[2] + 4, y);
      text(fit(String(it.qty), fReg, FS, COL[4] - COL[3] - 4), (COL[3] + COL[4]) / 2, y, { align: 'center' });
      text(fit(String(it.satuan || ''), fReg, FS, COL[5] - COL[4] - 4), (COL[4] + COL[5]) / 2, y, { align: 'center' });
      text(sjFormatAngka(it.harga), COL[6] - 5, y, { align: 'right' });
      text(sjFormatAngka(it.total), COL[7] - 5, y, { align: 'right' });
    });

    const last = pi === pages - 1;
    if (!last) {
      text('Bersambung ke halaman berikutnya...', R, tBottom + 14, { font: fIt, align: 'right' });
    } else {
      /* ---- sub total / ppn / total ---- */
      const bx = 380, bw = R - bx, rh = 16, divX = 468;
      box(bx, tBottom, bw, rh * 3, 0.8);
      line(divX, tBottom, divX, tBottom + rh * 3, 0.6);
      [['SUB TOTAL', sjFormatAngka(grandTotal), false], ['PPN', '-', false], ['TOTAL', sjFormatAngka(grandTotal), true]].forEach((r, i) => {
        const y = tBottom + i * rh + 12;
        const f = r[2] ? fBold : fReg;
        text(r[0], divX - 5, y, { font: f, align: 'right' });
        text(r[1], R - 5, y, { font: f, align: 'right' });
      });

      /* ---- terbilang ---- */
      text('Terbilang:', L, tBottom + 12, { font: fIt });
      const tbW = 340;
      box(L, tBottom + 16, tbW, 30, 0.8);
      const tb = sjTerbilang(grandTotal) + ' Rupiah';
      let size = FS;
      while (size > 9.5 && fIt.widthOfTextAtSize(sjBersih(tb), size) > tbW - 12) size -= 0.5;
      const tbLines = wrap(tb, fIt, size, tbW - 12, 2);
      const startY = tbLines.length === 1 ? tBottom + 35 : tBottom + 28;
      tbLines.forEach((ln, i) => text(ln, L + tbW / 2, startY + i * 11, { font: fIt, size: size, align: 'center' }));

      /* ---- rekening + tanda tangan ---- */
      const yPay = tBottom + 60;
      const cx = (bx + R) / 2;
      text('Hormat kami,', cx, tBottom + rh * 3 + 13, { align: 'center' });
      text('Pembayaran ditujukan kepada:', L, yPay);
      const yb = yPay + 13;
      [['Bank', L], ['Nama', 78], ['No Rekening', 262]].forEach(h => {
        const w = text(h[0], h[1], yb, { font: fIt });
        line(h[1], yb + 1.5, h[1] + w, yb + 1.5, 0.5);
      });
      SJ_COMPANY.bank.forEach((b, i) => {
        const y = yb + 13 + i * 13;
        text(b.bank, L, y, { font: fIt });
        text(b.nama, 78, y, { font: fIt });
        text(b.noRek, 262, y, { font: fIt });
      });
      text(SJ_COMPANY.ttd, cx, yb + 13 + 13, { align: 'center' });
    }

    if (pages > 1) text('Hal. ' + (pi + 1) + '/' + pages, R, H - 13 - SJ_TOP_EXTRA, { size: 9, align: 'right' });
  }

  return pdf.saveAsBase64();
}
