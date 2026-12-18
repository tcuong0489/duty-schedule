// ============================================================
// main.js — Khởi tạo ứng dụng Lịch Trực
// ============================================================
(function () {
  "use strict";

  const cfg = window.DUTY_CONFIG || { MODE: "demo" };

  const state = {
    rows: [],
    lastGoodRows: [],
    colorMap: new Map(),
    isDemo: true,
    lastSynced: null,
    monthCursor: new Date(),
    currentView: "month",
    monthNameFilter: "",
    authUser: null,
    authToken: null,
    isAdmin: false,
    perms: { summary: false, export: false, search: false, money: false, solution: false, ai: false },
    secondaryRows: [],
    // Ghi chú tháng — DANH SÁCH nhiều dòng (không còn 1 dòng/ghi đè).
    notes: [], // [{ row, text, updatedBy, updatedAt }, ...]
    noteAdding: false, // đang mở khung "+ Thêm mới"
    noteEditingRow: null, // số dòng (row) đang mở khung sửa, null = không sửa dòng nào
    noteSaving: false,
    noteError: "",
    dayDetailDate: null, // ngày đang mở ở panel chi tiết (để tự vẽ lại sau khi sửa/đổi)
    editKey: null, // key của dòng đang mở form sửa trực tiếp (panel chi tiết ngày)
    editSaving: false,
    editError: "",
    // Yêu cầu đổi lịch (kéo-thả) chờ duyệt — cuongnt10 xem pendingRequests,
    // người khác xem myRequestsList (trạng thái các yêu cầu CỦA CHÍNH họ).
    pendingRequests: [],
    myRequestsList: [],
    requestActionError: "",
    requestLoadError: "",
    requestActionBusyId: null
  };

  // Giữ tạm dòng đang kéo (kéo-thả đổi ngày trực) — chỉ dùng trong lúc
  // kéo-thả diễn ra trên cùng trang, không cần serialize qua dataTransfer.
  let dragSourceRow = null;

  // Người dùng & quyền nằm trong sheet "username" (qua Apps Script Ghi chú).
  // Phiên đăng nhập lưu ở localStorage dạng JSON {u: tên, t: token, p: quyền, a: admin?}.
  const AUTH_STORAGE_KEY = "dutyAuthSession";
  const noPerms = () => ({ summary: false, export: false, search: false, money: false, solution: false, ai: false });

  // ---------- DOM refs ----------
  const el = {
    orgName: document.getElementById("orgName"),
    clockTime: document.getElementById("clockTime"),
    clockDate: document.getElementById("clockDate"),
    syncBadge: document.getElementById("syncBadge"),
    syncBadgeText: document.getElementById("syncBadgeText"),
    btnReload: document.getElementById("btnReload"),
    btnPrint: document.getElementById("btnPrint"),
    btnSolution: document.getElementById("btnSolution"),
    btnAdmin: document.getElementById("btnAdmin"),
    btnChangePw: document.getElementById("btnChangePw"),
    pwModal: document.getElementById("pwModal"),
    pwUser: document.getElementById("pwUser"),
    pwOld: document.getElementById("pwOld"),
    pwNew: document.getElementById("pwNew"),
    pwNew2: document.getElementById("pwNew2"),
    pwError: document.getElementById("pwError"),
    pwSave: document.getElementById("pwSave"),
    pwCancel: document.getElementById("pwCancel"),
    stateBanners: document.getElementById("stateBanners"),
    noticeGrid: document.getElementById("noticeGrid"),
    legendList: document.getElementById("legendList"),
    todayGrid: document.getElementById("todayGrid"),
    weekGrid: document.getElementById("weekGrid"),
    monthView: document.getElementById("monthView"),
    monthGrid: document.getElementById("monthGrid"),
    monthLabel: document.getElementById("monthLabel"),
    monthPrevBtn: document.getElementById("monthPrevBtn"),
    monthNextBtn: document.getElementById("monthNextBtn"),
    viewWeekBtn: document.getElementById("viewWeekBtn"),
    viewMonthBtn: document.getElementById("viewMonthBtn"),
    upcomingTitle: document.getElementById("upcomingTitle"),
    searchSection: document.getElementById("searchSection"),
    dayDetailPanel: document.getElementById("dayDetailPanel"),
    monthNameFilter: document.getElementById("monthNameFilter"),
    clearMonthNameFilter: document.getElementById("clearMonthNameFilter"),
    searchName: document.getElementById("searchName"),
    searchDateFrom: document.getElementById("searchDateFrom"),
    searchDateTo: document.getElementById("searchDateTo"),
    searchShiftType: document.getElementById("searchShiftType"),
    btnRunSearch: document.getElementById("btnRunSearch"),
    searchResults: document.getElementById("searchResults"),
    searchCount: document.getElementById("searchCount"),
    toggleSummaryBtn: document.getElementById("toggleSummaryBtn"),
    summaryWrap: document.getElementById("summaryWrap"),
    summaryBody: document.getElementById("summaryBody"),
    summaryHead: document.getElementById("summaryHead"),
    lastSyncedText: document.getElementById("lastSyncedText"),
    dataSourceText: document.getElementById("dataSourceText"),
    exportDateFrom: document.getElementById("exportDateFrom"),
    exportDateTo: document.getElementById("exportDateTo"),
    btnExportExcel: document.getElementById("btnExportExcel"),
    exportMsg: document.getElementById("exportMsg"),
    exportSection: document.getElementById("exportSection"),
    summarySection: document.getElementById("summarySection"),
    btnLogin: document.getElementById("btnLogin"),
    loginModal: document.getElementById("loginModal"),
    loginUsername: document.getElementById("loginUsername"),
    loginPassword: document.getElementById("loginPassword"),
    loginError: document.getElementById("loginError"),
    loginCancelBtn: document.getElementById("loginCancelBtn"),
    loginSubmitBtn: document.getElementById("loginSubmitBtn"),
    secondaryNoticeWrap: document.getElementById("secondaryNoticeWrap"),
    secondaryNoticeTitle: document.getElementById("secondaryNoticeTitle"),
    secondaryNoticeGroups: document.getElementById("secondaryNoticeGroups")
  };

  // ---------- Đăng nhập & phân quyền (sheet "username" qua Apps Script Ghi chú) ----------
  // Quyền theo từng tài khoản: Tổng hợp & Xuất Excel / Tìm kiếm / Xem tiền / Solution / Hỏi đáp AI.
  // Admin (cuongnt10) có đủ quyền + màn hình Quản trị + quyền sửa lịch/duyệt yêu cầu/ghi chú.
  function canViewSummary() { return !!state.authUser && !!state.perms.summary; }
  function canExport() { return !!state.authUser && !!state.perms.export; }

  function applyAuthUI() {
    const loggedIn = !!state.authUser;
    const solCfg = cfg.SOLUTION_SOURCE || {};
    const P = state.perms;
    // Chưa đăng nhập: Solution hiện theo REQUIRE_LOGIN; đã đăng nhập: theo quyền "Solution" của tài khoản.
    const canSolution = !!solCfg.ENABLED && (loggedIn ? !!P.solution : !solCfg.REQUIRE_LOGIN);
    el.btnSolution.style.display = canSolution ? "" : "none";
    if (!canSolution && window.DutySolution) window.DutySolution.close();
    el.btnAdmin.style.display = loggedIn && state.isAdmin ? "" : "none";
    el.btnChangePw.style.display = loggedIn ? "" : "none";
    if (!loggedIn) el.pwModal.style.display = "none";
    if (!(loggedIn && state.isAdmin) && window.DutyAdmin) window.DutyAdmin.close();
    window.DutyAI.setVisible(!!(cfg.AI_SOURCE && cfg.AI_SOURCE.ENABLED) && (!loggedIn || !!P.ai)); // chat AI nổi: khách cũng dùng được; tài khoản bị tắt quyền thì ẩn
    window.DutyCalendar.setShowMoney(loggedIn && !!P.money); // số tiền: cần đăng nhập + quyền "Xem tiền"
    el.searchSection.style.display = loggedIn && P.search ? "" : "none"; // Tìm kiếm: cần quyền "Tìm kiếm"
    el.exportSection.style.display = canExport() ? "" : "none"; // Xuất Excel: quyền "Xuất Excel"
    el.summarySection.style.display = canViewSummary() ? "" : "none"; // Tổng hợp theo người: quyền "Tổng hợp theo người"
    if (loggedIn) {
      el.btnLogin.textContent = "🔓 Đăng xuất (" + state.authUser + ")";
      el.btnLogin.title = "Đăng xuất";
    } else {
      el.btnLogin.textContent = "🔒 Đăng nhập";
      el.btnLogin.title = "Đăng nhập (tài khoản do admin cấp)";
    }
    // Nút "✎ Sửa" ghi chú chỉ hiện khi đã đăng nhập đúng EDITOR_USERNAME —
    // vẽ lại khối Thông báo để cập nhật ngay khi đăng nhập/đăng xuất.
    if (typeof renderNotice === "function" && state.rows) renderNotice();
    if (typeof renderToday === "function" && state.rows) renderToday();
    // Tương tự, bật/tắt ngay nút sửa + kéo-thả đổi lịch trực khi đăng
    // nhập/đăng xuất, kể cả khi đang mở lịch tháng hay panel chi tiết ngày.
    if (typeof renderMonth === "function" && state.rows.length) {
      if (state.currentView === "month") renderMonth();
      else renderWeek();
    }
    if (typeof reopenDayDetailIfNeeded === "function") reopenDayDetailIfNeeded();
    if (typeof loadRequests === "function") loadRequests();
  }

  function openLoginModal() {
    el.loginError.className = "login-error";
    el.loginError.textContent = "";
    el.loginUsername.value = "";
    el.loginPassword.value = "";
    el.loginModal.style.display = "flex";
    el.loginUsername.focus();
  }

  function closeLoginModal() {
    el.loginModal.style.display = "none";
  }

  function saveSession() {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ u: state.authUser, t: state.authToken, p: state.perms, a: state.isAdmin }));
    } catch (e) {}
  }

  function setSession(info, token) {
    state.authUser = String(info.user || "").toLowerCase();
    if (token) state.authToken = token;
    state.perms = Object.assign(noPerms(), info.perms || {});
    state.isAdmin = !!info.isAdmin;
    saveSession();
  }

  let loginBusy = false;
  async function attemptLogin() {
    if (loginBusy) return;
    const u = (el.loginUsername.value || "").trim().toLowerCase();
    const p = el.loginPassword.value || "";
    if (!u || !p) {
      el.loginError.textContent = "Vui lòng nhập tên đăng nhập và mật khẩu.";
      return;
    }
    loginBusy = true;
    el.loginSubmitBtn.disabled = true;
    el.loginSubmitBtn.textContent = "Đang xử lý…";
    el.loginError.className = "login-error login-busy";
    el.loginError.innerHTML = '<span class="spin"></span> Đang xác thực tài khoản…';
    try {
      // Mật khẩu được kiểm tra phía server (sheet "username"); server cũng ghi nhật ký đăng nhập.
      const t0 = performance.now();
      const r = await window.DutyAuth.login(cfg, u, p);
      console.info("[login] tổng " + Math.round(performance.now() - t0) + " ms, xử lý server " + r.ms + " ms");
      setSession(r, r.token);
      window.DutyAuth.logLogin(cfg, r.token); // ghi nhật ký, không chờ kết quả
      applyAuthUI();
      closeLoginModal();
    } catch (err) {
      el.loginError.className = "login-error";
      el.loginError.textContent = err.message || "Đăng nhập không thành công.";
    } finally {
      loginBusy = false;
      el.loginSubmitBtn.disabled = false;
      el.loginSubmitBtn.textContent = "Đăng nhập";
    }
  }

  function logout() {
    state.authUser = null;
    state.authToken = null;
    state.isAdmin = false;
    state.perms = noPerms();
    try { localStorage.removeItem(AUTH_STORAGE_KEY); } catch (e) {}
    applyAuthUI();
  }

  // Xác minh lại phiên đã lưu với server (quyền có thể đã đổi, tài khoản có thể bị khoá/xoá).
  async function revalidateSession() {
    if (!state.authToken) return;
    try {
      const r = await window.DutyAuth.me(cfg, state.authToken);
      setSession(r, null);
      applyAuthUI();
    } catch (err) {
      if (err && err.server) logout(); // server từ chối: phiên hết hạn / bị khoá / đổi mật khẩu
      // lỗi mạng: giữ nguyên phiên đang dùng
    }
  }

  el.btnLogin.addEventListener("click", () => {
    if (state.authUser) logout();
    else openLoginModal();
  });
  el.loginCancelBtn.addEventListener("click", closeLoginModal);
  el.loginSubmitBtn.addEventListener("click", attemptLogin);
  el.loginModal.addEventListener("click", (e) => {
    if (e.target === el.loginModal) closeLoginModal();
  });
  [el.loginUsername, el.loginPassword].forEach((input) => {
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") attemptLogin();
      if (e.key === "Escape") closeLoginModal();
    });
  });

  // Khôi phục đăng nhập đã lưu (localStorage — giữ qua nhiều tab và lần mở lại trình duyệt)
  try {
    localStorage.removeItem("dutyAuthUser"); // định dạng cũ (chưa có token) — bắt đăng nhập lại 1 lần
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    const saved = raw ? JSON.parse(raw) : null;
    if (saved && saved.u && saved.t) {
      state.authUser = String(saved.u).toLowerCase();
      state.authToken = saved.t;
      state.perms = Object.assign(noPerms(), saved.p || {});
      state.isAdmin = !!saved.a;
    }
  } catch (e) {}
  window.DutyNotes.setTokenProvider(() => state.authToken);
  applyAuthUI();
  revalidateSession();

  // ---------- Header: org name + clock ----------
  // Logo SHB giờ là ảnh cố định (assets/logo-shb.png) ở index.html, không
  // còn ô chữ cái viết tắt (orgInitial) nữa.
  if (cfg.ORG_NAME) {
    el.orgName.textContent = cfg.ORG_NAME;
  }

  function pad(n) { return String(n).padStart(2, "0"); }

  function tickClock() {
    const now = new Date();
    el.clockTime.textContent = pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds());
    el.clockDate.textContent = pad(now.getDate()) + "/" + pad(now.getMonth() + 1) + "/" + now.getFullYear();
  }
  tickClock();
  setInterval(tickClock, 1000);

  // ---------- Sync badge ----------
  function setSyncBadge(mode, text) {
    el.syncBadge.className = "sync-badge " + mode;
    el.syncBadgeText.textContent = text;
  }

  function setBanner(html) {
    el.stateBanners.innerHTML = html || "";
  }

  // ---------- Cache dữ liệu lần tải trước (hiện ngay, rồi cập nhật ngầm) ----------
  const ROWS_CACHE_KEY = "duty_rows_cache_v1";
  function saveRowsCache(rows) {
    try {
      localStorage.setItem(ROWS_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), rows: rows }));
    } catch (e) { /* hết dung lượng / bị chặn: bỏ qua */ }
  }
  function loadRowsCache() {
    try {
      const raw = localStorage.getItem(ROWS_CACHE_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || !Array.isArray(obj.rows)) return null;
      const rows = obj.rows
        .map((r) => Object.assign({}, r, { date: new Date(r.date) }))
        .filter((r) => !isNaN(r.date));
      return rows.length ? rows : null;
    } catch (e) { return null; }
  }

  // ---------- Load data ----------
  async function loadData(isManual) {
    setSyncBadge("loading", isManual ? "Đang đồng bộ..." : "Đang tải...");
    try {
      const result = await window.DutySheets.fetchDutyData(cfg);
      state.rows = result.rows;
      state.lastGoodRows = result.rows;
      state.isDemo = result.isDemo;
      state.lastSynced = new Date();
      state.colorMap = window.DutyCalendar.buildShiftColorMap(result.rows);
      if (!result.isDemo) saveRowsCache(result.rows);

      setSyncBadge("ok", "Đã đồng bộ");
      el.dataSourceText.textContent =
        result.source === "demo" ? "Dữ liệu mẫu (DEMO)" : "Google Sheets (" + result.source + ")";
      el.lastSyncedText.textContent = formatDateTime(state.lastSynced);

      if (result.isDemo) {
        setBanner(
          '<div class="state-banner demo">⚠ Đang hiển thị <strong>DỮ LIỆU MẪU</strong> vì chưa cấu hình Google Sheets. ' +
            "Mở file <code>config.js</code> để kết nối Google Sheets thật (xem README.md)." +
            "</div>"
        );
      } else {
        setBanner("");
      }

      renderAll();
    } catch (err) {
      setSyncBadge("error", "Lỗi kết nối");
      setBanner(
        '<div class="state-banner error">✖ Không thể kết nối Google Sheets: ' +
          window.DutyCalendar.escapeHTML(err.message || String(err)) +
          (state.lastGoodRows && state.lastGoodRows.length
            ? ". Đang hiển thị dữ liệu đã lưu gần nhất (có thể chưa mới) — bấm Đồng bộ để thử lại."
            : ". Hệ thống sẽ KHÔNG hiển thị dữ liệu giả — vui lòng kiểm tra lại cấu hình hoặc kết nối mạng.") +
          "</div>"
      );
      // Theo yêu cầu: không hiển thị dữ liệu giả khi kết nối thất bại.
      // Giữ nguyên dữ liệu thật gần nhất đã tải được (nếu có), không thay bằng demo.
      state.rows = state.lastGoodRows;
      state.colorMap = window.DutyCalendar.buildShiftColorMap(state.rows);
      renderAll();
    }
  }

  function formatDateTime(d) {
    return (
      pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()) +
      " - " + pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear()
    );
  }

  // ---------- Render: legend ----------
  // Đã bỏ khối "Chú giải loại ca" khỏi giao diện theo yêu cầu — giữ lại hàm
  // rỗng (no-op) để không phải sửa các chỗ gọi renderLegend() ở nơi khác.
  function renderLegend() {}

  // ---------- Render: notice banner (đang trực / sắp tới) ----------
  // ---- Khung giờ "hiệu lực" của 1 ca (dùng cho khối thông báo + màu thẻ hôm nay) ----
  function isOnline247Shift(shiftType) {
    const t = String(shiftType || "").toLowerCase();
    return t.includes("online") && t.includes("247");
  }
  function isOnsiteEndOfDayShift(shiftType) {
    const t = String(shiftType || "").toLowerCase();
    return t.includes("cuối ngày") && t.includes("onsite");
  }
  // - Thứ 2–6: ca "Trực 247 Online (17h–24h)" chỉ bắt đầu thực sự lúc 20h00.
  // - Ca THVP thứ 7: coi như trực từ 00h00 sáng (đến giờ kết thúc của ca).
  function effectiveShiftWindow(r) {
    const w = window.DutyNotification.resolveShiftWindow(r, cfg.SHIFT_TIME_OVERRIDES || {});
    if (!w) return null;
    const d = r.date.getDay();
    const isWd = d >= 1 && d <= 5;
    if (isWd && isOnline247Shift(r.shiftType) && /17h/.test(r.shiftType)) {
      w.start = new Date(r.date); w.start.setHours(20, 0, 0, 0);
    } else if (isWd && isOnsiteEndOfDayShift(r.shiftType)) {
      // Onsite cuối ngày Thứ 2–6: vẫn tính là đang trực đến 20h00 (khớp khối
      // "Trực TTHT"), sau 20h00 mới chuyển trạng thái hết ca.
      w.end = new Date(r.date); w.end.setHours(20, 0, 0, 0);
    } else if (!isWd && /thvp/i.test(String(r.shiftType || ""))) {
      w.start = new Date(r.date); w.start.setHours(0, 0, 0, 0);
    }
    return w;
  }

  function renderNotice() {
    const { unresolvedToday } = window.DutyNotification.computeNowAndNext(
      state.rows,
      cfg.SHIFT_TIME_OVERRIDES || {},
      new Date()
    );
    let html = "";
    const todayForLabel = new Date();

    // Khối "Trực Trung tâm hỗ trợ":
    //   - Thứ 2–6: chỉ có 2 loại ca trong ngày là "Trực cuối ngày Onsite
    //     (17h–19h30)" và "Trực 247 Online (17h–24h)". Từ 00h00 đến trước
    //     19h30 hiển thị TOÀN BỘ người trực ca Onsite cuối ngày hôm đó; từ
    //     19h30 trở đi hiển thị người trực ca Online 247 hôm đó.
    //   - Thứ 7/CN: nhiều loại ca khác nhau trong ngày (Offline, THVP...),
    //     nên vẫn tính theo ĐÚNG khung giờ hiện tại như cũ.
    const dow = todayForLabel.getDay(); // 0 = CN, 1-5 = Thứ 2 - Thứ 6, 6 = Thứ 7
    const isWeekday = dow >= 1 && dow <= 5;
    const hh = todayForLabel.getHours();
    const nowDate = new Date();
    // Thứ 2–6: trước 20h00 là "Onsite cuối ngày", từ 20h00 là "Online 247".
    const beforeEveningCutoff = hh < 20;

    const badgeOf = (r) => window.DutyCalendar.thvpBadgeHTML(r.shiftType, r.note);
    const rowsToday = state.rows.filter((r) => window.DutyCalendar.sameDay(r.date, todayForLabel));

    // Thứ 7/CN: tính theo KHUNG GIỜ THỰC của ca (ca THVP thứ 7 coi như trực
    // từ 00h00 sáng) — dùng chung với màu "Lịch trực hôm nay".
    const weekendWindows = rowsToday
      .map((r) => ({ row: r, w: effectiveShiftWindow(r) }))
      .filter((x) => x.w);

    let centerRows;
    if (isWeekday) {
      centerRows = beforeEveningCutoff
        ? rowsToday.filter((r) => isOnsiteEndOfDayShift(r.shiftType))
        : rowsToday.filter((r) => isOnline247Shift(r.shiftType));
    } else {
      centerRows = weekendWindows.filter((x) => nowDate >= x.w.start && nowDate < x.w.end).map((x) => x.row);
    }

    html +=
      '<div class="notice-block"><div class="notice-label">Trực Trung tâm hỗ trợ ' +
      window.DutyCalendar.fmtDate(todayForLabel) +
      "</div>";
    if (centerRows.length) {
      html += centerRows
        .map(
          (r) =>
            '<div class="notice-name">' + window.DutyCalendar.escapeHTML(r.name) + badgeOf(r) + "</div>" +
            '<div class="notice-meta">' + window.DutyCalendar.escapeHTML(r.shiftType) + "</div>"
        )
        .join("<hr style='opacity:.2;margin:6px 0;'>");
    } else {
      html += '<div class="notice-empty">Chưa có lịch trực</div>';
    }
    html += "</div>";

    // Khối "Ca trực tiếp theo" (chỉ tính trong CHÍNH NGÀY HÔM NAY):
    //   - Thứ 2–6, trước 20h00: toàn bộ người trực "Online 247", bắt đầu 20:00.
    //   - Thứ 2–6, từ 20h00: để trống.
    //   - Thứ 7/CN: các ca có giờ bắt đầu sớm nhất còn lại trong ngày.
    let nextRows = [];
    let nextStartLabel = "";
    if (isWeekday) {
      if (beforeEveningCutoff) {
        nextRows = rowsToday.filter((r) => isOnline247Shift(r.shiftType));
        nextStartLabel = "20:00";
      }
    } else {
      const later = weekendWindows.filter((x) => x.w.start > nowDate);
      if (later.length) {
        const minStart = Math.min.apply(null, later.map((x) => x.w.start.getTime()));
        const first = later.filter((x) => x.w.start.getTime() === minStart);
        nextRows = first.map((x) => x.row);
        const st = first[0].w.start;
        nextStartLabel = pad(st.getHours()) + ":" + pad(st.getMinutes());
      }
    }

    html += '<div class="notice-block"><div class="notice-label">Ca trực tiếp theo</div>';
    if (nextRows.length) {
      html += nextRows
        .map(
          (r) =>
            '<div class="notice-name">' + window.DutyCalendar.escapeHTML(r.name) + badgeOf(r) + "</div>" +
            '<div class="notice-meta">' + window.DutyCalendar.fmtDate(todayForLabel) + " · bắt đầu " + nextStartLabel + "</div>" +
            '<div class="notice-meta">' + window.DutyCalendar.escapeHTML(r.shiftType) + "</div>"
        )
        .join("<hr style='opacity:.2;margin:6px 0;'>");
    } else {
      html += '<div class="notice-empty">Chưa có ca tiếp theo</div>';
    }
    html += "</div>";

    const canEditNote = !!state.authUser && state.authUser === (cfg.NOTES_SOURCE && cfg.NOTES_SOURCE.EDITOR_USERNAME);

    html += '<div class="notice-block"><div class="notice-label-row">' +
      '<span class="notice-label">Ghi chú tháng ' + (new Date().getMonth() + 1) + "</span>" +
      (canEditNote && !state.noteAdding
        ? '<button class="btn note-edit-btn" id="noteAddBtn">+ Thêm mới</button>'
        : "") +
      "</div>";

    const autoNotes = [];
    if (unresolvedToday.length) {
      autoNotes.push(unresolvedToday.length + " ca hôm nay không tự nhận diện được giờ (xem mục Hôm nay)");
    }
    if (autoNotes.length) {
      html += '<div class="notice-meta">ℹ ' + autoNotes.join(" · ") + "</div>";
    }

    // Khung "+ Thêm mới" — chỉ hiện khi đang bấm thêm, nằm trên cùng danh sách.
    if (state.noteAdding) {
      html +=
        '<div class="note-sticky note-sticky-edit">' +
        '<textarea id="noteAddTextarea" class="note-textarea" placeholder="Viết ghi chú mới, mọi người sẽ thấy..."></textarea>' +
        '<div class="note-actions">' +
        '<button class="btn" id="noteAddCancelBtn">Huỷ</button>' +
        '<button class="btn primary" id="noteAddSaveBtn"' + (state.noteSaving ? " disabled" : "") + ">" +
        (state.noteSaving ? "Đang lưu..." : "💾 Lưu") +
        "</button>" +
        "</div>" +
        (state.noteError ? '<div class="note-error">⚠ ' + window.DutyCalendar.escapeHTML(state.noteError) + "</div>" : "") +
        "</div>";
    }

    // Danh sách ghi chú của tháng hiện tại — mỗi dòng sửa/xoá/ẩn riêng.
    // Dòng đã ẨN: CHỈ canEditNote (cuongnt10) mới thấy (kèm nút "Bỏ ẩn"),
    // người khác hoàn toàn không thấy gì (server cũng không trả dữ liệu
    // này cho họ — xem notes.js fetchNotes()).
    const visibleNotes = canEditNote ? state.notes : state.notes.filter((n) => !n.hidden);
    if (visibleNotes.length) {
      html += visibleNotes.map((item) => noteItemHTML(item)).join("");
    } else if (!state.noteAdding) {
      if (canEditNote) {
        html +=
          '<div class="note-sticky note-sticky-empty note-sticky-clickable" id="noteEmptyAddBtn" title="Bấm để thêm ghi chú">' +
          "+ Thêm ghi chú cho tháng này…" +
          "</div>";
      } else if (!autoNotes.length) {
        html += '<div class="notice-empty">Chưa có ghi chú tháng này</div>';
      }
    }
    html += "</div>";

    html += renderRequestsBlockHTML();

    el.noticeGrid.innerHTML = html;
    bindNoteEvents(canEditNote);
    bindRequestsEvents();
  }

  // 1 dòng ghi chú — hiện bình thường (text + ✎ người sửa, kèm nút sửa/xoá
  // nhỏ nếu được phép), hoặc khung sửa inline nếu đang mở sửa đúng dòng đó.
  function noteItemHTML(item) {
    const canEditNote = !!state.authUser && state.authUser === (cfg.NOTES_SOURCE && cfg.NOTES_SOURCE.EDITOR_USERNAME);

    if (canEditNote && state.noteEditingRow === item.row) {
      return (
        '<div class="note-sticky note-sticky-edit">' +
        '<textarea class="note-textarea note-edit-textarea" data-row="' + item.row + '">' +
        window.DutyCalendar.escapeHTML(item.text) +
        "</textarea>" +
        '<div class="note-actions">' +
        '<button class="btn" data-action="note-cancel-edit">Huỷ</button>' +
        '<button class="btn primary" data-action="note-save-edit" data-row="' + item.row + '"' +
        (state.noteSaving ? " disabled" : "") +
        ">" +
        (state.noteSaving ? "Đang lưu..." : "💾 Lưu") +
        "</button>" +
        "</div>" +
        (state.noteError ? '<div class="note-error">⚠ ' + window.DutyCalendar.escapeHTML(state.noteError) + "</div>" : "") +
        "</div>"
      );
    }

    // Dòng đã ẨN chỉ render tới đây khi canEditNote=true (đã lọc ở
    // visibleNotes phía trên) — chỉ cuongnt10 mới nhìn thấy nhãn này.
    const hideToggleBtn = item.hidden
      ? '<button class="note-icon-btn" data-action="note-unhide" data-row="' + item.row + '" title="Bỏ ẩn (hiện lại cho mọi người)">👁 Bỏ ẩn</button>'
      : '<button class="note-icon-btn" data-action="note-hide" data-row="' + item.row + '" title="Ẩn (chỉ mình bạn còn thấy, không xoá dữ liệu)">🙈</button>';

    return (
      '<div class="note-sticky' + (item.hidden ? " note-sticky-hidden" : "") + '">' +
      (item.hidden ? '<div class="note-hidden-label">🙈 Đã ẩn — chỉ bạn thấy dòng này</div>' : "") +
      '<div class="note-text-display">' +
      window.DutyCalendar.escapeHTML(item.text) +
      (item.updatedBy
        ? '<span class="note-updated-inline"> ✎ ' + window.DutyCalendar.escapeHTML(item.updatedBy) + "</span>"
        : "") +
      (canEditNote
        ? '<span class="note-item-actions">' +
          '<button class="note-icon-btn" data-action="note-edit" data-row="' + item.row + '" title="Sửa">✎</button>' +
          '<button class="note-icon-btn" data-action="note-delete" data-row="' + item.row + '" title="Xoá hẳn">🗑</button>' +
          hideToggleBtn +
          "</span>"
        : "") +
      "</div>" +
      "</div>"
    );
  }

  function bindNoteEvents(canEditNote) {
    // Chỉ tài khoản được phép sửa ghi chú (NOTES_SOURCE.EDITOR_USERNAME) mới
    // thao tác được các nút thêm/sửa/xoá — người khác chỉ xem, các nút này
    // vốn dĩ không được vẽ ra khi !canEditNote nhưng vẫn chặn lại cho chắc.
    if (!canEditNote) return;

    function startAdding() {
      state.noteAdding = true;
      state.noteEditingRow = null;
      state.noteError = "";
      renderNotice();
      const ta = document.getElementById("noteAddTextarea");
      if (ta) ta.focus();
    }

    const addBtn = document.getElementById("noteAddBtn");
    if (addBtn) addBtn.addEventListener("click", startAdding);
    const emptyAddBtn = document.getElementById("noteEmptyAddBtn");
    if (emptyAddBtn) emptyAddBtn.addEventListener("click", startAdding);

    const addCancelBtn = document.getElementById("noteAddCancelBtn");
    if (addCancelBtn) {
      addCancelBtn.addEventListener("click", () => {
        state.noteAdding = false;
        state.noteError = "";
        renderNotice();
      });
    }
    const addSaveBtn = document.getElementById("noteAddSaveBtn");
    if (addSaveBtn) {
      addSaveBtn.addEventListener("click", async () => {
        const textarea = document.getElementById("noteAddTextarea");
        const newText = textarea ? textarea.value.trim() : "";
        if (!newText) {
          state.noteError = "Nội dung ghi chú không được để trống.";
          renderNotice();
          return;
        }
        state.noteSaving = true;
        state.noteError = "";
        renderNotice();
        try {
          await window.DutyNotes.addNote(cfg, newText, state.authUser);
          state.noteAdding = false;
          await loadNotes();
        } catch (err) {
          state.noteError = err.message || String(err);
        } finally {
          state.noteSaving = false;
          renderNotice();
        }
      });
    }

    // Sửa / xoá từng dòng ghi chú — gắn qua event delegation 1 lần trên
    // toàn khối, vì các nút này nằm trong danh sách vẽ lại liên tục.
    el.noticeGrid.querySelectorAll('[data-action="note-edit"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        state.noteEditingRow = Number(btn.getAttribute("data-row"));
        state.noteAdding = false;
        state.noteError = "";
        renderNotice();
      });
    });
    el.noticeGrid.querySelectorAll('[data-action="note-cancel-edit"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        state.noteEditingRow = null;
        state.noteError = "";
        renderNotice();
      });
    });
    el.noticeGrid.querySelectorAll('[data-action="note-save-edit"]').forEach((btn) => {
      btn.addEventListener("click", async () => {
        const row = Number(btn.getAttribute("data-row"));
        const textarea = el.noticeGrid.querySelector('.note-edit-textarea[data-row="' + row + '"]');
        const newText = textarea ? textarea.value.trim() : "";
        if (!newText) {
          state.noteError = "Nội dung ghi chú không được để trống.";
          renderNotice();
          return;
        }
        state.noteSaving = true;
        state.noteError = "";
        renderNotice();
        try {
          await window.DutyNotes.editNote(cfg, row, newText, state.authUser);
          state.noteEditingRow = null;
          await loadNotes();
        } catch (err) {
          state.noteError = err.message || String(err);
        } finally {
          state.noteSaving = false;
          renderNotice();
        }
      });
    });
    // Xoá HẲN — mất dữ liệu luôn trong Google Sheet, không khôi phục được.
    el.noticeGrid.querySelectorAll('[data-action="note-delete"]').forEach((btn) => {
      btn.addEventListener("click", async () => {
        const row = Number(btn.getAttribute("data-row"));
        if (!window.confirm("Xoá HẲN dòng ghi chú này? (Mất dữ liệu, KHÔNG khôi phục được — nếu chỉ muốn tạm giấu đi, dùng nút 🙈 Ẩn)")) return;
        try {
          await window.DutyNotes.deleteNote(cfg, row, state.authUser);
          await loadNotes();
        } catch (err) {
          window.alert("Không xoá được: " + (err.message || String(err)));
        }
      });
    });
    // Ẩn (KHÔNG xoá dữ liệu thật) — dữ liệu vẫn còn nguyên trong Google
    // Sheet, chỉ KHÔNG AI (ngoài cuongnt10) còn thấy nữa — khôi phục được
    // bằng nút "Bỏ ẩn" bên dưới.
    el.noticeGrid.querySelectorAll('[data-action="note-hide"]').forEach((btn) => {
      btn.addEventListener("click", async () => {
        const row = Number(btn.getAttribute("data-row"));
        if (!window.confirm("Ẩn dòng ghi chú này? (Không xoá dữ liệu — chỉ mình bạn còn thấy, có thể Bỏ ẩn lại sau)")) return;
        try {
          await window.DutyNotes.hideNote(cfg, row, state.authUser);
          await loadNotes();
        } catch (err) {
          window.alert("Không ẩn được: " + (err.message || String(err)));
        }
      });
    });
    // Bỏ ẩn — hiện lại cho TẤT CẢ mọi người xem như bình thường.
    el.noticeGrid.querySelectorAll('[data-action="note-unhide"]').forEach((btn) => {
      btn.addEventListener("click", async () => {
        const row = Number(btn.getAttribute("data-row"));
        try {
          await window.DutyNotes.unhideNote(cfg, row, state.authUser);
          await loadNotes();
        } catch (err) {
          window.alert("Không bỏ ẩn được: " + (err.message || String(err)));
        }
      });
    });
  }

  // ---------- Ghi chú chung (nguồn phụ, lưu qua Apps Script) ----------
  async function loadNotes() {
    if (!(cfg.NOTES_SOURCE && cfg.NOTES_SOURCE.ENABLED)) return;
    const result = await window.DutyNotes.fetchNotes(cfg, state.authUser);
    if (!result.ok) return; // lỗi tải ghi chú không chặn phần còn lại của trang
    if (state.noteAdding || state.noteEditingRow !== null) return; // đang sửa dở thì không ghi đè
    state.notes = result.items || [];
    renderNotice();
  }

  // Tự động ghi 1 dòng vào "Ghi chú" mỗi khi có đổi lịch trực THẬT SỰ xảy ra
  // (đổi ngay bởi cuongnt10, hoặc 1 yêu cầu đổi lịch vừa được duyệt) — để
  // mọi người cùng xem được lịch sử đổi lịch ngay trong mục Ghi chú.
  // "user" truyền vào là người KHỞI TẠO thay đổi đó (người kéo-thả/đổi
  // trực tiếp, hoặc người đã GỬI yêu cầu — không phải người bấm Duyệt).
  async function logScheduleChangeNote(nameA, dateALabel, nameB, dateBLabel, user) {
    if (!(cfg.NOTES_SOURCE && cfg.NOTES_SOURCE.ENABLED)) return;
    try {
      const text =
        "Đổi lịch trực: " + String(nameA || "") + " ngày " + String(dateALabel || "") +
        " cho " + String(nameB || "") + " ngày " + String(dateBLabel || "");
      await window.DutyNotes.addNote(cfg, text, user || state.authUser);
      await loadNotes();
    } catch (err) {
      // Không chặn luồng đổi lịch chính nếu ghi log thất bại — chỉ cảnh báo nhẹ.
      console.warn("Không ghi được log đổi lịch vào Ghi chú:", err.message || err);
    }
  }

  // ---------- Yêu cầu đổi lịch (kéo-thả) chờ duyệt ----------
  // cuongnt10 thấy TOÀN BỘ yêu cầu đang chờ duyệt (của mọi người gửi);
  // người khác chỉ thấy trạng thái các yêu cầu CỦA CHÍNH họ đã gửi.
  async function loadRequests() {
    if (!canDrag()) {
      state.pendingRequests = [];
      state.myRequestsList = [];
      return;
    }
    try {
      if (canDirectEdit()) {
        const result = await window.DutyEdit.listPending(cfg, state.authUser);
        state.pendingRequests = result.items || [];
      } else {
        const result = await window.DutyEdit.myRequests(cfg, state.authUser);
        state.myRequestsList = result.items || [];
      }
      state.requestLoadError = "";
    } catch (err) {
      // Không chặn phần còn lại của trang, nhưng VẪN hiện lỗi rõ ràng
      // thay vì ẩn âm thầm — để dễ biết chính xác chỗ sai nếu có lỗi.
      state.requestLoadError = err.message || String(err);
    }
    renderNotice();
  }

  async function approveRequestClick(id) {
    // Lấy sẵn thông tin yêu cầu TRƯỚC khi duyệt (sau khi duyệt xong,
    // loadRequests() sẽ làm mất dòng này khỏi state.pendingRequests).
    const item = state.pendingRequests.find((it) => it.id === id);
    state.requestActionBusyId = id;
    state.requestActionError = "";
    renderNotice();
    try {
      await window.DutyEdit.approveRequest(cfg, id, state.authUser);
      if (item) {
        // "user khởi tạo" = người đã GỬI yêu cầu (requestedBy), không phải
        // cuongnt10 là người bấm Duyệt.
        await logScheduleChangeNote(item.aName, item.aDate, item.bName, item.bDate, item.requestedBy);
      }
      await loadData(true);
      await loadRequests();
    } catch (err) {
      state.requestActionError = err.message || String(err);
    } finally {
      state.requestActionBusyId = null;
      renderNotice();
    }
  }

  async function rejectRequestClick(id) {
    if (!window.confirm("Từ chối yêu cầu đổi lịch này?")) return;
    state.requestActionBusyId = id;
    state.requestActionError = "";
    renderNotice();
    try {
      await window.DutyEdit.rejectRequest(cfg, id, state.authUser);
      await loadRequests();
    } catch (err) {
      state.requestActionError = err.message || String(err);
    } finally {
      state.requestActionBusyId = null;
      renderNotice();
    }
  }

  function requestStatusLabel(status) {
    if (status === "approved") return '<span class="req-status req-status-approved">Đã duyệt</span>';
    if (status === "rejected") return '<span class="req-status req-status-rejected">Đã từ chối</span>';
    return '<span class="req-status req-status-pending">Chờ duyệt</span>';
  }

  // Khối hiển thị trong "Thông báo lịch trực": bảng duyệt (cuongnt10) hoặc
  // danh sách yêu cầu của chính mình (người khác).
  function renderRequestsBlockHTML() {
    if (!canDrag()) return "";

    const loadErrorHTML = state.requestLoadError
      ? '<div class="notice-block"><div class="note-error">⚠ Không tải được danh sách yêu cầu: ' +
        window.DutyCalendar.escapeHTML(state.requestLoadError) +
        "</div></div>"
      : "";

    if (canDirectEdit()) {
      const items = state.pendingRequests;
      let html =
        '<div class="notice-block"><div class="notice-label">Yêu cầu đổi lịch chờ duyệt' +
        (items.length ? " (" + items.length + ")" : "") +
        "</div>";
      if (!items.length) {
        html += '<div class="notice-empty">Không có yêu cầu nào đang chờ</div>';
      } else {
        html += items
          .map(
            (it) =>
              '<div class="req-item">' +
              '<div class="req-item-text">' +
              window.DutyCalendar.escapeHTML(it.requestedBy) + " yêu cầu: " +
              '"' + window.DutyCalendar.escapeHTML(it.aName) + '" (' + window.DutyCalendar.escapeHTML(it.aDate) + ")" +
              " ⇄ " +
              '"' + window.DutyCalendar.escapeHTML(it.bName) + '" (' + window.DutyCalendar.escapeHTML(it.bDate) + ")" +
              "</div>" +
              '<div class="req-item-actions">' +
              '<button class="btn primary" data-req-action="approve" data-req-id="' + window.DutyCalendar.escapeHTML(it.id) + '"' +
              (state.requestActionBusyId === it.id ? " disabled" : "") +
              ">✅ Duyệt</button>" +
              '<button class="btn" data-req-action="reject" data-req-id="' + window.DutyCalendar.escapeHTML(it.id) + '"' +
              (state.requestActionBusyId === it.id ? " disabled" : "") +
              ">❌ Từ chối</button>" +
              "</div>" +
              "</div>"
          )
          .join("");
      }
      if (state.requestActionError) {
        html += '<div class="note-error">⚠ ' + window.DutyCalendar.escapeHTML(state.requestActionError) + "</div>";
      }
      html += "</div>";
      return loadErrorHTML + html;
    }

    const items = state.myRequestsList;
    let html = '<div class="notice-block"><div class="notice-label">Yêu cầu đổi lịch của tôi</div>';
    if (!items.length) {
      html += '<div class="notice-empty">Bạn chưa gửi yêu cầu nào</div>';
    } else {
      html += items
        .map(
          (it) =>
            '<div class="req-item">' +
            '<div class="req-item-text">' +
            '"' + window.DutyCalendar.escapeHTML(it.aName) + '" (' + window.DutyCalendar.escapeHTML(it.aDate) + ")" +
            " ⇄ " +
            '"' + window.DutyCalendar.escapeHTML(it.bName) + '" (' + window.DutyCalendar.escapeHTML(it.bDate) + ")" +
            " " + requestStatusLabel(it.status) +
            "</div>" +
            "</div>"
        )
        .join("");
    }
    html += "</div>";
    return loadErrorHTML + html;
  }

  function bindRequestsEvents() {
    el.noticeGrid.querySelectorAll('[data-req-action="approve"]').forEach((btn) => {
      btn.addEventListener("click", () => approveRequestClick(btn.getAttribute("data-req-id")));
    });
    el.noticeGrid.querySelectorAll('[data-req-action="reject"]').forEach((btn) => {
      btn.addEventListener("click", () => rejectRequestClick(btn.getAttribute("data-req-id")));
    });
  }

  // ---------- Dữ liệu phụ: trực đơn vị khác (hiển thị đầu mục Thông báo) ----------
  async function loadSecondaryData() {
    const sub = cfg.SECONDARY_SOURCE || {};
    if (!sub.ENABLED) {
      state.secondaryRows = [];
      el.secondaryNoticeWrap.style.display = "none";
      return;
    }
    const result = await window.DutySecondary.fetchSecondaryData(cfg);
    if (!result.ok) {
      state.secondaryRows = [];
      el.secondaryNoticeWrap.style.display = "block";
      el.secondaryNoticeTitle.textContent = sub.TITLE || "Trực hỗ trợ khác hôm nay";
      el.secondaryNoticeGroups.innerHTML =
        '<div class="secondary-notice-error">⚠ Không lấy được dữ liệu nguồn phụ: ' +
        window.DutyCalendar.escapeHTML(result.error || "Lỗi không xác định") +
        "</div>";
      return;
    }
    state.secondaryRows = result.rows;
    renderSecondaryNotice();
  }

  function renderSecondaryNotice() {
    const sub = cfg.SECONDARY_SOURCE || {};
    if (!sub.ENABLED) {
      el.secondaryNoticeWrap.style.display = "none";
      return;
    }

    el.secondaryNoticeWrap.style.display = "block";
    el.secondaryNoticeTitle.textContent = sub.TITLE || "Trực hỗ trợ khác hôm nay";

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayRows = state.secondaryRows.filter((r) => window.DutyCalendar.sameDay(r.date, today));

    const jobOrder = (sub.JOB_FILTERS && sub.JOB_FILTERS.length ? sub.JOB_FILTERS : null) ||
      Array.from(new Set(todayRows.map((r) => r.job)));

    // Lấy giờ bắt đầu ca từ chuỗi "Loại ca" (ví dụ "Ca1:00h-08h" -> 0,
    // "Ca2:08h-17h" -> 8, "Ca3:17h-24h" -> 17, "17h-20h" -> 17) để sắp
    // xếp theo đúng thứ tự thời gian trong ngày: 00h → 08h → 17h...
    function shiftStartHour(shiftType) {
      const m = String(shiftType || "").match(/(\d{1,2})\s*h?\s*[-–]\s*\d{1,2}\s*h?/);
      return m ? parseInt(m[1], 10) : 99;
    }

    // Lấy CẢ giờ bắt đầu VÀ giờ kết thúc để biết ca nào đang diễn ra NGAY
    // LÚC NÀY (dùng highlight chip tương ứng trong khối "Vận hành & Hỗ
    // trợ L2 Saha APP") — vd "Ca2:08h-17h" -> {start:8, end:17}.
    function shiftHourRange(shiftType) {
      const m = String(shiftType || "").match(/(\d{1,2})\s*h?\s*[-–]\s*(\d{1,2})\s*h?/);
      if (!m) return null;
      return { start: parseInt(m[1], 10), end: parseInt(m[2], 10) };
    }

    const nowDate = new Date();
    const nowHour = nowDate.getHours() + nowDate.getMinutes() / 60;

    function isCurrentShift(shiftType) {
      const range = shiftHourRange(shiftType);
      if (!range) return false;
      const end = range.end <= range.start ? range.end + 24 : range.end; // phòng ca qua đêm kiểu 22h-6h
      return nowHour >= range.start && nowHour < end;
    }

    // Màu riêng cho từng khung giờ ca khác nhau (dễ phân biệt bằng mắt),
    // dùng chung bảng màu của app (PALETTE trong calendar.js).
    const shiftColorMap = window.DutyCalendar.buildShiftColorMap(todayRows);

    el.secondaryNoticeGroups.innerHTML = jobOrder
      .map((job) => {
        const people = todayRows
          .filter((r) => (r.job || "").trim().toLowerCase() === job.trim().toLowerCase())
          .sort((a, b) => shiftStartHour(a.shiftType) - shiftStartHour(b.shiftType) || a.name.localeCompare(b.name, "vi"));

        const bodyHTML = people.length
          ? '<div class="secondary-chip-grid">' +
            people
              .map((r) => {
                const c = window.DutyCalendar.colorFor(shiftColorMap, r.shiftType);
                const active = isCurrentShift(r.shiftType);
                return (
                  '<div class="secondary-chip' + (active ? " secondary-chip-active" : "") + '" style="border-left-color:' + c.text + '">' +
                  '<span class="secondary-chip-name">' + window.DutyCalendar.escapeHTML(r.name) +
                  (active ? ' <span class="secondary-chip-now-dot" title="Đang trực"></span>' : "") +
                  "</span>" +
                  '<span class="secondary-chip-meta" style="background:' + c.bg + ";color:" + c.text + ';">' +
                  window.DutyCalendar.escapeHTML(r.shiftType) +
                  "</span>" +
                  (r.phone ? '<span class="secondary-chip-phone">' + window.DutyCalendar.escapeHTML(r.phone) + "</span>" : "") +
                  "</div>"
                );
              })
              .join("") +
            "</div>"
          : '<div class="notice-empty">Không có ai trực hôm nay</div>';

        return (
          '<div class="notice-block"><div class="notice-label">' +
          window.DutyCalendar.escapeHTML(job) +
          "</div>" +
          bodyHTML +
          "</div>"
        );
      })
      .join("");
  }

  // ---------- Render: today ----------
  function renderToday() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const rows = window.DutyCalendar.sortDutyRows(state.rows.filter((r) => window.DutyCalendar.sameDay(r.date, today)));

    // Trạng thái từng ca trong ngày (so theo khung giờ thật của ca):
    //  - "active": đang trong ca ngay lúc này -> tô XANH LÁ.
    //  - "upcoming": ca sắp tới trong ngày, chưa bắt đầu -> tô VÀNG.
    //  - "past"/undefined: ca đã qua hoặc không xác định được giờ -> giữ
    //    màu bình thường theo loại ca (Onsite/Offline/Online...).
    const now = new Date();
    const overrides = cfg.SHIFT_TIME_OVERRIDES || {};
    function rowStatus(r) {
      const w = effectiveShiftWindow(r);
      if (!w) return undefined;
      if (now >= w.start && now < w.end) return "active";
      if (now < w.start) return "upcoming";
      return "past";
    }

    el.todayGrid.innerHTML = rows.length
      ? rows.map((r) => window.DutyCalendar.rowCardHTML(r, state.colorMap, "", rowStatus(r))).join("")
      : '<div class="empty-hint">Chưa có lịch trực hôm nay</div>';
  }

  // ---------- Render: week / month ----------
  function rowsForCalendar() {
    const q = (state.monthNameFilter || "").trim().toLowerCase();
    if (!q) return state.rows;

    // Tìm những NGÀY có người khớp tên, rồi giữ lại TẤT CẢ người trực trong
    // chính các ngày đó (để thấy đủ ai cùng trực hôm đó) — ngày không có
    // người khớp thì ẩn hoàn toàn.
    const matchedDayKeys = new Set();
    state.rows.forEach((r) => {
      if ((r.name || "").toLowerCase().includes(q)) {
        matchedDayKeys.add(r.date.getTime());
      }
    });
    if (!matchedDayKeys.size) return [];
    return state.rows.filter((r) => matchedDayKeys.has(r.date.getTime()));
  }

  function renderWeek() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    window.DutyCalendar.renderWeek(el.weekGrid, rowsForCalendar(), today, state.colorMap, state.monthNameFilter);
  }

  function renderMonth() {
    el.monthLabel.textContent = "Tháng " + (state.monthCursor.getMonth() + 1) + "/" + state.monthCursor.getFullYear();
    window.DutyCalendar.renderMonth(
      el.monthGrid,
      rowsForCalendar(),
      state.monthCursor,
      state.colorMap,
      showDayDetail,
      state.monthNameFilter,
      canDrag() ? { canEditRow: canDragRow, attachDragHandlers: attachDragHandlers } : null
    );
    renderMonthSummary();
  }

  // ---------- Sửa / kéo-thả đổi lịch trực ----------
  // 2 mức quyền:
  //   - canDirectEdit(): CHỈ EDIT_SOURCE.EDITOR_USERNAME (cuongnt10) — sửa
  //     trực tiếp 1 ô, đổi tên giữa 2 ngày NGAY LẬP TỨC, và duyệt/từ chối
  //     yêu cầu của người khác.
  //   - canDrag(): BẤT KỲ ai đã đăng nhập — CHỈ được kéo-thả để GỬI YÊU
  //     CẦU (không ghi gì vào Sheet cho tới khi được duyệt), không có nút
  //     "✎ Sửa" trực tiếp, không thấy bảng duyệt của cuongnt10.

  function canDirectEdit() {
    return !!(window.DutyEdit && window.DutyEdit.canEdit(cfg, state.authUser));
  }

  function canDrag() {
    return !!(window.DutyEdit && window.DutyEdit.canRequestDrag(cfg, state.authUser));
  }

  // Dòng có được phép SỬA TRỰC TIẾP không (nút "✎ Sửa", chỉ cuongnt10).
  function canDirectEditRow(r) {
    return canDirectEdit() && window.DutyEdit.isEditableRow(r);
  }

  // Dòng có kéo-thả được không (mọi user đã đăng nhập, kể cả cuongnt10).
  function canDragRow(r) {
    return canDrag() && window.DutyEdit.isEditableRow(r);
  }

  function refKey(ref) {
    return ref ? ref.sheet + "|" + ref.row + "|" + ref.col : "";
  }

  // Vẽ lại panel chi tiết ngày đang mở (nếu có) bằng dữ liệu mới nhất
  // trong state.rows — gọi sau mỗi lần tải lại dữ liệu hoặc sửa/đổi xong.
  function reopenDayDetailIfNeeded() {
    if (!state.dayDetailDate || el.dayDetailPanel.style.display === "none") return;
    const d = state.dayDetailDate;
    const dayRows = state.rows.filter((r) => window.DutyCalendar.sameDay(r.date, d));
    if (dayRows.length) showDayDetail(d, dayRows, true);
  }

  async function doSwap(sourceRow, targetRow) {
    if (!sourceRow || !targetRow) return;
    if (refKey(sourceRow.ref) === refKey(targetRow.ref)) return; // kéo thả lên chính nó

    if (canDirectEdit()) {
      // cuongnt10: đổi NGAY LẬP TỨC, không cần duyệt.
      const msg =
        'Đổi ngày trực giữa "' + sourceRow.name + '" (' + window.DutyCalendar.fmtDate(sourceRow.date) + ')' +
        ' và "' + targetRow.name + '" (' + window.DutyCalendar.fmtDate(targetRow.date) + ")?";
      if (!window.confirm(msg)) return;
      try {
        await window.DutyEdit.swapNames(cfg, sourceRow.ref, targetRow.ref, state.authUser);
        await logScheduleChangeNote(
          sourceRow.name,
          window.DutyCalendar.fmtDate(sourceRow.date),
          targetRow.name,
          window.DutyCalendar.fmtDate(targetRow.date),
          state.authUser
        );
        await loadData(true);
      } catch (err) {
        window.alert("Không đổi được lịch trực: " + (err.message || String(err)));
      }
      return;
    }

    // Người dùng thường: CHỈ gửi yêu cầu, chờ cuongnt10 duyệt.
    const msg =
      'Gửi YÊU CẦU đổi ngày trực giữa "' + sourceRow.name + '" (' + window.DutyCalendar.fmtDate(sourceRow.date) + ')' +
      ' và "' + targetRow.name + '" (' + window.DutyCalendar.fmtDate(targetRow.date) + ')' +
      " — gửi yêu cầu chờ duyệt.";
    if (!window.confirm(msg)) return;
    try {
      await window.DutyEdit.requestSwap(cfg, sourceRow.ref, targetRow.ref, state.authUser);
      window.alert("Đã gửi yêu cầu đổi lịch, chờ cuongnt10 duyệt.");
      await loadRequests();
    } catch (err) {
      window.alert("Không gửi được yêu cầu: " + (err.message || String(err)));
    }
  }

  // Gắn kéo-thả cho 1 phần tử DOM ứng với 1 dòng trực — dùng chung cho
  // panel chi tiết ngày lẫn lịch tháng (calendar.js gọi qua editCtx).
  function attachDragHandlers(elNode, row) {
    elNode.draggable = true;
    elNode.addEventListener("dragstart", (e) => {
      dragSourceRow = row;
      e.dataTransfer.effectAllowed = "move";
      elNode.classList.add("dragging");
    });
    elNode.addEventListener("dragend", () => {
      elNode.classList.remove("dragging");
      dragSourceRow = null;
    });
    elNode.addEventListener("dragover", (e) => {
      e.preventDefault();
      elNode.classList.add("drag-over");
    });
    elNode.addEventListener("dragleave", () => {
      elNode.classList.remove("drag-over");
    });
    elNode.addEventListener("drop", (e) => {
      e.preventDefault();
      elNode.classList.remove("drag-over");
      const source = dragSourceRow;
      dragSourceRow = null;
      if (source) doSwap(source, row);
    });
  }

  function startEditRow(ref) {
    state.editKey = refKey(ref);
    state.editError = "";
    reopenDayDetailIfNeeded();
  }

  function cancelEditRow() {
    state.editKey = null;
    state.editError = "";
    reopenDayDetailIfNeeded();
  }

  async function saveEditRow(row, fields) {
    state.editSaving = true;
    state.editError = "";
    reopenDayDetailIfNeeded();
    try {
      await window.DutyEdit.saveRow(cfg, row.ref, fields, state.authUser);
      state.editKey = null;
      state.editSaving = false;
      await loadData(true);
    } catch (err) {
      state.editSaving = false;
      state.editError = err.message || String(err);
      reopenDayDetailIfNeeded();
    }
  }

  function dayDetailRowHTML(r) {
    const directEditable = canDirectEditRow(r);
    const draggable = canDragRow(r);
    const isEditing = directEditable && state.editKey === refKey(r.ref);

    if (isEditing) {
      return (
        '<div class="day-detail-row day-detail-row-edit">' +
        '<input type="text" class="edit-name-input" value="' + window.DutyCalendar.escapeHTML(r.name) + '" />' +
        '<input type="text" class="edit-shift-input" value="' + window.DutyCalendar.escapeHTML(r.shiftType) + '" />' +
        '<input type="number" class="edit-amount-input" value="' + (r.amount != null ? r.amount : "") + '" />' +
        '<button class="btn" data-action="cancel-edit">Huỷ</button>' +
        '<button class="btn primary" data-action="save-edit"' + (state.editSaving ? " disabled" : "") + ">" +
        (state.editSaving ? "Đang lưu..." : "💾 Lưu") +
        "</button>" +
        (state.editError ? '<div class="note-error">⚠ ' + window.DutyCalendar.escapeHTML(state.editError) + "</div>" : "") +
        "</div>"
      );
    }

    return (
      '<div class="day-detail-row' + (draggable ? " day-detail-row-editable" : "") + '">' +
      '<span class="day-detail-name">' + window.DutyCalendar.highlightName(r.name, state.monthNameFilter) + "</span>" +
      window.DutyCalendar.shiftTag(r.shiftType, state.colorMap, { note: r.note }) +
      (state.perms.money && r.amount != null
        ? '<span class="day-detail-amount">' +
          window.DutyCalendar.escapeHTML(window.DutySheets.formatAmountVND(r.amount)) +
          "</span>"
        : "") +
      (directEditable
        ? '<button class="btn edit-row-btn" data-action="edit-row" title="Sửa trực tiếp">✎ Sửa</button>'
        : "") +
      "</div>"
    );
  }

  function showDayDetail(date, dayRows, isRedraw) {
    const sorted = window.DutyCalendar.sortDutyRows(dayRows);
    state.dayDetailDate = date;
    el.dayDetailPanel.style.display = "block";

    let hint = "";
    if (canDirectEdit()) {
      hint = '<div class="day-detail-hint">💡 Kéo-thả 1 người vào người khác để đổi ngày trực cho nhau, hoặc bấm "✎ Sửa" để sửa trực tiếp.</div>';
    } else if (canDrag()) {
      hint = '<div class="day-detail-hint">💡 Kéo-thả 1 người vào người khác để GỬI YÊU CẦU đổi ngày trực — chờ cuongnt10 duyệt mới có hiệu lực.</div>';
    }

    el.dayDetailPanel.innerHTML =
      '<div class="day-detail-head"><strong>Danh sách trực ngày ' +
      window.DutyCalendar.fmtDate(date) +
      " (" + window.DutyCalendar.weekdayLabel(date) + ")" +
      '</strong><button class="btn" id="closeDayDetailBtn">Đóng ✕</button></div>' +
      hint +
      '<div class="day-detail-list">' +
      sorted.map(dayDetailRowHTML).join("") +
      "</div>";

    document.getElementById("closeDayDetailBtn").addEventListener("click", () => {
      el.dayDetailPanel.style.display = "none";
      state.dayDetailDate = null;
      state.editKey = null;
    });

    if (canDrag()) {
      const rowEls = el.dayDetailPanel.querySelectorAll(".day-detail-list > div");
      sorted.forEach((r, idx) => {
        const rowEl = rowEls[idx];
        if (!rowEl) return;

        if (canDirectEditRow(r) && state.editKey === refKey(r.ref)) {
          const cancelBtn = rowEl.querySelector('[data-action="cancel-edit"]');
          const saveBtn = rowEl.querySelector('[data-action="save-edit"]');
          if (cancelBtn) cancelBtn.addEventListener("click", cancelEditRow);
          if (saveBtn)
            saveBtn.addEventListener("click", () => {
              const name = rowEl.querySelector(".edit-name-input").value.trim();
              const shiftType = rowEl.querySelector(".edit-shift-input").value.trim();
              const amountRaw = rowEl.querySelector(".edit-amount-input").value;
              saveEditRow(r, { name, shiftType, amount: amountRaw === "" ? null : Number(amountRaw) });
            });
        } else {
          if (canDragRow(r)) attachDragHandlers(rowEl, r);
          const editBtn = rowEl.querySelector('[data-action="edit-row"]');
          if (editBtn) editBtn.addEventListener("click", () => startEditRow(r.ref));
        }
      });
    }
  }

  el.viewWeekBtn.addEventListener("click", () => switchView("week"));
  el.viewMonthBtn.addEventListener("click", () => switchView("month"));

  // ---------- Lọc nhanh theo tên trên lịch (tháng/tuần) ----------
  el.monthNameFilter.addEventListener("input", () => {
    state.monthNameFilter = el.monthNameFilter.value;
    el.clearMonthNameFilter.style.display = state.monthNameFilter.trim() ? "inline-block" : "none";
    if (state.currentView === "month") renderMonth();
    else renderWeek();
  });
  el.clearMonthNameFilter.addEventListener("click", () => {
    el.monthNameFilter.value = "";
    state.monthNameFilter = "";
    el.clearMonthNameFilter.style.display = "none";
    if (state.currentView === "month") renderMonth();
    else renderWeek();
  });

  function switchView(view) {
    state.currentView = view;
    el.viewWeekBtn.classList.toggle("active", view === "week");
    el.viewMonthBtn.classList.toggle("active", view === "month");
    el.weekGrid.style.display = view === "week" ? "grid" : "none";
    el.monthView.style.display = view === "month" ? "block" : "none";
    el.upcomingTitle.textContent = view === "week" ? "Lịch trực 7 ngày tới" : "Lịch trực theo tháng";
    if (view === "week") {
      el.dayDetailPanel.style.display = "none";
      renderWeek();
    } else {
      renderMonth();
    }
  }

  el.monthPrevBtn.addEventListener("click", () => {
    state.monthCursor.setMonth(state.monthCursor.getMonth() - 1);
    el.dayDetailPanel.style.display = "none";
    renderMonth();
  });
  el.monthNextBtn.addEventListener("click", () => {
    state.monthCursor.setMonth(state.monthCursor.getMonth() + 1);
    el.dayDetailPanel.style.display = "none";
    renderMonth();
  });

  // ---------- Monthly per-person summary ----------
  // Bảng: Nhân sự | Tổng ca | (1 cột cho mỗi loại ca: số ca của người đó) | Tổng tiền
  // Bấm vào tiêu đề cột để sắp xếp tăng/giảm (bấm lại để đảo chiều).
  const summarySort = { key: "total", dir: -1 };
  const SUMMARY_SHIFT_PREFIX = "shift:";

  function summaryCellValue(e, key) {
    if (key === "name") return e.name;
    if (key === "count") return e.count;
    if (key === "total") return e.total;
    return e.shifts[key.slice(SUMMARY_SHIFT_PREFIX.length)] || 0;
  }

  function renderMonthSummary() {
    const y = state.monthCursor.getFullYear();
    const m = state.monthCursor.getMonth();
    const rowsInMonth = state.rows.filter((r) => r.date.getFullYear() === y && r.date.getMonth() === m);

    // Danh sách loại ca xuất hiện trong tháng (mỗi loại thành 1 cột)
    const shiftTypes = Array.from(new Set(rowsInMonth.map((r) => r.shiftType || "").filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, "vi")
    );

    const byName = new Map();
    rowsInMonth.forEach((r) => {
      let e = byName.get(r.name);
      if (!e) {
        e = { name: r.name, count: 0, total: 0, shifts: {} };
        byName.set(r.name, e);
      }
      e.count += 1;
      e.total += r.amount || 0;
      const st = r.shiftType || "";
      if (st) e.shifts[st] = (e.shifts[st] || 0) + 1;
    });

    const list = Array.from(byName.values()).sort((a, b) => {
      const va = summaryCellValue(a, summarySort.key);
      const vb = summaryCellValue(b, summarySort.key);
      const cmp = typeof va === "string" ? va.localeCompare(vb, "vi") : va - vb;
      return cmp * summarySort.dir || a.name.localeCompare(b.name, "vi");
    });

    // Tiêu đề: có thể bấm để sắp xếp
    const headCols = [
      { key: "name", label: "Nhân sự", cls: "" },
      { key: "count", label: "Tổng ca", cls: "num" }
    ]
      .concat(shiftTypes.map((st) => ({ key: SUMMARY_SHIFT_PREFIX + st, label: st, cls: "num shift-th", title: st })))
      .concat([{ key: "total", label: "Tổng tiền", cls: "num" }]);

    el.summaryHead.innerHTML =
      "<tr>" +
      headCols
        .map((c) => {
          const active = summarySort.key === c.key;
          const arrow = active ? (summarySort.dir === 1 ? " ▲" : " ▼") : "";
          return (
            '<th class="sortable ' + c.cls + (active ? " sort-active" : "") + '" data-key="' +
            window.DutyCalendar.escapeHTML(c.key) + '" title="' + window.DutyCalendar.escapeHTML(c.title || c.label) + '">' +
            window.DutyCalendar.escapeHTML(c.label) + arrow +
            "</th>"
          );
        })
        .join("") +
      "</tr>";

    el.summaryBody.innerHTML = list.length
      ? list
          .map((e) => {
            const shiftCells = shiftTypes
              .map((st) => '<td class="num">' + (e.shifts[st] || 0) + "</td>")
              .join("");
            return (
              "<tr><td>" +
              window.DutyCalendar.escapeHTML(e.name) +
              '</td><td class="num">' + e.count + "</td>" +
              shiftCells +
              '<td class="num">' + window.DutyCalendar.escapeHTML(window.DutySheets.formatAmountVND(e.total)) + "</td></tr>"
            );
          })
          .join("")
      : '<tr><td colspan="' + headCols.length + '" class="no-results">Chưa có dữ liệu trong tháng này.</td></tr>';
  }

  // Bấm tiêu đề cột: đổi cột sắp xếp, hoặc đảo chiều nếu bấm lại cùng cột
  el.summaryHead.addEventListener("click", (ev) => {
    const th = ev.target.closest("th[data-key]");
    if (!th) return;
    const key = th.getAttribute("data-key");
    if (summarySort.key === key) {
      summarySort.dir = -summarySort.dir;
    } else {
      summarySort.key = key;
      summarySort.dir = key === "name" ? 1 : -1;
    }
    renderMonthSummary();
  });

  el.toggleSummaryBtn.addEventListener("click", () => {
    el.summaryWrap.style.display = el.summaryWrap.style.display === "none" ? "block" : "none";
  });

  // ---------- Search / filters ----------
  function populateFilterOptions() {
    const types = Array.from(new Set(state.rows.map((r) => r.shiftType).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, "vi")
    );
    el.searchShiftType.innerHTML =
      '<option value="">Tất cả loại ca</option>' +
      types
        .map(
          (t) =>
            '<option value="' + window.DutyCalendar.escapeHTML(t) + '">' + window.DutyCalendar.escapeHTML(t) + "</option>"
        )
        .join("");
  }

  // Ô ngày dùng <input type="text"> tự gõ theo đúng 1 định dạng dd/mm/yyyy
  // CỐ ĐỊNH trên MỌI máy tính — không dùng <input type="date"> vì định
  // dạng hiển thị của nó phụ thuộc ngôn ngữ/vùng (locale) của từng máy,
  // có máy hiện mm/dd/yyyy, có máy hiện dd/mm/yyyy, gây nhầm lẫn.
  function parseDateInput(val) {
    if (!val) return null;
    const m = String(val)
      .trim()
      .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return null;
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const y = parseInt(m[3], 10);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const dt = new Date(y, mo - 1, d);
    // Chặn ngày không có thật (vd 31/02/2026) — new Date tự "tràn" sang
    // tháng sau, so lại ngày/tháng/năm để phát hiện.
    if (dt.getDate() !== d || dt.getMonth() !== mo - 1 || dt.getFullYear() !== y) return null;
    dt.setHours(0, 0, 0, 0);
    return dt;
  }

  // Gắn bộ tự-gõ-dấu-"/" cho ô ngày dạng text: người dùng chỉ cần gõ số
  // liên tục (vd "13122026"), tự động hiện thành "13/12/2026".
  function attachDateMask(inputEl) {
    if (!inputEl) return;
    inputEl.addEventListener("input", () => {
      let digits = inputEl.value.replace(/\D/g, "").slice(0, 8);
      let out = digits;
      if (digits.length > 4) out = digits.slice(0, 2) + "/" + digits.slice(2, 4) + "/" + digits.slice(4);
      else if (digits.length > 2) out = digits.slice(0, 2) + "/" + digits.slice(2);
      inputEl.value = out;
    });
  }
  [el.searchDateFrom, el.searchDateTo, el.exportDateFrom, el.exportDateTo].forEach(attachDateMask);

  // Nút 📅 bên cạnh mỗi ô ngày: vẫn cho gõ tay dd/mm/yyyy như trên, NHƯNG
  // cũng mở được lịch chọn ngày quen thuộc của trình duyệt (giống kiểu cũ)
  // — chọn xong, ngày được ghi lại vào ô text đúng 1 định dạng dd/mm/yyyy
  // cố định (không hiện dạng mm/dd/yyyy hay ngôn ngữ khác tuỳ máy).
  document.querySelectorAll(".date-pick-btn").forEach((btn) => {
    const textInput = document.getElementById(btn.dataset.for);
    const pickerInput = document.getElementById(btn.dataset.for + "_picker");
    if (!textInput || !pickerInput) return;
    btn.addEventListener("click", () => {
      const pad2 = (n) => String(n).padStart(2, "0");
      const d = parseDateInput(textInput.value);
      pickerInput.value = d ? d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) : "";
      if (typeof pickerInput.showPicker === "function") {
        try {
          pickerInput.showPicker();
          return;
        } catch (e) {
          /* rơi xuống cách dự phòng bên dưới */
        }
      }
      pickerInput.focus();
      pickerInput.click();
    });
    pickerInput.addEventListener("change", () => {
      if (!pickerInput.value) return;
      const [y, m, d] = pickerInput.value.split("-");
      textInput.value = d + "/" + m + "/" + y;
    });
  });

  function showSearchPrompt() {
    el.searchCount.innerHTML = "";
    el.searchResults.innerHTML =
      '<div class="no-results">Chọn "Từ ngày" và "Đến ngày", rồi bấm "🔍 Tìm kiếm" để xem kết quả.</div>';
  }

  function runSearch() {
    const nameQ = (el.searchName.value || "").trim().toLowerCase();
    const fromQ = parseDateInput(el.searchDateFrom.value);
    const toQ = parseDateInput(el.searchDateTo.value);
    const typeQ = el.searchShiftType.value;

    if (!fromQ || !toQ) {
      const bothEmpty = !el.searchDateFrom.value.trim() && !el.searchDateTo.value.trim();
      el.searchCount.innerHTML = "";
      el.searchResults.innerHTML = bothEmpty
        ? '<div class="no-results">Vui lòng chọn đủ "Từ ngày" và "Đến ngày" rồi bấm "🔍 Tìm kiếm".</div>'
        : '<div class="no-results">Ngày nhập chưa đúng định dạng dd/mm/yyyy (vd 01/12/2026).</div>';
      return;
    }

    const results = state.rows.filter((r) => {
      if (nameQ && !(r.name || "").toLowerCase().includes(nameQ)) return false;
      if (typeQ && r.shiftType !== typeQ) return false;
      if (r.date < fromQ) return false;
      if (r.date > toQ) return false;
      return true;
    });

    results.sort((a, b) => a.date - b.date || a.name.localeCompare(b.name, "vi"));

    // Thông báo tổng số ca trực + tổng số tiền tìm thấy theo đúng khoảng ngày đã chọn.
    const totalAmount = results.reduce((sum, r) => sum + (r.amount != null ? r.amount : 0), 0);
    el.searchCount.innerHTML =
      '<div class="search-count">Tìm thấy <strong>' +
      results.length +
      "</strong> ca trực · Tổng tiền: <strong>" +
      window.DutyCalendar.escapeHTML(window.DutySheets.formatAmountVND(totalAmount)) +
      "</strong> · từ " +
      window.DutyCalendar.fmtDate(fromQ) +
      " đến " +
      window.DutyCalendar.fmtDate(toQ) +
      "</div>";

    el.searchResults.innerHTML = results.length
      ? results
          .map(
            (r) =>
              '<div class="duty-card">' +
              '<div class="duty-card-top">' +
              window.DutyCalendar.shiftTag(r.shiftType, state.colorMap, { note: r.note }) +
              "</div>" +
              (r.amount != null
                ? '<div class="duty-amount">' + window.DutyCalendar.escapeHTML(window.DutySheets.formatAmountVND(r.amount)) + "</div>"
                : "") +
              '<div class="duty-name">' + window.DutyCalendar.escapeHTML(r.name) + "</div>" +
              '<div class="duty-dept">' +
              window.DutyCalendar.fmtDate(r.date) +
              ' · <strong>' + window.DutyCalendar.weekdayLabel(r.date) + "</strong>" +
              "</div>" +
              "</div>"
          )
          .join("")
      : '<div class="no-results">Không tìm thấy kết quả phù hợp.</div>';
  }

  el.btnRunSearch.addEventListener("click", runSearch);

  // ---------- Render all ----------
  // Chẩn đoán tên ca: mở trang với ?debug=ca để xem từng "loại ca" trong dữ liệu được
  // hiểu thế nào (giờ đọc được từ tên, khoá sắp xếp). Dùng khi thứ tự/màu ca bị sai.
  function showShiftDebug() {
    try {
      if (!/[?&]debug=ca\b/.test(location.search)) return;
      const map = new Map();
      (state.rows || []).forEach((r) => {
        const k = r.shiftType || "(trống)";
        map.set(k, (map.get(k) || 0) + 1);
      });
      const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
      let box = document.getElementById("shiftDebug");
      if (!box) {
        box = document.createElement("div");
        box.id = "shiftDebug";
        box.style.cssText = "position:fixed;left:10px;top:10px;z-index:99999;max-height:90vh;max-width:96vw;overflow:auto;background:#fff;border:2px solid #dc2626;border-radius:10px;padding:10px 14px;font:12.5px/1.45 ui-monospace,Consolas,monospace;box-shadow:0 10px 30px rgba(0,0,0,.3)";
        document.body.appendChild(box);
      }
      let h = "<b>Chẩn đoán loại ca</b> <button onclick=\"this.parentNode.remove()\">Đóng</button><table border=1 cellpadding=4 style=\"border-collapse:collapse;margin-top:6px\"><tr><th>Số dòng</th><th>Loại ca (nguyên văn trong dữ liệu)</th><th>Giờ đọc được</th><th>Khoá xếp</th></tr>";
      Array.from(map.entries()).sort((a, b) => window.DutyCalendar.shiftSortKey(a[0]) - window.DutyCalendar.shiftSortKey(b[0])).forEach(([k, n]) => {
        const w = window.DutyNotification.parseTimeWindowFromLabel(k);
        h += "<tr><td align=right>" + n + "</td><td>" + esc(JSON.stringify(k)) + "</td><td>" + (w ? w.start + " → " + w.end : "<span style=color:#dc2626>KHÔNG đọc được giờ</span>") + "</td><td>" + window.DutyCalendar.shiftSortKey(k) + "</td></tr>";
      });
      box.innerHTML = h + "</table>";
    } catch (e) { /* chẩn đoán không được làm hỏng trang */ }
  }

  function renderAll() {
    showShiftDebug();
    populateFilterOptions();
    renderLegend();
    renderNotice();
    renderToday();
    if (state.currentView === "month") {
      renderMonth();
    } else {
      renderWeek();
    }
    // Chỉ tự chạy lại tìm kiếm nếu người dùng đã chọn đủ khoảng ngày từ trước
    // (ví dụ sau khi bấm Đồng bộ lại) — mặc định không tự hiện toàn bộ danh sách.
    if (parseDateInput(el.searchDateFrom.value) && parseDateInput(el.searchDateTo.value)) {
      runSearch();
    } else {
      showSearchPrompt();
    }
    reopenDayDetailIfNeeded();
  }

  // ---------- Reload / print ----------
  // ---------- Xuất Excel theo khoảng ngày ----------
  el.btnExportExcel.addEventListener("click", () => {
    const fromQ = parseDateInput(el.exportDateFrom.value);
    const toQ = parseDateInput(el.exportDateTo.value);

    if (!fromQ || !toQ) {
      el.exportMsg.innerHTML = '<div class="state-banner error">Vui lòng chọn đủ Từ ngày và Đến ngày trước khi xuất.</div>';
      return;
    }
    if (fromQ > toQ) {
      el.exportMsg.innerHTML = '<div class="state-banner error">"Từ ngày" phải trước hoặc bằng "Đến ngày".</div>';
      return;
    }

    try {
      // Lấy nhãn tên file từ chính Date đã parse (không dùng text gõ tay
      // trực tiếp) để tránh dính dấu "/" làm hỏng tên file.
      const pad2 = (n) => String(n).padStart(2, "0");
      const fileDateLabel = (d) => pad2(d.getDate()) + pad2(d.getMonth() + 1) + d.getFullYear();
      const fileLabel = fileDateLabel(fromQ) + "_den_" + fileDateLabel(toQ);
      const result = window.DutyExport.exportToExcel(state.rows, fromQ, toQ, fileLabel);

      if (!result.ok) {
        el.exportMsg.innerHTML =
          '<div class="state-banner error">Không có dữ liệu lịch trực trong khoảng ngày đã chọn.</div>';
        return;
      }

      let msg = '<div class="state-banner demo">✔ Đã xuất ' + result.rowCount + " dòng vào file <strong>" + result.fileName + "</strong>.";
      if (result.missingCodeNames.length) {
        msg +=
          " ⚠ Không tìm thấy Mã nhân viên cho: " +
          result.missingCodeNames.map((n) => window.DutyCalendar.escapeHTML(n)).join(", ") +
          " — thêm tên này vào <code>src/staff.js</code> để lần xuất sau có đủ mã.";
      }
      msg += "</div>";
      el.exportMsg.innerHTML = msg;
    } catch (err) {
      el.exportMsg.innerHTML =
        '<div class="state-banner error">Lỗi khi xuất Excel: ' + window.DutyCalendar.escapeHTML(err.message || String(err)) + "</div>";
    }
  });

  el.btnReload.addEventListener("click", () => {
    loadData(true);
    loadSecondaryData();
    loadNotes();
    loadRequests();
  });
  el.btnPrint.addEventListener("click", () => window.print());
  el.btnSolution.addEventListener("click", () => window.DutySolution.open(cfg));
  function closePwModal() { el.pwModal.style.display = "none"; }
  el.btnChangePw.addEventListener("click", () => {
    el.pwUser.textContent = "Tài khoản: " + state.authUser;
    el.pwOld.value = el.pwNew.value = el.pwNew2.value = "";
    el.pwError.className = "login-error";
    el.pwError.textContent = "";
    el.pwModal.style.display = "flex";
    el.pwOld.focus();
  });
  el.pwCancel.addEventListener("click", closePwModal);
  let pwBusy = false;
  async function submitPw() {
    if (pwBusy) return;
    const o = el.pwOld.value, n = el.pwNew.value;
    if (!o || !n) { el.pwError.textContent = "Vui lòng nhập đủ mật khẩu hiện tại và mật khẩu mới."; return; }
    if (n.length < 4) { el.pwError.textContent = "Mật khẩu mới phải từ 4 ký tự trở lên."; return; }
    if (n !== el.pwNew2.value) { el.pwError.textContent = "Hai lần nhập mật khẩu mới không khớp."; return; }
    pwBusy = true; el.pwSave.disabled = true;
    el.pwError.className = "login-error login-busy";
    el.pwError.innerHTML = '<span class="spin"></span> Đang đổi mật khẩu…';
    try {
      const r = await window.DutyAuth.changePassword(cfg, state.authToken, o, n);
      setSession(r, r.token); // token mới (token cũ mất hiệu lực sau khi đổi mật khẩu)
      closePwModal();
      alert("Đã đổi mật khẩu thành công.");
    } catch (err) {
      if (err && err.server && /Phiên đăng nhập/.test(err.message)) { closePwModal(); logout(); }
      el.pwError.className = "login-error";
      el.pwError.textContent = err.message || "Không đổi được mật khẩu.";
    } finally { pwBusy = false; el.pwSave.disabled = false; }
  }
  el.pwSave.addEventListener("click", submitPw);
  [el.pwOld, el.pwNew, el.pwNew2].forEach((i) => i.addEventListener("keydown", (e) => { if (e.key === "Enter") submitPw(); if (e.key === "Escape") closePwModal(); }));
  el.btnAdmin.addEventListener("click", () => window.DutyAdmin.open(cfg, () => state.authToken));

  // ---------- Auto refresh ----------
  const intervalMin = Math.min(5, Math.max(1, Number(cfg.SYNC_INTERVAL_MINUTES) || 2));
  setInterval(() => {
    loadData(false);
    loadSecondaryData();
    loadNotes();
    loadRequests();
  }, intervalMin * 60 * 1000);

  // ---------- Init ----------
  window.DutyAI.configure({ getRows: () => state.rows, getUser: () => state.authUser, getToken: () => state.authToken });
  window.DutyAI.wire(cfg);
  // Hiện NGAY dữ liệu đã lưu từ lần trước (nếu có) trong lúc chờ Google trả lời.
  (function showCachedRows() {
    const cached = loadRowsCache();
    if (!cached) return;
    state.rows = cached;
    state.lastGoodRows = cached;
    state.colorMap = window.DutyCalendar.buildShiftColorMap(cached);
    renderAll();
  })();
  loadData(false);
  loadSecondaryData();
  loadNotes();
  loadRequests();
})();
