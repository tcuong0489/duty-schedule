// ============================================================
// sheets.js — Lấy & chuẩn hoá dữ liệu lịch trực từ Google Sheets
// Schema: mỗi dòng = 1 người trực 1 ca trong 1 ngày
//   Date (Ngày trực) | Name (Tên) | Amount (Số tiền) | ShiftType (Loại ca)
// ============================================================
(function (global) {
  "use strict";

  // Tên cột chấp nhận (không phân biệt hoa/thường, có dấu hoặc không dấu)
  const COLUMN_ALIASES = {
    date: ["date", "ngày trực", "ngay truc", "ngày", "ngay"],
    name: ["name", "tên", "ten"],
    amount: ["amount", "số tiền", "so tien", "tiền", "tien"],
    shiftType: ["shifttype", "shift type", "loại ca", "loai ca", "ca", "shift"],
    // Cột PHỤ, không bắt buộc — dùng để đánh dấu người trực THVP (hỗ trợ
    // văn phòng) trong các ca Onsite thông thường, khi tên "Loại ca" của
    // họ giống hệt mọi người khác cùng ngày (không tự phân biệt được bằng
    // chữ). Chỉ cần điền "THVP" vào đúng dòng của người đó.
    note: ["note", "ghi chú", "ghi chu", "vai trò", "vai tro", "thvp"]
  };

  // ---- Dữ liệu mẫu (DEMO) --------------------------------------------
  // Chỉ dùng để xem trước giao diện khi CHƯA cấu hình Google Sheets.
  // Tên là dữ liệu giả (A, B, C...) — không phải người thật.
  const DEMO_ROWS = (() => {
    const shiftTypes = [
      "TTHT – Trực 247 Online (17h – 24h) NB 4h",
      "TTHT – Trực cuối ngày Onsite (17h – 19h30)",
      "TTHT_T7 – Trực hệ thống CNTT 247 Offline (8h00 - 17h00)",
      "Trực hệ thống CNTT 247 Online (8h00 – 17h00) NB 4h"
    ];
    const amounts = { 0: 450000, 1: 350000, 2: 550000, 3: 450000 };
    const names = [
      "Nguyễn Văn A", "Trần Thị B", "Phạm Văn C", "Lê Thị D", "Hoàng Văn E",
      "Vũ Thị F", "Đặng Văn G", "Bùi Thị H", "Đỗ Văn I", "Ngô Thị K"
    ];
    const rows = [];
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    base.setDate(base.getDate() - 4); // bắt đầu từ 4 ngày trước hôm nay để luôn có dữ liệu "hôm nay"

    for (let offset = 0; offset < 18; offset++) {
      const d = new Date(base);
      d.setDate(d.getDate() + offset);
      const dateStr =
        String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
      const entryCount = 3 + (offset % 3); // 3-5 người/ngày, giống thực tế
      for (let i = 0; i < entryCount; i++) {
        const isSaturday = d.getDay() === 6;
        const typeIdx = isSaturday && i === entryCount - 1 ? 2 : i % 2; // Thứ 7 có thêm ca Offline
        rows.push({
          Date: dateStr,
          Name: names[(offset + i) % names.length],
          Amount: String(amounts[typeIdx]),
          ShiftType: shiftTypes[typeIdx]
        });
      }
    }
    return rows;
  })();

  // ---- Helpers ---------------------------------------------------------

  function parseVNDate(str) {
    if (!str) return null;
    const parts = String(str).trim().split(/[\/\-.]/);
    if (parts.length !== 3) return null;
    const [d, m, y] = parts.map((p) => parseInt(p, 10));
    if (!d || !m || !y) return null;
    const date = new Date(y, m - 1, d);
    date.setHours(0, 0, 0, 0);
    return date;
  }

  function parseAmount(str) {
    if (str === null || str === undefined || str === "") return null;
    const cleaned = String(str).replace(/[^\d.-]/g, "");
    const n = parseFloat(cleaned);
    return isNaN(n) ? null : n;
  }

  function formatAmountVND(n) {
    if (n === null || n === undefined) return "";
    return new Intl.NumberFormat("vi-VN").format(n) + " đ";
  }

  function parseCSV(text) {
    // Simple RFC4180-ish CSV parser (handles quoted fields with commas/newlines)
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += c;
        }
      } else {
        if (c === '"') {
          inQuotes = true;
        } else if (c === ",") {
          row.push(field);
          field = "";
        } else if (c === "\n" || c === "\r") {
          if (c === "\r" && text[i + 1] === "\n") i++;
          row.push(field);
          rows.push(row);
          row = [];
          field = "";
        } else {
          field += c;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows.filter((r) => r.some((cell) => String(cell).trim() !== ""));
  }

  function rowsFromCSVTable(table) {
    if (!table.length) return [];
    const header = table[0].map((h) => String(h).trim());
    const out = [];
    for (let i = 1; i < table.length; i++) {
      const obj = {};
      header.forEach((col, idx) => {
        obj[col] = table[i][idx] !== undefined ? String(table[i][idx]).trim() : "";
      });
      out.push(obj);
    }
    return out;
  }

  function lookup(rawRow, aliasKey) {
    const aliases = COLUMN_ALIASES[aliasKey];
    const keys = Object.keys(rawRow);
    for (const alias of aliases) {
      const found = keys.find((k) => k.trim().toLowerCase() === alias);
      if (found !== undefined) return String(rawRow[found]).trim();
    }
    return "";
  }

  function normalizeRows(rawRows) {
    let lastDate = null; // forward-fill ngày khi dùng merged-cell (ô ngày để trống ở các dòng sau)
    const out = [];

    rawRows.forEach((r) => {
      const dateStr = lookup(r, "date");
      const name = lookup(r, "name");
      const amountRaw = lookup(r, "amount");
      const shiftType = lookup(r, "shiftType");
      const note = lookup(r, "note");

      let date = null;
      if (dateStr) {
        date = parseVNDate(dateStr);
        if (date) lastDate = date;
      } else {
        date = lastDate;
      }

      if (!(date instanceof Date) || isNaN(date)) return; // bỏ dòng không xác định được ngày
      if (!name && !shiftType) return; // bỏ dòng trống hoàn toàn

      // Vị trí ô gốc trong Google Sheet (chỉ có khi MODE="appscript" và
      // Apps Script có trả về _sheet/_row/_col) — dùng để sửa/đổi trực
      // tiếp vào đúng ô đó sau này (tính năng cho phép cuongnt10 đổi
      // lịch). Không có thì coi như không sửa được dòng này (CSV/demo).
      const ref =
        r._sheet !== undefined && r._row !== undefined && r._col !== undefined
          ? { sheet: String(r._sheet), row: Number(r._row), col: Number(r._col) }
          : null;

      out.push({
        dateStr: dateStr || (date ? formatDateDDMMYYYY(date) : ""),
        date,
        name: name || "Chưa phân công",
        amount: parseAmount(amountRaw),
        shiftType: shiftType || "Chưa rõ loại ca",
        note: note || "",
        ref
      });
    });

    return out;
  }

  function formatDateDDMMYYYY(d) {
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    return dd + "/" + mm + "/" + d.getFullYear();
  }

  // ---- Fetch strategies --------------------------------------------------

  async function fetchCSVMode(cfg) {
    if (!cfg.CSV_URL) {
      throw new Error('Chưa cấu hình CSV_URL trong config.js (MODE = "csv").');
    }
    const res = await fetch(cfg.CSV_URL, { cache: "no-store" });
    if (!res.ok) throw new Error("Không tải được CSV (HTTP " + res.status + ")");
    const text = await res.text();
    const table = parseCSV(text);
    return normalizeRows(rowsFromCSVTable(table));
  }

  async function fetchAppScriptMode(cfg) {
    if (!cfg.APPSCRIPT_URL) {
      throw new Error('Chưa cấu hình APPSCRIPT_URL trong config.js (MODE = "appscript").');
    }
    // Thêm tham số chống cache (_ts=thời điểm hiện tại) vào URL — Google Apps
    // Script Web App đôi khi bị cache lại ở tầng hạ tầng của Google cho cùng
    // 1 URL, khiến dữ liệu mới ghi vào Sheet không hiện ngay dù đã fetch lại.
    // Thêm query string khác nhau mỗi lần gọi sẽ buộc Google trả về bản mới.
    const url = cfg.APPSCRIPT_URL + (cfg.APPSCRIPT_URL.includes("?") ? "&" : "?") + "_ts=" + Date.now();
    // Có TIMEOUT + tự thử lại 1 lần: nếu Apps Script phản hồi treo/chậm thì
    // không để giao diện kẹt mãi ở "Đang tải..." mà báo lỗi rõ ràng.
    const TIMEOUT_MS = 25000;
    let lastErr = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      try {
        const tryUrl = attempt === 1 ? url : url + "&retry=" + attempt;
        const res = await fetch(tryUrl, { cache: "no-store", signal: ctrl.signal });
        if (!res.ok) throw new Error("Không gọi được Apps Script Web App (HTTP " + res.status + ")");
        const json = await res.json();
        const rawRows = Array.isArray(json) ? json : json.rows || json.data || [];
        return normalizeRows(rawRows);
      } catch (err) {
        lastErr =
          err && err.name === "AbortError"
            ? new Error("Quá thời gian chờ " + TIMEOUT_MS / 1000 + " giây — Apps Script phản hồi quá chậm hoặc bị chặn mạng")
            : err;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastErr;
  }

  async function fetchApiMode(cfg) {
    if (!cfg.SHEET_ID || !cfg.API_KEY) {
      throw new Error('Chưa cấu hình SHEET_ID / API_KEY trong config.js (MODE = "api").');
    }
    const range = encodeURIComponent(cfg.SHEET_NAME || "Sheet1");
    const url =
      "https://sheets.googleapis.com/v4/spreadsheets/" +
      cfg.SHEET_ID +
      "/values/" +
      range +
      "?key=" +
      encodeURIComponent(cfg.API_KEY);
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("Google Sheets API lỗi (HTTP " + res.status + ")");
    const json = await res.json();
    const values = json.values || [];
    return normalizeRows(rowsFromCSVTable(values));
  }

  async function fetchDutyData(cfg) {
    const mode = (cfg && cfg.MODE) || "demo";

    if (mode === "demo") {
      return { rows: normalizeRows(DEMO_ROWS), isDemo: true, source: "demo" };
    }

    let rows;
    if (mode === "csv") {
      rows = await fetchCSVMode(cfg);
    } else if (mode === "appscript") {
      rows = await fetchAppScriptMode(cfg);
    } else if (mode === "api") {
      rows = await fetchApiMode(cfg);
    } else {
      throw new Error("MODE không hợp lệ trong config.js: " + mode);
    }

    return { rows, isDemo: false, source: mode };
  }

  global.DutySheets = {
    fetchDutyData,
    parseVNDate,
    parseAmount,
    formatAmountVND,
    parseCSV,
    rowsFromCSVTable
  };
})(window);
