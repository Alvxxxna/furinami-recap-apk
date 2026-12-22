const MONTHS_ID_EN = {
  jan: 'Jan', feb: 'Feb', mar: 'Mar', apr: 'Apr',
  mei: 'May', may: 'May', jun: 'Jun', jul: 'Jul',
  agu: 'Aug', agt: 'Aug', aug: 'Aug', sep: 'Sep',
  okt: 'Oct', oct: 'Oct', nov: 'Nov', des: 'Dec', dec: 'Dec'
};

window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('scriptUrl').value = localStorage.getItem('scriptUrl') || '';
  document.getElementById('sheetName').value = localStorage.getItem('sheetName') || 'READY STOCK JULY 2026';
  addItem();

  document.getElementById('imageInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const img = document.getElementById('previewImg');
    img.src = URL.createObjectURL(file);
    img.style.display = 'block';
  });
});

function saveSettings() {
  localStorage.setItem('scriptUrl', document.getElementById('scriptUrl').value.trim());
  localStorage.setItem('sheetName', document.getElementById('sheetName').value.trim());
  setStatus('Pengaturan disimpan di HP.');
}

function setStatus(msg) {
  document.getElementById('status').textContent = msg;
}

function addItem(prefill = {}) {
  const container = document.getElementById('itemsContainer');
  const div = document.createElement('div');
  div.className = 'item-box';
  div.innerHTML = `
    <label>Nama Item / Varian</label>
    <input type="text" class="item-name" placeholder="Nama varian (otomatis dari posisi produk)" value="${escapeAttr(prefill.name || '')}" />
    <div class="row">
      <div>
        <label>Kategori</label>
        <select class="item-cat">
          <option value="NECKLACE" ${prefill.category === 'KEYCHAIN' ? '' : 'selected'}>NECKLACE</option>
          <option value="KEYCHAIN" ${prefill.category === 'KEYCHAIN' ? 'selected' : ''}>KEYCHAIN</option>
        </select>
      </div>
      <div>
        <label>Qty</label>
        <input type="number" class="item-qty" min="1" value="${prefill.qty || 1}" />
      </div>
    </div>
    <div class="row">
      <div>
        <label>Fixed Price</label>
        <select class="item-price">
          <option value="14000" ${prefill.price == 10000 ? '' : 'selected'}>14.000</option>
          <option value="10000" ${prefill.price == 10000 ? 'selected' : ''}>10.000</option>
        </select>
      </div>
      <div style="display:flex;align-items:flex-end;">
        <button type="button" class="danger" onclick="this.closest('.item-box').remove()">Hapus</button>
      </div>
    </div>
  `;
  container.appendChild(div);
}

function escapeAttr(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function runOCR() {
  const file = document.getElementById('imageInput').files[0];
  if (!file) {
    setStatus('Pilih screenshot terlebih dahulu.');
    return;
  }

  const btn = document.getElementById('scanBtn');
  btn.disabled = true;
  setStatus('Memulai OCR lokal... (pertama kali butuh download data bahasa)');

  try {
    const result = await Tesseract.recognize(file, 'eng+ind', {
      logger: (m) => {
        if (m.status === 'recognizing text') {
          setStatus(`Membaca teks: ${Math.round(m.progress * 100)}%`);
        }
      }
    });

    const text = result.data.text || '';
    document.getElementById('rawText').value = text;
    parseOrderText(text);
    setStatus('Selesai membaca! Silakan cek & koreksi kolom di bawah sebelum simpan.');
  } catch (err) {
    setStatus('Gagal membaca gambar: ' + err.message);
  } finally {
    btn.disabled = false;
  }
}

function cleanVariantName(raw) {
  return raw
    .split(',')[0]
    .replace(/(necklace|keychain|gantungan|kunci|kalung|handmade|clay|furinami)/gi, '')
    .replace(/x\d+/gi, '')
    .replace(/^[\s\-–—:|/]+|[\s\-–—:|/]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function parseOrderText(text) {
  const lower = text.toLowerCase();
  const isShopee =
    lower.includes('rincian pesanan') ||
    lower.includes('penghasilan akhir') ||
    lower.includes('atur pengiriman') ||
    lower.includes('no. pesanan') ||
    lower.includes('shopee');

  document.getElementById('platform').value = isShopee ? 'SHOPEE' : 'TIKTOK';

  const lines = text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // 1. Tanggal
  let formattedDate = '';
  const shopeeDate = text.match(
    /(\d{1,2})\s+(Jan|Feb|Mar|Apr|Mei|May|Jun|Jul|Agu|Agt|Aug|Sep|Okt|Oct|Nov|Des|Dec)\s+\d{4}/i
  );
  const tiktokDate = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);

  if (shopeeDate) {
    const mKey = shopeeDate[2].toLowerCase().slice(0, 3);
    formattedDate = `${parseInt(shopeeDate[1], 10)} ${MONTHS_ID_EN[mKey] || shopeeDate[2]}`;
  } else if (tiktokDate) {
    const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    formattedDate = `${parseInt(tiktokDate[1], 10)} ${monthNames[parseInt(tiktokDate[2], 10) - 1] || ''}`;
  }
  if (formattedDate) document.getElementById('orderDate').value = formattedDate;

  // 2. Payment / Penghasilan Akhir (Shopee)
  if (isShopee) {
    const payMatch = text.match(/Penghasilan\s*Akhir[^\d]*Rp?\s*([\d.,]+)/i);
    document.getElementById('paymentAmount').value = payMatch
      ? payMatch[1].replace(/[^\d]/g, '')
      : '';
  } else {
    document.getElementById('paymentAmount').value = '';
  }

  // 3. Username Pembeli (posisi konsisten per platform)
  let guessedName = '';
  if (isShopee) {
    const anchorIdx = lines.findIndex((l) =>
      /furinami|kalung|keychain|gantungan|necklace/i.test(l)
    );
    for (let i = anchorIdx > 0 ? anchorIdx - 1 : lines.length - 1; i >= 0; i--) {
      const candidate = lines[i].replace(/[^a-zA-Z0-9._]/g, '');
      if (
        candidate.length >= 3 &&
        !/^(cod|bayar|di|tempat|rincian|pesanan|salin|atur|pengiriman|metode|pembayaran|informasi|subtotal)$/i.test(candidate)
      ) {
        guessedName = candidate;
        break;
      }
    }
  } else {
    const idx = lines.findIndex((l) => /^customer$/i.test(l));
    if (idx !== -1 && lines[idx + 1]) {
      guessedName = lines[idx + 1].replace(/[^a-zA-Z0-9._]/g, '');
    }
  }
  if (guessedName) {
    document.getElementById('customerName').value = guessedName.toUpperCase();
  }

  // 4. Varian / Nama Item (berbasis posisi relatif terhadap judul produk / x1 / Rp)
  let guessedVariant = '';
  const productIdx = lines.findIndex((l) =>
    /furinami|kalung|keychain|gantungan|necklace/i.test(l)
  );

  if (productIdx !== -1) {
    // Cek baris tepat di bawah judul produk (posisi standar Shopee/TikTok)
    for (let offset = 1; offset <= 3; offset++) {
      const cand = lines[productIdx + offset];
      if (!cand) continue;
      if (/^(rp|x\d+|live:|seller-signed|no\.|waktu)/i.test(cand)) continue;
      const cleaned = cleanVariantName(cand);
      if (cleaned.length >= 2) {
        guessedVariant = cleaned;
        break;
      }
    }
  }

  if (!guessedVariant) {
    const variantLine = lines.find((l) => /,\s*(necklace|keychain|gantungan)/i.test(l));
    if (variantLine) guessedVariant = cleanVariantName(variantLine);
  }

  // 5. Kategori & Qty
  const category =
    lower.includes('keychain') || lower.includes('gantungan')
      ? 'KEYCHAIN'
      : 'NECKLACE';
  const qtyMatch = text.match(/\bx(\d+)\b/i);
  const qty = qtyMatch ? parseInt(qtyMatch[1], 10) : 1;

  document.getElementById('itemsContainer').innerHTML = '';
  addItem({
    name: guessedVariant,
    category,
    qty,
    price: 14000
  });
}

async function sendToSheet() {
  const scriptUrl = document.getElementById('scriptUrl').value.trim();
  const sheetName = document.getElementById('sheetName').value.trim();
  const customerName = document.getElementById('customerName').value.trim();
  const platform = document.getElementById('platform').value;
  const date = document.getElementById('orderDate').value.trim();
  const paymentAmount = document.getElementById('paymentAmount').value.trim();

  if (!scriptUrl) {
    setStatus('Isi dulu URL Web App Apps Script di Pengaturan!');
    return;
  }
  if (!customerName) {
    setStatus('Username pembeli (NAME) wajib diisi.');
    return;
  }

  const items = Array.from(document.querySelectorAll('.item-box')).map(box => ({
    name: box.querySelector('.item-name').value.trim(),
    category: box.querySelector('.item-cat').value,
    qty: Number(box.querySelector('.item-qty').value) || 1,
    price: Number(box.querySelector('.item-price').value) || 14000
  })).filter(it => it.name);

  if (items.length === 0) {
    setStatus('Minimal isi 1 nama item.');
    return;
  }

  const payload = { sheetName, customerName, platform, date, paymentAmount, items };
  setStatus('Mengirim ke Google Sheets...');

  try {
    await fetch(scriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    setStatus(`Terkirim! Order ${customerName.toUpperCase()} masuk ke tab "${sheetName}".`);
  } catch (err) {
    setStatus('Gagal mengirim: ' + err.message);
  }
}
