/* Invoice Tagihan Bantuin: form -> tabel -> PDF (jsPDF + autoTable, dimuat lokal). */
(function () {
  "use strict";

  var HOLDER = "Ferry Swasono";
  var BANKS = [
    { bank: "BNI", no: "0248 8685 00" },
    { bank: "BCA", no: "7615 2921 50" },
    { bank: "BSI", no: "7903 0979 78" }
  ];
  var CONTACT = "WhatsApp 0811-7255-11  |  bantuin-an1.pages.dev";
  var NAVY = [0, 43, 91], TEAL = [38, 198, 218], TEAL_DARK = [0, 56, 64], GREY = [67, 70, 82];
  var SEQ_KEY = "bantuin_inv_seq";

  var $ = function (id) { return document.getElementById(id); };
  var itemsEl = $("items"), msgEl = $("msg");

  /* ---------- util ---------- */
  function digits(s) { return parseInt(String(s || "").replace(/\D/g, ""), 10) || 0; }
  function fmtNum(n) { return Number(n || 0).toLocaleString("id-ID"); }
  function rp(n) { return "Rp " + fmtNum(n); }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function fmtDate(iso) {
    if (!iso) return "-";
    var p = iso.split("-");
    var bln = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
    return parseInt(p[2], 10) + " " + bln[parseInt(p[1], 10) - 1] + " " + p[0];
  }
  function say(text, kind) { msgEl.textContent = text || ""; msgEl.className = "msg" + (kind ? " " + kind : ""); }

  /* ---------- nomor invoice ---------- */
  function suggestNo() {
    var d = new Date();
    var ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
    var n = 1;
    try {
      var s = JSON.parse(localStorage.getItem(SEQ_KEY) || "null");
      if (s && s.ymd === ymd) n = s.n + 1;
    } catch (e) {}
    return { ymd: ymd, n: n, text: "INV-" + ymd + "-" + String(n).padStart(3, "0") };
  }
  var suggested = suggestNo();
  function commitNo() {
    if ($("inv-no").value.trim() === suggested.text) {
      try { localStorage.setItem(SEQ_KEY, JSON.stringify({ ymd: suggested.ymd, n: suggested.n })); } catch (e) {}
      suggested = suggestNo();
      $("inv-no").value = suggested.text;
      render();
    }
  }

  /* ---------- baris item ---------- */
  function addItem(data) {
    data = data || {};
    var row = document.createElement("div");
    row.className = "item";
    row.innerHTML =
      '<div class="name"><label>Item perbaikan</label><input type="text" class="i-name" placeholder="Contoh: Ganti keran dapur" autocomplete="off" /></div>' +
      '<div class="q"><label>Qty</label><input type="text" inputmode="numeric" class="i-qty" /></div>' +
      '<div class="p"><label>Harga satuan (Rp)</label><input type="text" inputmode="numeric" class="i-price" placeholder="0" /></div>' +
      '<div class="tot">Total: <b class="i-total">Rp 0</b></div>' +
      '<div class="x"><button type="button" class="icon-btn" aria-label="Hapus item" title="Hapus item">&times;</button></div>';
    row.querySelector(".i-name").value = data.name || "";
    row.querySelector(".i-qty").value = data.qty || "1";
    row.querySelector(".i-price").value = data.price ? fmtNum(data.price) : "";
    row.querySelector(".icon-btn").addEventListener("click", function () {
      if (itemsEl.children.length > 1) { row.remove(); } else { row.querySelector(".i-name").value = ""; row.querySelector(".i-qty").value = "1"; row.querySelector(".i-price").value = ""; }
      render();
    });
    row.querySelector(".i-price").addEventListener("blur", function (e) { var v = digits(e.target.value); e.target.value = v ? fmtNum(v) : ""; });
    itemsEl.appendChild(row);
    return row;
  }

  function readItems() {
    var out = [];
    Array.prototype.forEach.call(itemsEl.children, function (row) {
      var name = row.querySelector(".i-name").value.trim();
      var qty = digits(row.querySelector(".i-qty").value);
      var price = digits(row.querySelector(".i-price").value);
      var total = qty * price;
      row.querySelector(".i-total").textContent = rp(total);
      if (name || total > 0) out.push({ name: name || "(tanpa nama)", qty: qty, price: price, total: total });
    });
    return out;
  }

  function td(text, cls) { var c = document.createElement("td"); c.textContent = text; if (cls) c.className = cls; return c; }

  /* ---------- render pratinjau/tabel ---------- */
  function render() {
    var items = readItems();
    $("pv-no").textContent = $("inv-no").value.trim() || "-";
    $("pv-name").textContent = $("cust-name").value.trim() || "-";
    var contact = [$("cust-phone").value.trim(), $("cust-addr").value.trim()].filter(Boolean).join(" \u00b7 ");
    $("pv-contact").textContent = contact;
    $("pv-date").textContent = fmtDate($("inv-date").value);

    var body = $("pv-body");
    body.innerHTML = "";
    var grand = 0;
    if (!items.length) {
      var tr0 = document.createElement("tr"), c = document.createElement("td");
      c.colSpan = 5; c.className = "empty"; c.textContent = "Belum ada item. Isi item perbaikan di form.";
      tr0.appendChild(c); body.appendChild(tr0);
    }
    items.forEach(function (it, i) {
      grand += it.total;
      var tr = document.createElement("tr");
      tr.appendChild(td(String(i + 1), "ctr"));
      tr.appendChild(td(it.name));
      tr.appendChild(td(String(it.qty), "ctr"));
      tr.appendChild(td(rp(it.price), "num"));
      tr.appendChild(td(rp(it.total), "num"));
      body.appendChild(tr);
    });
    $("pv-grand").textContent = rp(grand);
    $("pv-note").textContent = $("notes").value.trim();
    return { items: items, grand: grand };
  }

  function renderPay() {
    $("pay-holder").textContent = HOLDER;
    var list = $("pay-list");
    list.innerHTML = "";
    BANKS.forEach(function (b) {
      var d = document.createElement("div"); d.className = "b";
      var a = document.createElement("span"); a.className = "bank"; a.textContent = b.bank;
      var n = document.createElement("span"); n.className = "no"; n.textContent = b.no;
      d.appendChild(a); d.appendChild(n); list.appendChild(d);
    });
  }

  /* ---------- PDF ---------- */
  var logoCache = null;
  function loadLogo() {
    if (logoCache !== null) return Promise.resolve(logoCache);
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        try {
          var c = document.createElement("canvas");
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          c.getContext("2d").drawImage(img, 0, 0);
          logoCache = { data: c.toDataURL("image/png"), w: img.naturalWidth, h: img.naturalHeight };
        } catch (e) { logoCache = false; }
        resolve(logoCache);
      };
      img.onerror = function () { logoCache = false; resolve(false); };
      img.src = "images/logo-bantuin.png";
    });
  }

  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40); }

  function buildPdf(state, logo) {
    var jsPDF = window.jspdf.jsPDF;
    var doc = new jsPDF({ unit: "pt", format: "a4" });
    var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    var M = 40;
    var no = $("inv-no").value.trim() || "-";

    // Header
    doc.setFillColor.apply(doc, NAVY); doc.rect(0, 0, W, 96, "F");
    doc.setFillColor(255, 255, 255); doc.roundedRect(M, 24, 150, 48, 10, 10, "F");
    if (logo) {
      var lh = 30, lw = lh * logo.w / logo.h;
      doc.addImage(logo.data, "PNG", M + (150 - lw) / 2, 24 + (48 - lh) / 2, lw, lh);
    } else {
      doc.setTextColor.apply(doc, NAVY); doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text("Bantuin", M + 75, 54, { align: "center" });
    }
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(26);
    doc.text("INVOICE", W - M, 52, { align: "right" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(159, 231, 241);
    doc.text(no, W - M, 72, { align: "right" });

    // Pelanggan & tanggal
    var y = 128;
    doc.setTextColor.apply(doc, GREY); doc.setFont("helvetica", "normal"); doc.setFontSize(8);
    doc.text("DITAGIHKAN KEPADA", M, y);
    doc.text("TANGGAL", W - M, y, { align: "right" });
    doc.setTextColor(24, 28, 30); doc.setFont("helvetica", "bold"); doc.setFontSize(12);
    doc.text($("cust-name").value.trim() || "-", M, y + 16);
    doc.text(fmtDate($("inv-date").value), W - M, y + 16, { align: "right" });
    var yy = y + 16;
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor.apply(doc, GREY);
    var phone = $("cust-phone").value.trim(), addr = $("cust-addr").value.trim();
    if (phone) { yy += 14; doc.text(phone, M, yy); }
    if (addr) { doc.splitTextToSize(addr, 300).forEach(function (ln) { yy += 14; doc.text(ln, M, yy); }); }

    // Tabel item
    doc.autoTable({
      startY: yy + 24,
      margin: { left: M, right: M, bottom: 70 },
      head: [["No", "Item Perbaikan", "Qty", "Harga Satuan", "Total"]],
      body: state.items.map(function (it, i) { return [String(i + 1), it.name, String(it.qty), rp(it.price), rp(it.total)]; }),
      theme: "plain",
      styles: { font: "helvetica", fontSize: 10, cellPadding: 7, textColor: [24, 28, 30], lineColor: [232, 237, 242], lineWidth: { bottom: 0.6 } },
      headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: "bold", lineWidth: 0 },
      alternateRowStyles: { fillColor: [247, 250, 252] },
      columnStyles: {
        0: { cellWidth: 30, halign: "center" },
        1: { cellWidth: "auto" },
        2: { cellWidth: 40, halign: "center" },
        3: { cellWidth: 90, halign: "right" },
        4: { cellWidth: 95, halign: "right" }
      },
      didParseCell: function (d) { if (d.section === "head" && d.column.index >= 3) d.cell.styles.halign = "right"; if (d.section === "head" && (d.column.index === 0 || d.column.index === 2)) d.cell.styles.halign = "center"; }
    });

    var fy = doc.lastAutoTable.finalY + 14;
    // Blok total + pembayaran harus muat; kalau tidak, pindah halaman
    if (fy > H - 70 - 190) { doc.addPage(); fy = 50; }

    doc.setFillColor.apply(doc, TEAL); doc.roundedRect(M, fy, W - 2 * M, 38, 8, 8, "F");
    doc.setTextColor.apply(doc, TEAL_DARK); doc.setFont("helvetica", "bold"); doc.setFontSize(11);
    doc.text("TOTAL TAGIHAN", M + 16, fy + 24);
    doc.setFontSize(15); doc.text(rp(state.grand), W - M - 16, fy + 25, { align: "right" });

    // Pembayaran
    var py = fy + 62;
    var boxH = 28 + BANKS.length * 18 + 12;
    doc.setDrawColor(195, 198, 212); doc.setLineDashPattern([3, 3], 0); doc.roundedRect(M, py, W - 2 * M, boxH, 8, 8, "S"); doc.setLineDashPattern([], 0);
    doc.setTextColor.apply(doc, NAVY); doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text("Pembayaran via transfer ke rekening a.n. " + HOLDER, M + 16, py + 20);
    BANKS.forEach(function (b, i) {
      var ly = py + 42 + i * 18;
      doc.setFont("helvetica", "bold"); doc.setTextColor(24, 28, 30); doc.setFontSize(11); doc.text(b.bank, M + 16, ly);
      doc.setFont("helvetica", "normal"); doc.text(b.no, M + 80, ly);
    });

    // Catatan
    var ny = py + boxH + 22;
    var note = $("notes").value.trim();
    if (note) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor.apply(doc, GREY); doc.text("CATATAN", M, ny);
      doc.setFont("helvetica", "normal"); doc.setFontSize(10);
      doc.splitTextToSize(note, W - 2 * M).forEach(function (ln, i) { doc.text(ln, M, ny + 14 + i * 13); });
    }

    // Footer tiap halaman
    var pages = doc.getNumberOfPages();
    for (var p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setDrawColor(232, 237, 242); doc.line(M, H - 54, W - M, H - 54);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor.apply(doc, GREY);
      doc.text("Terima kasih telah menggunakan jasa Bantuin.", W / 2, H - 38, { align: "center" });
      doc.text(CONTACT, W / 2, H - 25, { align: "center" });
      if (pages > 1) doc.text(p + " / " + pages, W - M, H - 25, { align: "right" });
    }
    return doc;
  }

  function validate(state) {
    if (!state.items.length || state.grand <= 0) { say("Isi minimal satu item dengan qty dan harga.", "err"); return false; }
    if (!$("cust-name").value.trim()) { say("Nama pelanggan belum diisi.", "err"); $("cust-name").focus(); return false; }
    say("");
    return true;
  }

  function downloadPdf() {
    var state = render();
    if (!validate(state)) return;
    if (!window.jspdf || !window.jspdf.jsPDF) { say("Library PDF belum termuat. Muat ulang halaman.", "err"); return; }
    loadLogo().then(function (logo) {
      var doc = buildPdf(state, logo);
      var name = "invoice-" + ($("inv-no").value.trim() || "bantuin").toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + (slug($("cust-name").value) || "pelanggan") + ".pdf";
      doc.save(name);
      say("PDF diunduh: " + name, "ok");
      commitNo();
    }).catch(function (e) { say("Gagal membuat PDF: " + (e && e.message ? e.message : e), "err"); });
  }

  function printIt() {
    var state = render();
    if (!validate(state)) return;
    window.print();
    commitNo();
  }

  function resetAll() {
    $("cust-name").value = ""; $("cust-phone").value = ""; $("cust-addr").value = ""; $("notes").value = "";
    itemsEl.innerHTML = ""; addItem();
    $("inv-date").value = todayISO();
    suggested = suggestNo(); $("inv-no").value = suggested.text;
    say(""); render();
  }

  /* ---------- init ---------- */
  $("inv-no").value = suggested.text;
  $("inv-date").value = todayISO();
  addItem();
  renderPay();
  render();

  $("add-item").addEventListener("click", function () { var r = addItem(); render(); r.querySelector(".i-name").focus(); });
  ["inv-no", "inv-date", "cust-name", "cust-phone", "cust-addr", "notes"].forEach(function (id) { $(id).addEventListener("input", render); });
  itemsEl.addEventListener("input", render);
  $("btn-pdf").addEventListener("click", downloadPdf);
  $("btn-print").addEventListener("click", printIt);
  $("btn-reset").addEventListener("click", resetAll);
  $("logout").addEventListener("click", function () { try { sessionStorage.removeItem("bantuin_admin_ok"); } catch (e) {} location.href = "admin.html"; });
})();
