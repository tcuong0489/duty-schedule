// ============================================================
// export.js — Xuất lịch trực ra file Excel (.xlsx) theo khoảng ngày
// File xuất gồm 2 bảng (2 sheet) trong CÙNG 1 file:
//   - "Tong hop"  : Tên | Ngày | Mã nhân viên | Số tiền | Ca trực | Tổng tiền
//                   (Tổng tiền chỉ hiện ở DÒNG ĐẦU TIÊN của mỗi nhân viên,
//                   là tổng tiền của người đó trong toàn bộ khoảng ngày đã chọn)
//   - "Chi tiet"  : Ngày trực | Họ tên | Số tiền | Loại ca
//                   (liệt kê từng dòng theo ngày tăng dần, đúng định dạng
//                   bảng dữ liệu gốc trên Google Sheet)
// ============================================================
(function (global) {
  "use strict";

  function lookupStaffCode(name) {
    const map = window.STAFF_CODE_MAP || {};
    if (map[name]) return map[name];
    // thử so khớp không phân biệt khoảng trắng thừa / hoa-thường
    const normalized = (name || "").trim().toLowerCase();
    const found = Object.keys(map).find((k) => k.trim().toLowerCase() === normalized);
    return found ? map[found] : "";
  }

  function buildExportRows(rows, fromDate, toDate) {
    const inRange = rows.filter((r) => {
      if (fromDate && r.date < fromDate) return false;
      if (toDate && r.date > toDate) return false;
      return true;
    });

    // Gom theo tên, mỗi người sắp xếp theo ngày tăng dần
    const byName = new Map();
    inRange.forEach((r) => {
      if (!byName.has(r.name)) byName.set(r.name, []);
      byName.get(r.name).push(r);
    });

    const names = Array.from(byName.keys()).sort((a, b) => a.localeCompare(b, "vi"));

    const sheetRows = [["Tên", "Ngày", "Mã nhân viên", "Số tiền", "Ca trực", "Tổng tiền"]];
    const missingCodeNames = [];

    names.forEach((name) => {
      const entries = byName.get(name).slice().sort((a, b) => a.date - b.date);
      const total = entries.reduce((sum, r) => sum + (r.amount || 0), 0);
      const code = lookupStaffCode(name);
      if (!code) missingCodeNames.push(name);

      entries.forEach((r, idx) => {
        sheetRows.push([
          name,
          window.DutyCalendar.fmtDate(r.date),
          code,
          r.amount != null ? r.amount : "",
          r.shiftType || "",
          idx === 0 ? total : ""
        ]);
      });
    });

    return { sheetRows, missingCodeNames, totalRows: inRange.length };
  }

  // Bảng "Chi tiết": Ngày trực | Họ tên | Số tiền | Loại ca — mỗi dòng là
  // 1 người trực 1 ca, sắp xếp theo ngày tăng dần (giống định dạng gốc
  // trên Google Sheet / file mẫu đính kèm).
  function buildDetailRows(rows, fromDate, toDate) {
    const inRange = rows.filter((r) => {
      if (fromDate && r.date < fromDate) return false;
      if (toDate && r.date > toDate) return false;
      return true;
    });

    const sorted = inRange
      .slice()
      .sort((a, b) => a.date - b.date || (a.name || "").localeCompare(b.name || "", "vi"));

    const sheetRows = [["Ngày trực", "Họ tên", "Số tiền", "Loại ca"]];
    sorted.forEach((r) => {
      sheetRows.push([
        window.DutyCalendar.fmtDate(r.date),
        r.name || "",
        r.amount != null ? r.amount : "",
        r.shiftType || ""
      ]);
    });

    return { sheetRows, totalRows: inRange.length };
  }

  function exportToExcel(rows, fromDate, toDate, fileLabel) {
    if (typeof XLSX === "undefined") {
      throw new Error("Thư viện xuất Excel (XLSX) chưa được tải — kiểm tra lại file vendor/xlsx.full.min.js.");
    }

    const { sheetRows, missingCodeNames, totalRows } = buildExportRows(rows, fromDate, toDate);
    if (totalRows === 0) {
      return { ok: false, reason: "no-data" };
    }

    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    ws["!cols"] = [
      { wch: 26 }, // Tên
      { wch: 12 }, // Ngày
      { wch: 14 }, // Mã nhân viên
      { wch: 12 }, // Số tiền
      { wch: 50 }, // Ca trực
      { wch: 14 } // Tổng tiền
    ];

    const { sheetRows: detailSheetRows } = buildDetailRows(rows, fromDate, toDate);
    const wsDetail = XLSX.utils.aoa_to_sheet(detailSheetRows);
    wsDetail["!cols"] = [
      { wch: 12 }, // Ngày trực
      { wch: 26 }, // Họ tên
      { wch: 12 }, // Số tiền
      { wch: 50 } // Loại ca
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Tong hop");
    XLSX.utils.book_append_sheet(wb, wsDetail, "Chi tiet");

    const name = "Lich_truc_" + fileLabel + ".xlsx";
    XLSX.writeFile(wb, name);

    return { ok: true, missingCodeNames, rowCount: sheetRows.length - 1, fileName: name };
  }

  global.DutyExport = { exportToExcel, buildExportRows, buildDetailRows, lookupStaffCode };
})(window);
