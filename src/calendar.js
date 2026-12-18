// ============================================================
// calendar.js — Render lịch tuần / lịch tháng / tag loại ca
// ============================================================
(function (global) {
  "use strict";

  const WEEKDAY_VN = ["CN", "Th 2", "Th 3", "Th 4", "Th 5", "Th 6", "Th 7"];

  // Bảng màu cố định (dễ phân biệt, đủ tương phản) — gán tuần tự cho
  // từng "Loại ca" khác nhau để luôn nhất quán và dễ nhìn.
  const PALETTE = [
    { bg: "#dbeafe", text: "#1e40af" }, // blue
    { bg: "#fef3c7", text: "#92400e" }, // amber
    { bg: "#dcfce7", text: "#166534" }, // green
    { bg: "#fce7f3", text: "#9d174d" }, // pink
    { bg: "#ede9fe", text: "#5b21b6" }, // violet
    { bg: "#ffe4e6", text: "#9f1239" }, // rose
    { bg: "#e0e7ff", text: "#3730a3" }, // indigo
    { bg: "#d1fae5", text: "#065f46" }, // teal/emerald
    { bg: "#fef9c3", text: "#854d0e" }, // yellow
    { bg: "#f3e8ff", text: "#6b21a8" }, // purple
    { bg: "#e7e5e4", text: "#44403c" }, // stone
    { bg: "#fee2e2", text: "#991b1b" }  // red
  ];

  function buildShiftColorMap(rows) {
    const types = Array.from(new Set(rows.map((r) => r.shiftType).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, "vi")
    );
    const map = new Map();
    types.forEach((t, i) => map.set(t, PALETTE[i % PALETTE.length]));
    return map;
  }

  function colorFor(map, shiftType) {
    return (map && map.get(shiftType)) || { bg: "#f3f4f6", text: "#374151" };
  }

  function sameDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function fmtDate(d) {
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    return dd + "/" + mm + "/" + d.getFullYear();
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Escape 1 chuỗi để dùng an toàn trong RegExp (tránh ký tự đặc biệt
  // trong từ khoá tìm kiếm làm vỡ regex, ví dụ dấu chấm, ngoặc...).
  function escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  // Bọc <mark> quanh phần tên trùng với từ khoá tìm kiếm (không phân biệt
  // hoa/thường, không phân biệt dấu tiếng Việt với chữ thường dùng y hệt
  // query người dùng gõ) để làm nổi bật trên lịch tháng/tuần. Luôn escape
  // HTML trước khi chèn <mark> để tránh lộ thẻ lạ nếu tên có ký tự đặc biệt.
  function highlightName(name, query) {
    const safeName = escapeHTML(name || "");
    const q = (query || "").trim();
    if (!q) return safeName;
    const safeQuery = escapeHTML(q);
    const re = new RegExp("(" + escapeRegExp(safeQuery) + ")", "ig");
    if (!re.test(safeName)) return safeName;
    return safeName.replace(re, '<mark class="name-highlight">$1</mark>');
  }

  // opts.status: "active" (đang trong ca -> xanh lá) | "upcoming" (ca sắp
  // tới trong ngày, chưa bắt đầu -> vàng) | "past"/undefined (giữ màu bình
  // thường theo loại ca). Dùng cho "Lịch trực hôm nay".
  const STATUS_COLORS = {
    active: { bg: "#dcfce7", text: "#15803d" },
    upcoming: { bg: "#fef9c3", text: "#a16207" },
    past: { bg: "#f3f4f6", text: "#6b7280" }
  };

  function shiftTag(shiftType, colorMap, opts) {
    opts = opts || {};
    const c = (opts.status && STATUS_COLORS[opts.status]) || colorFor(colorMap, shiftType);
    const label = opts.short ? shortenShiftType(shiftType) : shiftType;
    return (
      '<span class="shift-tag" style="background:' +
      c.bg +
      ";color:" +
      c.text +
      ';" title="' +
      escapeHTML(shiftType) +
      '">' +
      escapeHTML(label) +
      "</span>" +
      thvpBadgeHTML(shiftType, opts.note)
    );
  }

  function shortenShiftType(shiftType) {
    if (!shiftType) return "";
    // Lấy phần trước dấu "(" hoặc giới hạn độ dài để hiển thị gọn trong ô lịch
    const base = shiftType.split("(")[0].trim();
    return base.length > 20 ? base.slice(0, 18) + "…" : base;
  }

  // Rút gọn loại ca thành nhãn thật ngắn để nhét vừa trong ô lịch tháng
  function miniShiftLabel(shiftType) {
    if (!shiftType) return "";
    const lower = shiftType.toLowerCase();
    if (lower.includes("offline")) return "Offline";
    if (lower.includes("online")) return "Online";
    if (lower.includes("onsite")) return "Onsite";
    if (isTHVPShift(shiftType)) return "Onsite"; // Trực THVP cũng là 1 dạng Onsite
    const base = shiftType.split("(")[0].trim();
    return base.length > 14 ? base.slice(0, 12) + "…" : base;
  }

  // 1 dòng được coi là "THVP" nếu CHÍNH tên loại ca có chữ "THVP" (vd ca
  // thứ 7 "Trực THVP thứ 7 (12h-17h)"), HOẶC được đánh dấu riêng qua cột
  // phụ "note"/"Ghi chú" trong sheet — dùng cho trường hợp loại ca giống
  // hệt mọi người khác cùng ngày (vd "Trực cuối ngày Onsite (17h-19h30)")
  // nhưng 1 người cụ thể trong đó vẫn là người trực THVP hôm đó.
  function isTHVPRow(shiftType, note) {
    return isTHVPShift(shiftType) || /thvp/i.test(String(note || ""));
  }

  // Badge nhỏ "THVP" chèn thêm bên cạnh nhãn Onsite/Offline/Online khi
  // dòng đó được xác định là THVP (theo loại ca hoặc cột ghi chú).
  function thvpBadgeHTML(shiftType, note) {
    return isTHVPRow(shiftType, note) ? '<span class="thvp-badge" title="Trực THVP">THVP</span>' : "";
  }

  // Số tiền CHỈ hiển thị khi đã đăng nhập (main.js gọi setShowMoney khi đổi
  // trạng thái đăng nhập). Chưa đăng nhập -> không render số tiền ra DOM.
  let showMoney = false;
  function setShowMoney(v) { showMoney = !!v; }

  // Số tiền rút gọn cho lịch tháng: 450000 -> "450k" (chữ nhỏ, không xuống dòng).
  function compactAmountVND(n) {
    const v = Number(n);
    if (!isFinite(v)) return "";
    if (v % 1000 === 0) return v / 1000 + "k";
    return v.toLocaleString("vi-VN");
  }

  function weekdayLabel(date) {
    return WEEKDAY_VN[date.getDay()];
  }

  // Ca trực "qua đêm" (vd 17h–24h, giờ kết thúc <= giờ bắt đầu vì sang
  // ngày hôm sau) luôn xếp CUỐI CÙNG trong danh sách của ngày.
  function isOvernightShift(shiftType) {
    if (!window.DutyNotification || !window.DutyNotification.parseTimeWindowFromLabel) return false;
    const win = window.DutyNotification.parseTimeWindowFromLabel(shiftType);
    if (!win) return false;
    const toMin = (t) => {
      const [h, m] = t.split(":").map(Number);
      return h * 60 + m;
    };
    return toMin(win.end) <= toMin(win.start);
  }

  // Khoá sắp xếp theo GIỜ BẮT ĐẦU ca (sớm -> muộn trong ngày), để các ca
  // bắt đầu muộn hơn (vd "Trực cuối ngày Onsite 17h-19h30") tự động xuống
  // gần cuối danh sách — nhưng ca "qua đêm" thật sự (kết thúc sau nửa đêm,
  // vd "Trực 247 Online 17h-24h") vẫn luôn xếp SAU CÙNG, dù cùng giờ bắt
  // đầu với 1 ca khác. Không xác định được giờ -> xếp cuối cùng luôn.
  function shiftSortKey(shiftType) {
    if (!window.DutyNotification || !window.DutyNotification.parseTimeWindowFromLabel) return 100000;
    const win = window.DutyNotification.parseTimeWindowFromLabel(shiftType);
    if (!win) return 100000;
    const toMin = (t) => {
      const [h, m] = t.split(":").map(Number);
      return h * 60 + m;
    };
    const startMin = toMin(win.start);
    const overnight = toMin(win.end) <= startMin;
    return overnight ? startMin + 10000 : startMin;
  }

  // Ca "TTHT – Trực hệ thống CNTT 247 Online (17h00 – 24h00) NB 4h": Online + qua đêm (17h → 24h).
  function isOnline247Evening(shiftType) {
    return /online/i.test(String(shiftType || "")) && isOvernightShift(shiftType);
  }

  function sortDutyRows(rows) {
    return rows.slice().sort((a, b) => {
      // Ca 247 Online buổi tối luôn xếp CUỐI CÙNG trong ngày
      const aO = isOnline247Evening(a.shiftType) ? 1 : 0;
      const bO = isOnline247Evening(b.shiftType) ? 1 : 0;
      if (aO !== bO) return aO - bO;
      const ka = shiftSortKey(a.shiftType);
      const kb = shiftSortKey(b.shiftType);
      if (ka !== kb) return ka - kb;
      // Trong cùng 1 khung giờ bắt đầu (vd cùng là "cuối ngày Onsite"),
      // người được đánh dấu THVP luôn xuống vị trí ÁP CHÓT của nhóm đó —
      // tức ngay trước ca qua đêm thật sự (đã bị đẩy xuống cuối ở trên).
      const aT = isTHVPRow(a.shiftType, a.note) ? 1 : 0;
      const bT = isTHVPRow(b.shiftType, b.note) ? 1 : 0;
      if (aT !== bT) return aT - bT;
      return a.name.localeCompare(b.name, "vi");
    });
  }

  // Ca trực tại văn phòng ngoài giờ hành chính/cuối tuần (vd "Trực THVP
  // thứ 7 (12h – 17h)") — vẫn thuộc nhóm Onsite, nhưng cần đánh dấu thêm
  // nhãn nhỏ "THVP" bên cạnh để dễ phân biệt.
  function isTHVPShift(shiftType) {
    return /thvp/i.test(String(shiftType || ""));
  }

  // status: "active" | "upcoming" | "past" | undefined — xem STATUS_COLORS
  // ở trên (tô màu thanh ca trực + tên theo đúng trạng thái trong ngày).
  function rowCardHTML(r, colorMap, highlightQuery, status) {
    const amountStr = showMoney && r.amount != null ? window.DutySheets.formatAmountVND(r.amount) : "";
    const isActive = status === "active";
    const isUpcoming = status === "upcoming";
    const isPast = status === "past";
    return (
      '<div class="duty-card">' +
      '<div class="duty-card-top">' +
      shiftTag(r.shiftType, colorMap, { note: r.note, status: status }) +
      "</div>" +
      (amountStr ? '<div class="duty-amount">' + escapeHTML(amountStr) + "</div>" : "") +
      '<div class="duty-name' + (isActive ? " duty-name-active" : "") + (isUpcoming ? " duty-name-upcoming" : "") + (isPast ? " duty-name-past" : "") + '">' +
      highlightName(r.name || "Chưa phân công", highlightQuery) +
      (isActive ? ' <span class="duty-name-now-dot" title="Đang trực"></span>' : "") +
      (isUpcoming ? ' <span class="duty-name-wait-dot" title="Chưa đến giờ trực"></span>' : "") +
      (isPast ? ' <span class="duty-name-past-dot" title="Đã hết ca"></span>' : "") +
      "</div>" +
      "</div>"
    );
  }

  // ---- Week view (7 ngày tiếp theo kể từ hôm nay) -----------------------
  function renderWeek(container, rows, startDate, colorMap, highlightQuery) {
    container.innerHTML = "";
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startDate);
      d.setDate(d.getDate() + i);
      days.push(d);
    }

    days.forEach((d) => {
      const dayRows = sortDutyRows(rows.filter((r) => sameDay(r.date, d)));
      const isWeekend = d.getDay() === 0 || d.getDay() === 6;
      const col = document.createElement("div");
      col.className = "week-day-col" + (isWeekend ? " weekend" : "");
      col.innerHTML =
        '<div class="week-day-header">' +
        '<div class="week-day-weekday">' +
        WEEKDAY_VN[d.getDay()] +
        "</div>" +
        '<div class="week-day-date">' +
        fmtDate(d) +
        "</div>" +
        "</div>" +
        '<div class="week-day-body">' +
        (dayRows.length
          ? dayRows.map((r) => rowCardHTML(r, colorMap, highlightQuery)).join("")
          : '<div class="empty-hint">Chưa có lịch</div>') +
        "</div>";
      container.appendChild(col);
    });
  }

  // ---- Month view (lịch dạng grid, mỗi ngày có thể nhiều người) --------
  function renderMonth(container, rows, monthDate, colorMap, onDayClick, highlightQuery, editCtx) {
    container.innerHTML = "";

    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const startOffset = firstOfMonth.getDay(); // 0=CN
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const header = document.createElement("div");
    header.className = "month-grid-header";
    WEEKDAY_VN.forEach((w, idx) => {
      const cell = document.createElement("div");
      cell.className = "month-grid-headcell" + (idx === 0 || idx === 6 ? " weekend" : "");
      cell.textContent = w;
      header.appendChild(cell);
    });
    const scrollWrap = document.createElement("div");
    scrollWrap.className = "month-scroll";
    scrollWrap.appendChild(header);

    const grid = document.createElement("div");
    grid.className = "month-grid";

    for (let i = 0; i < startOffset; i++) {
      const blank = document.createElement("div");
      blank.className = "month-cell month-cell-blank";
      grid.appendChild(blank);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      const dayRows = sortDutyRows(rows.filter((r) => sameDay(r.date, d)));
      const isWeekend = d.getDay() === 0 || d.getDay() === 6;
      const cell = document.createElement("div");
      cell.className =
        "month-cell" +
        (sameDay(d, today) ? " month-cell-today" : "") +
        (isWeekend ? " weekend" : "");

      cell.innerHTML =
        '<div class="month-cell-num">' +
        day +
        (dayRows.length ? '<span class="month-cell-count">' + dayRows.length + "</span>" : "") +
        "</div>" +
        '<div class="month-cell-tags">' +
        dayRows
          .map((r) => {
            const c = colorFor(colorMap, r.shiftType);
            return (
              '<div class="month-name-row' +
              // Tô nền xanh lá ca 247 Online 17h–24h từ Thứ 2 đến Thứ 7 (Chủ nhật không tô)
              (d.getDay() !== 0 && isOnline247Evening(r.shiftType) ? " month-row-online247" : "") +
              '" title="' +
              escapeHTML(r.name) +
              " — " +
              escapeHTML(r.shiftType) +
              '">' +
              '<span class="month-name-dot" style="background:' +
              c.text +
              '"></span>' +
              '<span class="month-name-text">' +
              highlightName(r.name, highlightQuery) +
              "</span>" +
              // THVP: chỉ hiện nhãn THVP (bỏ chữ Onsite/Online) cho gọn ô.
              (isTHVPRow(r.shiftType, r.note)
                ? ""
                : '<span class="month-shift-mini" style="background:' +
                  c.bg +
                  ";color:" +
                  c.text +
                  ';">' +
                  escapeHTML(miniShiftLabel(r.shiftType)) +
                  "</span>") +
              thvpBadgeHTML(r.shiftType, r.note) +
              // Số tiền rút gọn (vd 450k) ở cột cố định bên phải, không xuống dòng.
              (showMoney && r.amount != null
                ? '<span class="month-amt">' + escapeHTML(compactAmountVND(r.amount)) + "</span>"
                : "") +
              "</div>"
            );
          })
          .join("") +
        "</div>";

      if (dayRows.length && typeof onDayClick === "function") {
        cell.classList.add("has-data");
        cell.addEventListener("click", () => onDayClick(d, dayRows));
      }

      // Kéo-thả đổi ngày trực trực tiếp trên lịch tháng (chỉ khi được phép
      // sửa — editCtx do main.js truyền vào, calendar.js không tự quyết
      // định quyền chỉnh sửa).
      if (editCtx && typeof editCtx.canEditRow === "function" && typeof editCtx.attachDragHandlers === "function") {
        const rowEls = cell.querySelectorAll(".month-name-row");
        dayRows.forEach((r, idx) => {
          const rowEl = rowEls[idx];
          if (rowEl && editCtx.canEditRow(r)) {
            rowEl.classList.add("month-name-row-editable");
            editCtx.attachDragHandlers(rowEl, r);
          }
        });
      }

      grid.appendChild(cell);
    }

    scrollWrap.appendChild(grid);
    container.appendChild(scrollWrap);
  }

  function renderLegend(container, colorMap) {
    const entries = Array.from(colorMap.entries());
    container.innerHTML = entries.length
      ? entries
          .map(
            ([type, c]) =>
              '<span class="legend-item"><span class="legend-dot" style="background:' +
              c.text +
              '"></span>' +
              escapeHTML(type) +
              "</span>"
          )
          .join("")
      : '<span class="empty-hint">Chưa có dữ liệu loại ca</span>';
  }

  global.DutyCalendar = {
    setShowMoney,
    isTHVPRow,
    thvpBadgeHTML,
    renderWeek,
    renderMonth,
    renderLegend,
    rowCardHTML,
    shiftTag,
    miniShiftLabel,
    weekdayLabel,
    sortDutyRows,
    isOnline247Evening,
    shiftSortKey,
    buildShiftColorMap,
    colorFor,
    fmtDate,
    sameDay,
    escapeHTML,
    highlightName
  };
})(window);
