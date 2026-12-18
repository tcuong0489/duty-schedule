// ============================================================
// notes.js — Ghi chú chung (hiển thị trong mục "Ghi chú" của Thông báo
// lịch trực), lưu trữ qua Apps Script để MỌI NGƯỜI xem được. Mỗi THÁNG
// có thể có NHIỀU dòng ghi chú (không còn ghi đè 1 dòng duy nhất nữa) —
// chỉ tài khoản được khai báo (EDITOR_USERNAME, ví dụ "cuongnt10") mới
// có nút "+ Thêm mới", và sửa/xoá được từng dòng ghi chú riêng lẻ.
// ============================================================
(function (global) {
  "use strict";

  // Token đăng nhập (do main.js cấp) — Apps Script dùng để xác minh quyền admin
  let tokenProvider = () => "";
  function setTokenProvider(fn) { tokenProvider = fn || (() => ""); }

  // Lấy TOÀN BỘ ghi chú của THÁNG HIỆN TẠI (server tự tính tháng theo
  // đồng hồ của Apps Script, xem monthKeyOf_ phía Apps Script).
  // Truyền kèm "user" hiện đang đăng nhập — server dùng để quyết định có
  // trả kèm các dòng ĐÃ ẨN hay không: CHỈ tài khoản được phép (xem
  // ALLOWED_USERS phía Apps Script) mới nhận được các dòng này, người khác
  // không bao giờ thấy nội dung của dòng đã ẩn (kể cả trong dữ liệu trả về).
  async function fetchNotes(cfg, user) {
    const sub = (cfg && cfg.NOTES_SOURCE) || {};
    if (!sub.ENABLED || !sub.APPSCRIPT_URL) {
      return { ok: true, enabled: false, items: [] };
    }
    try {
      const sep = sub.APPSCRIPT_URL.includes("?") ? "&" : "?";
      const urlNoCache = sub.APPSCRIPT_URL + sep + "_ts=" + Date.now() + "&user=" + encodeURIComponent(user || "") + "&token=" + encodeURIComponent(tokenProvider() || "");
      const res = await fetch(urlNoCache, { cache: "no-store" });
      if (!res.ok) throw new Error("Không tải được ghi chú (HTTP " + res.status + ")");
      const json = await res.json();
      const rawItems = Array.isArray(json.items) ? json.items : [];
      return {
        ok: true,
        enabled: true,
        items: rawItems.map((it) => ({
          row: Number(it.row),
          text: it.text || "",
          updatedBy: it.updatedBy || "",
          updatedAt: it.updatedAt || "",
          hidden: !!it.hidden
        }))
      };
    } catch (err) {
      return { ok: false, enabled: true, error: err.message || String(err), items: [] };
    }
  }

  async function postAction_(cfg, payload) {
    const sub = (cfg && cfg.NOTES_SOURCE) || {};
    if (!sub.APPSCRIPT_URL) {
      throw new Error("Chưa cấu hình APPSCRIPT_URL cho NOTES_SOURCE trong config.js.");
    }
    // Gửi body dạng text/plain (mặc định của fetch khi body là string) để
    // KHÔNG kích hoạt CORS preflight (OPTIONS) — Apps Script Web App không
    // tự xử lý preflight, nên phải tránh để tránh lỗi "Failed to fetch".
    const res = await fetch(sub.APPSCRIPT_URL, {
      method: "POST",
      body: JSON.stringify(Object.assign({}, payload, { token: tokenProvider() || "" }))
    });
    if (!res.ok) throw new Error("Lỗi gửi yêu cầu (HTTP " + res.status + ")");
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || "Không thực hiện được (không rõ lý do).");
    return json;
  }

  function addNote(cfg, text, user) {
    return postAction_(cfg, { action: "add", text: text, user: user });
  }

  function editNote(cfg, row, text, user) {
    return postAction_(cfg, { action: "edit", row: row, text: text, user: user });
  }

  function deleteNote(cfg, row, user) {
    return postAction_(cfg, { action: "delete", row: row, user: user });
  }

  // ẨN 1 dòng ghi chú — KHÔNG xoá dữ liệu trong sheet, chỉ đánh dấu ẩn
  // khỏi danh sách hiển thị cho mọi người (xem Apps Script phía server).
  function hideNote(cfg, row, user) {
    return postAction_(cfg, { action: "hide", row: row, user: user });
  }

  // BỎ ẨN — hiện lại dòng ghi chú cho TẤT CẢ mọi người xem như bình thường.
  function unhideNote(cfg, row, user) {
    return postAction_(cfg, { action: "unhide", row: row, user: user });
  }

  // Ghi 1 dòng vào sheet "login" (cùng Google Sheet Ghi chú): username + ngày giờ
  // đăng nhập (giờ server). Lỗi ở đây KHÔNG chặn việc đăng nhập.
  async function logLogin(cfg, username) {
    const sub = (cfg && cfg.NOTES_SOURCE) || {};
    if (!sub.ENABLED || !sub.APPSCRIPT_URL) return;
    await postAction_(cfg, { action: "login", user: username });
  }

  global.DutyNotes = {
    setTokenProvider, fetchNotes, addNote, editNote, deleteNote, hideNote, unhideNote, logLogin };
})(window);
