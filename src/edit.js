// ============================================================
// edit.js — 2 mức quyền:
//  - canEdit (chỉ EDITOR_USERNAME, mặc định "cuongnt10"): sửa trực tiếp 1
//    dòng, hoặc đổi tên giữa 2 ngày TRỰC TIẾP + NGAY LẬP TỨC, và DUYỆT/TỪ
//    CHỐI các yêu cầu đổi lịch của người khác.
//  - canRequestDrag (bất kỳ ai đã đăng nhập): CHỈ được kéo-thả để GỬI YÊU
//    CẦU đổi ngày trực — không ghi gì vào Google Sheet cho tới khi
//    EDITOR_USERNAME duyệt. Không có quyền nào khác (không sửa trực tiếp,
//    không duyệt yêu cầu của người khác).
// ============================================================
(function (global) {
  "use strict";

  function canEdit(cfg, authUser) {
    const sub = (cfg && cfg.EDIT_SOURCE) || {};
    if (!sub.ENABLED) return false;
    if (!cfg.APPSCRIPT_URL || cfg.MODE !== "appscript") return false; // chỉ hỗ trợ khi đọc qua Apps Script
    if (!authUser) return false;
    return authUser === (sub.EDITOR_USERNAME || "cuongnt10");
  }

  // Bất kỳ ai đã đăng nhập (bất kể tài khoản nào trong sheet "username") đều được
  // kéo-thả để GỬI yêu cầu đổi lịch — không cần là EDITOR_USERNAME.
  function canRequestDrag(cfg, authUser) {
    const sub = (cfg && cfg.EDIT_SOURCE) || {};
    if (!sub.ENABLED) return false;
    if (!cfg.APPSCRIPT_URL || cfg.MODE !== "appscript") return false;
    return !!authUser;
  }

  // row có vị trí gốc (row.ref) thì mới sửa/kéo-thả được.
  function isEditableRow(row) {
    return !!(row && row.ref && row.ref.sheet && row.ref.row && row.ref.col !== undefined && row.ref.col !== null);
  }

  async function postAction(cfg, payload) {
    if (!cfg.APPSCRIPT_URL) throw new Error("Chưa cấu hình APPSCRIPT_URL trong config.js.");
    const res = await fetch(cfg.APPSCRIPT_URL, { method: "POST", body: JSON.stringify(payload) });
    if (!res.ok) throw new Error("Lỗi gửi yêu cầu (HTTP " + res.status + ")");
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || "Không thực hiện được (không rõ lý do).");
    return json;
  }

  // ---------- Dành cho EDITOR_USERNAME (cuongnt10) — trực tiếp, ngay lập tức ----------

  // Sửa trực tiếp 1 dòng: đổi tên / loại ca / số tiền của đúng ô đó.
  function saveRow(cfg, ref, fields, user) {
    return postAction(cfg, {
      action: "editRow",
      user: user,
      sheet: ref.sheet,
      row: ref.row,
      col: ref.col,
      name: fields.name,
      shiftType: fields.shiftType,
      amount: fields.amount
    });
  }

  // Hoán đổi ngày trực giữa 2 người NGAY LẬP TỨC — đổi tên ở 2 ô cho
  // nhau, giữ nguyên ngày/loại ca/số tiền của từng ô.
  function swapNames(cfg, refA, refB, user) {
    return postAction(cfg, {
      action: "swapNames",
      user: user,
      a: refA,
      b: refB
    });
  }

  function listPending(cfg, user) {
    return postAction(cfg, { action: "listPending", user: user });
  }

  function approveRequest(cfg, id, user) {
    return postAction(cfg, { action: "approveRequest", id: id, user: user });
  }

  function rejectRequest(cfg, id, user) {
    return postAction(cfg, { action: "rejectRequest", id: id, user: user });
  }

  // ---------- Dành cho user thường (bất kỳ ai đăng nhập) — chỉ gửi yêu cầu ----------

  // Kéo-thả để GỬI YÊU CẦU đổi ngày trực — KHÔNG ghi gì vào Sheet ngay,
  // chỉ tạo 1 dòng chờ duyệt + báo Telegram cho EDITOR_USERNAME.
  function requestSwap(cfg, refA, refB, user) {
    return postAction(cfg, {
      action: "requestSwap",
      user: user,
      a: refA,
      b: refB
    });
  }

  // Xem trạng thái các yêu cầu CỦA CHÍNH MÌNH đã gửi (pending/approved/rejected).
  function myRequests(cfg, user) {
    return postAction(cfg, { action: "myRequests", user: user });
  }

  global.DutyEdit = {
    canEdit,
    canRequestDrag,
    isEditableRow,
    saveRow,
    swapNames,
    requestSwap,
    listPending,
    approveRequest,
    rejectRequest,
    myRequests
  };
})(window);
