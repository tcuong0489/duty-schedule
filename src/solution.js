// ============================================================
// solution.js — Màn hình tra cứu Solution (đọc từ Google Sheet qua Apps Script)
// Cột trong Sheet: solution | mau | link
// ============================================================
(function (global) {
  "use strict";

  let items = [];
  let loadedAt = 0;
  let loading = false;
  let loadError = "";
  let wired = false;
  let cfgRef = null;
  let debounceTimer = null;
  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // Bỏ dấu tiếng Việt + chữ thường để gõ "phieu yeu cau" vẫn ra "Phiếu yêu cầu".
  function plain(s) {
    return String(s == null ? "" : s)
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase();
  }

  function isUrl(s) { return /^https?:\/\/\S+$/i.test(String(s || "").trim()); }

  function cleanText(s) {
    return String(s == null ? "" : s).replace(/\r\n?/g, "\n").replace(/^[\s ]+|[\s ]+$/g, "");
  }

  function normalizeItems(raw) {
    return (raw || [])
      .map((r) => ({
        solution: cleanText(r.solution),
        mau: cleanText(r.mau),
        link: cleanText(r.link)
      }))
      .filter((r) => r.solution || r.mau || r.link)
      .map((r) => Object.assign(r, {
        _title: plain(r.solution),
        _body: plain(r.mau + " " + (isUrl(r.link) ? "" : r.link))
      }));
  }

  async function load(cfg) {
    const sc = (cfg && cfg.SOLUTION_SOURCE) || {};
    if (!sc.APPSCRIPT_URL) {
      throw new Error("Chưa cấu hình SOLUTION_SOURCE.APPSCRIPT_URL trong config.js (xem hướng dẫn triển khai Apps Script Solution).");
    }
    const url = sc.APPSCRIPT_URL + (sc.APPSCRIPT_URL.includes("?") ? "&" : "?") + "_ts=" + Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    try {
      const res = await fetch(url, { cache: "no-store", signal: ctrl.signal });
      if (!res.ok) throw new Error("Không gọi được Apps Script Solution (HTTP " + res.status + ")");
      const json = await res.json();
      if (json && json.error) throw new Error(json.error);
      return normalizeItems(Array.isArray(json) ? json : json.rows || json.data || []);
    } catch (err) {
      if (err && err.name === "AbortError") throw new Error("Quá thời gian chờ 25 giây khi tải danh sách Solution.");
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  function tokensOf(query) {
    return plain(query).split(/\s+/).filter(Boolean);
  }

  // Mọi từ khoá phải xuất hiện (trong tên solution hoặc nội dung mẫu).
  function search(query) {
    const tokens = tokensOf(query);
    if (!tokens.length) return [];
    const phrase = tokens.join(" ");
    const out = [];
    items.forEach((it, idx) => {
      let score = 0;
      for (const t of tokens) {
        if (it._title.includes(t)) score += 10;
        else if (it._body.includes(t)) score += 1;
        else return; // thiếu 1 từ -> loại
      }
      if (it._title.includes(phrase)) score += 100;
      out.push({ it, score, idx });
    });
    out.sort((a, b) => b.score - a.score || a.idx - b.idx);
    return out.map((x) => x.it);
  }

  // Tô sáng từ khoá nhưng vẫn khớp không dấu.
  function highlight(text, tokens) {
    const src = String(text || "");
    if (!tokens.length) return esc(src);
    let p = "";
    const map = [];
    for (let i = 0; i < src.length; i++) {
      const ch = plain(src[i]);
      for (let k = 0; k < ch.length; k++) { p += ch[k]; map.push(i); }
    }
    const mark = new Array(src.length).fill(false);
    tokens.forEach((t) => {
      let from = 0, at;
      while ((at = p.indexOf(t, from)) !== -1) {
        for (let j = at; j < at + t.length; j++) mark[map[j]] = true;
        from = at + t.length;
      }
    });
    let html = "", open = false;
    for (let i = 0; i < src.length; i++) {
      if (mark[i] && !open) { html += "<mark>"; open = true; }
      if (!mark[i] && open) { html += "</mark>"; open = false; }
      html += esc(src[i]);
    }
    if (open) html += "</mark>";
    return html;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        document.execCommand("copy"); document.body.removeChild(ta); resolve();
      } catch (e) { reject(e); }
    });
  }

  function cardHTML(it, tokens, no) {
    const longMau = it.mau.length > 420 || it.mau.split("\n").length > 7;
    let linkHTML = "";
    if (isUrl(it.link)) {
      linkHTML =
        '<div class="sol-row"><div class="sol-label">Link</div><div class="sol-link-box">' +
        '<a class="btn primary sol-open" href="' + esc(it.link.trim()) + '" target="_blank" rel="noopener noreferrer">🔗 Mở link</a>' +
        '<button class="btn sol-copy" data-copy="link" type="button">📋 Sao chép link</button>' +
        '<div class="sol-url">' + esc(it.link.trim()) + "</div></div></div>";
    } else if (it.link) {
      linkHTML =
        '<div class="sol-row"><div class="sol-label">Link / Ghi chú</div><div class="sol-text-box">' +
        '<div class="sol-text sol-mono">' + highlight(it.link, tokens) + "</div>" +
        '<button class="btn sol-copy" data-copy="link" type="button">📋 Sao chép</button></div></div>';
    }
    return (
      '<article class="sol-card">' +
      '<div class="sol-title"><span class="sol-no">' + no + "</span><span>" + highlight(it.solution, tokens) + "</span></div>" +
      (it.mau
        ? '<div class="sol-row"><div class="sol-label">Mẫu</div><div class="sol-text-box">' +
          '<div class="sol-text' + (longMau ? " sol-collapsed" : "") + '">' + highlight(it.mau, tokens) + "</div>" +
          '<div class="sol-actions">' +
          (longMau ? '<button class="btn sol-toggle" type="button">Xem thêm ▾</button>' : "") +
          '<button class="btn sol-copy" data-copy="mau" type="button">📋 Sao chép mẫu</button></div></div></div>'
        : "") +
      linkHTML +
      "</article>"
    );
  }

  let lastResults = [];
  function render() {
    const q = $("solutionQuery").value;
    const tokens = tokensOf(q);
    const status = $("solutionStatus");
    const box = $("solutionResults");
    if (loading && !items.length) { status.textContent = "Đang tải danh sách Solution..."; box.innerHTML = ""; return; }
    if (loadError && !items.length) {
      status.innerHTML = '<span class="sol-error">✖ ' + esc(loadError) + "</span>";
      box.innerHTML = "";
      return;
    }
    if (!tokens.length) {
      lastResults = [];
      status.textContent = "Có " + items.length + " solution. Gõ từ khoá để tra cứu (gõ có dấu hoặc không dấu đều được).";
      box.innerHTML = "";
      return;
    }
    lastResults = search(q);
    status.innerHTML = lastResults.length
      ? "Tìm thấy <strong>" + lastResults.length + "</strong> solution"
      : "Không tìm thấy solution nào khớp với “" + esc(q.trim()) + "”.";
    box.innerHTML = lastResults.map((it, i) => cardHTML(it, tokens, i + 1)).join("");
  }

  async function refresh(force) {
    if (loading) return;
    if (!force && items.length && Date.now() - loadedAt < 2 * 60 * 1000) { render(); return; }
    loading = true; loadError = "";
    render();
    try {
      items = await load(cfgRef);
      loadedAt = Date.now();
    } catch (err) {
      loadError = err.message || String(err);
    } finally {
      loading = false;
      render();
    }
  }

  function wire() {
    if (wired) return;
    wired = true;
    wireDienGiai();
    wireCK();
    $("solutionClose").addEventListener("click", close);
    $("solutionReload").addEventListener("click", () => refresh(true));
    $("solutionQuery").addEventListener("input", () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(render, 120);
    });
    $("solutionClear").addEventListener("click", () => { $("solutionQuery").value = ""; render(); $("solutionQuery").focus(); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && $("solutionScreen").style.display !== "none") close();
    });
    $("solutionResults").addEventListener("click", (e) => {
      const card = e.target.closest(".sol-card");
      if (!card) return;
      const idx = Array.prototype.indexOf.call($("solutionResults").children, card);
      const it = lastResults[idx];
      const tg = e.target.closest("button");
      if (!tg || !it) return;
      if (tg.classList.contains("sol-toggle")) {
        const t = card.querySelector(".sol-text.sol-collapsed, .sol-text.sol-expanded");
        const collapsed = t.classList.toggle("sol-collapsed");
        t.classList.toggle("sol-expanded", !collapsed);
        tg.textContent = collapsed ? "Xem thêm ▾" : "Thu gọn ▴";
      } else if (tg.classList.contains("sol-copy")) {
        const text = tg.getAttribute("data-copy") === "mau" ? it.mau : it.link.trim();
        copyText(text).then(() => {
          const old = tg.textContent;
          tg.textContent = "✓ Đã sao chép";
          setTimeout(() => { tg.textContent = old; }, 1400);
        }).catch(() => { tg.textContent = "Không sao chép được"; });
      }
    });
  }

  // ================= Chỉnh sửa diễn giải =================
  // Nhập: "CTSF12345 diễn giải mới" (cho phép gõ kèm "/diengiai" phía trước).
  // 4 ký tự đầu = loại GD -> lấy mẫu câu lệnh từ sheet "diengiai"
  // (cột: loại GD | qua_khu | hien_tai), thay so_but_toan / dien_giai.
  const dgCache = {};

  async function fetchDienGiaiTemplate(cfg, loaiGD) {
    const key = loaiGD.toUpperCase();
    if (dgCache[key]) return dgCache[key];
    const sc = (cfg && cfg.SOLUTION_SOURCE) || {};
    if (!sc.APPSCRIPT_URL) throw new Error("Chưa cấu hình SOLUTION_SOURCE.APPSCRIPT_URL trong config.js.");
    const url = sc.APPSCRIPT_URL + (sc.APPSCRIPT_URL.includes("?") ? "&" : "?") +
      "action=diengiai&loai=" + encodeURIComponent(key) + "&_ts=" + Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    try {
      const res = await fetch(url, { cache: "no-store", signal: ctrl.signal });
      if (!res.ok) throw new Error("Không gọi được Apps Script (HTTP " + res.status + ")");
      const json = await res.json();
      if (json && json.error) throw new Error(json.error);
      if (json && json.found) dgCache[key] = json;
      return json;
    } catch (err) {
      if (err && err.name === "AbortError") throw new Error("Quá thời gian chờ 25 giây khi tải mẫu diễn giải.");
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  // Bỏ các dòng trống đầu/cuối của ô Sheet nhưng giữ nguyên phần giữa.
  function trimBlankLines(s) {
    return String(s == null ? "" : s).replace(/\r\n?/g, "\n").replace(/^(?:[ \t]*\n)+/, "").replace(/(?:\n[ \t]*)+$/, "").replace(/[ \t]+$/, "");
  }

  function fillTemplate(tpl, refNo, dienGiai) {
    const dg = String(dienGiai).replace(/'/g, "''"); // an toàn cho chuỗi SQL
    const map = { so_but_toan: refNo, dien_giai: dg };
    return trimBlankLines(tpl).replace(/so_but_toan|dien_giai/g, (m) => map[m]);
  }

  function parseDienGiaiInput(text) {
    const args = String(text || "").replace(/^\s*\/diengiai\b/i, "").trim();
    const sp = args.search(/\s/);
    if (sp === -1) return null;
    const refNo = args.substring(0, sp);
    const dienGiai = args.substring(sp).trim();
    if (!refNo || !dienGiai) return null;
    return { refNo, dienGiai, loaiGD: refNo.substring(0, 4).toUpperCase() };
  }

  function dgBlock(title, text) {
    return (
      '<article class="sol-card"><div class="sol-title"><span>' + esc(title) + "</span></div>" +
      (text
        ? '<div class="sol-text sol-mono">' + esc(text) + '</div><div class="sol-actions"><button class="btn sol-dg-copy" type="button">📋 Sao chép</button></div>'
        : '<div class="solution-status">(Không có câu lệnh cho mục này)</div>') +
      "</article>"
    );
  }

  let dgTexts = [];
  async function runDienGiai() {
    const status = $("dgStatus");
    const box = $("dgResults");
    const parsed = parseDienGiaiInput($("dgInput").value);
    dgTexts = [];
    box.innerHTML = "";
    if (!parsed) {
      status.innerHTML = '<span class="sol-error">Vui lòng nhập đúng định dạng: [số bút toán] [diễn giải mới] — ví dụ: CTSF12345 Thanh toán tiền hàng</span>';
      return;
    }
    status.textContent = "Đang lấy mẫu câu lệnh cho loại GD " + parsed.loaiGD + "...";
    try {
      const tpl = await fetchDienGiaiTemplate(cfgRef, parsed.loaiGD);
      if (!tpl || !tpl.found) {
        status.innerHTML = '<span class="sol-error">Không tìm thấy dữ liệu cho loại GD: ' + esc(parsed.loaiGD) + "</span>";
        return;
      }
      const quaKhu = fillTemplate(tpl.quaKhu, parsed.refNo, parsed.dienGiai);
      const hienTai = fillTemplate(tpl.hienTai, parsed.refNo, parsed.dienGiai);
      dgTexts = [quaKhu, hienTai];
      status.innerHTML = "Loại giao dịch: <strong>" + esc(parsed.loaiGD) + "</strong> · Số bút toán: <strong>" + esc(parsed.refNo) + "</strong>";
      box.innerHTML = dgBlock("Giao dịch trong quá khứ", quaKhu) + dgBlock("Giao dịch trong ngày", hienTai);
    } catch (err) {
      status.innerHTML = '<span class="sol-error">✖ ' + esc(err.message || String(err)) + "</span>";
    }
  }

  function switchTab(which) {
    const panes = { search: ["solPaneSearch", "solTabSearch", "solutionQuery"], dg: ["solPaneDG", "solTabDG", "dgInput"], ck: ["solPaneCK", "solTabCK", "ckInput"] };
    Object.keys(panes).forEach((k) => {
      $(panes[k][0]).style.display = k === which ? "" : "none";
      $(panes[k][1]).classList.toggle("sol-tab-active", k === which);
    });
    $(panes[which][2]).focus();
  }

  function wireDienGiai() {
    $("solTabSearch").addEventListener("click", () => switchTab("search"));
    $("solTabDG").addEventListener("click", () => switchTab("dg"));
    $("dgRun").addEventListener("click", runDienGiai);
    $("dgInput").addEventListener("keydown", (e) => { if (e.key === "Enter") runDienGiai(); });
    $("dgResults").addEventListener("click", (e) => {
      const tg = e.target.closest(".sol-dg-copy");
      if (!tg) return;
      const card = tg.closest(".sol-card");
      const idx = Array.prototype.indexOf.call($("dgResults").children, card);
      copyText(dgTexts[idx] || "").then(() => {
        const old = tg.textContent; tg.textContent = "✓ Đã sao chép";
        setTimeout(() => { tg.textContent = old; }, 1400);
      }).catch(() => { tg.textContent = "Không sao chép được"; });
    });
  }

  // ================= Cập nhật khoản vay chứng khoán =================
  // Dán bảng từ Excel (các ô cách nhau bằng TAB) -> sinh toàn bộ câu lệnh SQL.
  // Nếu dữ liệu không có TAB (dán dạng chữ cách nhau bằng dấu cách) thì tách theo
  // khoảng trắng như script cũ.
  function sqlQ(v) { return String(v).replace(/'/g, "''"); }

  function udfInsert(colName, value, legacyId) {
    return (
      "insert into INTELLECT.M_CUST_UDF(MCD_CUST_ID,MCD_COL_NAME,MCD_COL_VALUE,REC_ST,MKR_ID,MKR_DT,AUTH_ID,AUTH_DT,MCD_FKEY,MCD_CON_ID,MCD_PROJ_ID)\n" +
      "select a.mpi_cust_id,'" + colName + "','" + sqlQ(value) + "','A',a.mkr_id,a.mkr_dt,a.auth_id,a.auth_dt,a.mpi_fkey,a.mpi_con_id,a.mpi_proj_id\n" +
      "from intellect.m_proj_info a where a.mpi_legacy_id='" + sqlQ(legacyId) + "'$$\n\n"
    );
  }

  // Ngày dán từ Excel: giữ dạng d/m/yyyy; bỏ phần giờ nếu có; đổi yyyy-mm-dd -> d/m/yyyy.
  function dateText(v) {
    let t = String(v == null ? "" : v).trim().split(/[\sT]/)[0];
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
    if (m) t = Number(m[3]) + "/" + Number(m[2]) + "/" + m[1];
    return t;
  }

  function convertCK(rawText) {
    const stats = { rows: 0, skipped: 0, statements: 0 };
    if (!rawText || !rawText.trim()) return { sql: "", error: "⚠️ Không có dữ liệu đầu vào.", stats };
    const text = rawText.replace(/^\s*\/khoanvayck\s*/i, "").trim();
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
    if (lines.length < 2) return { sql: "", error: "⚠️ Thiếu dữ liệu, cần ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu.", stats };

    const headerLine = lines[0].toUpperCase()
      .replace(/INTEREST DURATION/g, "INT_DURATION")
      .replace(/ECONOMIC ACTIVITY/g, "ECONOMIC_ACTIVITY")
      .replace(/LENDING CONTRACT LIMIT/g, "LENDING_CONTRACT_LIMIT")
      .replace(/SANCTION REFERENCE NUMBER/g, "SANCTION_REFERENCE_NUMBER")
      .replace(/SPECIAL\/NORMAL/g, "NORM_SPECIAL")
      .replace(/NORM SPECIAL/g, "NORM_SPECIAL")
      .replace(/MPI SANC AUTHORTITY DESC/g, "MPI_SANC_AUTHORTITY_DESC")
      .replace(/NGAY KY HOP DONG/g, "NGAYKYHOPDONG")
      .replace(/NGAY KET THUC/g, "NGAYKETTHUC");

    const useTab = lines[0].indexOf("\t") !== -1;
    const splitRow = (l) => (useTab ? l.split("\t") : l.trim().split(/\s+/)).map((v) => v.trim());
    const headers = splitRow(headerLine);

    let out = "";
    lines.slice(1).forEach((row, idx) => {
      if (!row.trim()) return;
      const values = splitRow(row);
      const o = {};
      headers.forEach((h, i) => { o[h] = values[i] !== undefined ? values[i] : ""; });
      const id = o["MPI_LEGACY_ID"];
      if (!id) {
        out += "-- ⚠️ Bỏ qua dòng " + (idx + 2) + ": Không có MPI_LEGACY_ID\n\n";
        stats.skipped++;
        return;
      }
      stats.rows++;
      const add = (txt) => { out += txt; stats.statements++; };
      if (o["INT_DURATION"]) add(udfInsert("MC_PROJ_31", o["INT_DURATION"], id));
      if (o["ECONOMIC_ACTIVITY"]) add(udfInsert("MC_PROJ_21", o["ECONOMIC_ACTIVITY"], id));
      if (o["LENDING_CONTRACT_LIMIT"]) add(udfInsert("MC_PROJ_25", o["LENDING_CONTRACT_LIMIT"], id));
      if (o["SANCTION_REFERENCE_NUMBER"]) {
        add(udfInsert("MC_PROJ_99", o["SANCTION_REFERENCE_NUMBER"], id));
        add("update intellect.m_proj_info set MPI_SANC_REF_NO='" + sqlQ(o["SANCTION_REFERENCE_NUMBER"]) +
          "' where mpi_legacy_id='" + sqlQ(id) + "'$$\n\n");
      }
      if (o["NORM_SPECIAL"]) add(udfInsert("MC_PROJ_24", o["NORM_SPECIAL"], id));
      if (o["MPI_SANC_AUTHORTITY_DESC"]) {
        add("update intellect.m_proj_info set MPI_SANC_AUTHORTITY = (SELECT KEY_2 FROM INTELLECT.CA840PB WHERE VALUE LIKE '%" +
          sqlQ(o["MPI_SANC_AUTHORTITY_DESC"]) + "%')\nwhere mpi_legacy_id='" + sqlQ(id) + "'$$\n\n");
      }
      // Loại "ngày ký hợp đồng / ngày kết thúc" -> 1 câu update ngày hiệu lực & hết hạn
      const iss = dateText(o["NGAYKYHOPDONG"]);
      const exp = dateText(o["NGAYKETTHUC"]);
      if (iss || exp) {
        const sets = [];
        if (iss) sets.push("MPI_SANC_ISS_DT=to_date('" + sqlQ(iss) + "','dd/mm/yyyy')");
        if (exp) sets.push("MPI_SANC_EXP_DT=to_date('" + sqlQ(exp) + "','dd/mm/yyyy')");
        add("update INTELLECT.M_PROJ_INFO set " + sets.join(", ") + " where mpi_legacy_id='" + sqlQ(id) + "'$$\n\n");
      }
    });
    return { sql: out.trim(), error: "", stats };
  }

  let ckLastSQL = "";
  function runCK() {
    const r = convertCK($("ckInput").value);
    const st = $("ckStatus"), outEl = $("ckOutput"), acts = $("ckOutActions");
    ckLastSQL = r.sql;
    if (r.error) {
      st.innerHTML = '<span class="sol-error">' + esc(r.error) + "</span>";
      outEl.style.display = "none"; acts.style.display = "none";
      return;
    }
    outEl.value = r.sql;
    outEl.style.display = ""; acts.style.display = "flex";
    st.innerHTML = "Đã xử lý <strong>" + r.stats.rows + "</strong> dòng · <strong>" + r.stats.statements +
      "</strong> câu lệnh" + (r.stats.skipped ? ' · <span class="sol-error">bỏ qua ' + r.stats.skipped + " dòng thiếu MPI_LEGACY_ID</span>" : "");
  }

  function exportCK() {
    if (!ckLastSQL) return;
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, "0");
    const name = "khoanvayck_" + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + "_" + p2(d.getHours()) + p2(d.getMinutes()) + ".txt";
    const blob = new Blob(["\ufeff" + ckLastSQL + "\n"], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function wireCK() {
    $("solTabCK").addEventListener("click", () => switchTab("ck"));
    $("ckRun").addEventListener("click", runCK);
    $("ckInput").addEventListener("paste", () => setTimeout(runCK, 50));
    $("ckClear").addEventListener("click", () => {
      $("ckInput").value = ""; $("ckOutput").value = ""; ckLastSQL = "";
      $("ckOutput").style.display = "none"; $("ckOutActions").style.display = "none"; $("ckStatus").textContent = "";
      $("ckInput").focus();
    });
    $("ckExport").addEventListener("click", exportCK);
    $("ckCopy").addEventListener("click", () => {
      const b = $("ckCopy");
      copyText(ckLastSQL).then(() => { const o = b.textContent; b.textContent = "✓ Đã sao chép"; setTimeout(() => { b.textContent = o; }, 1400); })
        .catch(() => { $("ckOutput").select(); });
    });
  }

  function open(cfg) {
    cfgRef = cfg;
    wire();
    $("solutionScreen").style.display = "flex";
    document.body.classList.add("solution-open");
    $("solutionQuery").focus();
    refresh(false);
  }
  function close() {
    $("solutionScreen").style.display = "none";
    document.body.classList.remove("solution-open");
  }

  async function ensureLoaded(cfg) {
    if (!cfgRef && cfg) cfgRef = cfg;
    if (!items.length && cfgRef) await refresh(false);
    return items;
  }
  function getItems() { return items; }

  global.DutySolution = { ensureLoaded, getItems, open, close, search, normalizeItems, plain, parseDienGiaiInput, fillTemplate, convertCK };
})(window);
