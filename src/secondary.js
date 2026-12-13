// ============================================================
// secondary.js — Lấy & lọc dữ liệu trực của ĐƠN VỊ KHÁC (nguồn phụ)
// để hiển thị một khối riêng ở đầu mục "Thông báo lịch trực".
//
// Schema của sheet nguồn (có thể có thêm cột khác, chỉ cần các cột
// dưới đây tồn tại, không quan trọng thứ tự / cột ẩn):
//   Ngày | Ca trực | Điện thoại | Họ và tên | Công việc
//
// Chỉ các dòng có "Công việc" khớp với SECONDARY_SOURCE.JOB_FILTERS
// trong config.js mới được giữ lại.
// ============================================================
(function (global) {
  "use strict";

  const COLUMN_ALIASES = {
    date: ["date", "ngày", "ngay", "ngày trực", "ngay truc"],
    name: ["name", "họ và tên", "ho va ten", "họ tên", "ho ten", "tên", "ten"],
    shiftType: ["shifttype", "shift type", "ca trực", "ca truc", "ca"],
    phone: ["phone", "điện thoại", "dien thoai", "số điện thoại", "so dien thoai", "sđt", "sdt"],
    job: ["job", "công việc", "cong viec"]
  };

  function lookup(rawRow, aliasKey) {
    const aliases = COLUMN_ALIASES[aliasKey];
    const keys = Object.keys(rawRow);
    for (const alias of aliases) {
      const found = keys.find((k) => k.trim().toLowerCase() === alias);
      if (found !== undefined) return String(rawRow[found] == null ? "" : rawRow[found]).trim();
    }
    return "";
  }

  function normalizeSecondaryRows(rawRows) {
    const out = [];
    (rawRows || []).forEach((r) => {
      const dateStr = lookup(r, "date");
      const name = lookup(r, "name");
      const shiftType = lookup(r, "shiftType");
      const phone = lookup(r, "phone");
      const job = lookup(r, "job");

      if (!dateStr && !name) return; // dòng trống hoàn toàn

      const date = window.DutySheets.parseVNDate(dateStr);
      if (!(date instanceof Date) || isNaN(date)) return; // bỏ dòng không xác định được ngày

      out.push({ date, name: name || "", shiftType: shiftType || "", phone: phone || "", job: job || "" });
    });
    return out;
  }

  function applyJobFilter(rows, jobFilters) {
    if (!jobFilters || !jobFilters.length) return rows;
    const wanted = jobFilters.map((j) => String(j).trim().toLowerCase());
    return rows.filter((r) => wanted.includes((r.job || "").trim().toLowerCase()));
  }

  async function fetchSecondaryData(cfg) {
    const sub = (cfg && cfg.SECONDARY_SOURCE) || {};
    if (!sub.ENABLED) {
      return { rows: [], ok: true, enabled: false };
    }

    try {
      let rawRows = [];

      if (sub.MODE === "csv") {
        if (!sub.CSV_URL) {
          throw new Error('Chưa cấu hình CSV_URL cho SECONDARY_SOURCE (MODE = "csv").');
        }
        const res = await fetch(sub.CSV_URL, { cache: "no-store" });
        if (!res.ok) throw new Error("Không tải được CSV nguồn phụ (HTTP " + res.status + ")");
        const text = await res.text();
        const table = window.DutySheets.parseCSV(text);
        rawRows = window.DutySheets.rowsFromCSVTable(table);
      } else {
        if (!sub.APPSCRIPT_URL) {
          throw new Error('Chưa cấu hình APPSCRIPT_URL cho SECONDARY_SOURCE (MODE = "appscript").');
        }
        const urlNoCache = sub.APPSCRIPT_URL + (sub.APPSCRIPT_URL.includes("?") ? "&" : "?") + "_ts=" + Date.now();
        const res = await fetch(urlNoCache, { cache: "no-store" });
        if (!res.ok) throw new Error("Không gọi được Apps Script nguồn phụ (HTTP " + res.status + ")");
        const json = await res.json();
        rawRows = Array.isArray(json) ? json : json.rows || json.data || [];
      }

      const normalized = normalizeSecondaryRows(rawRows);
      const filtered = applyJobFilter(normalized, sub.JOB_FILTERS);

      return { rows: filtered, ok: true, enabled: true };
    } catch (err) {
      return { rows: [], ok: false, enabled: true, error: err.message || String(err) };
    }
  }

  global.DutySecondary = { fetchSecondaryData, normalizeSecondaryRows };
})(window);
