// ============================================================
// auth.js — Đăng nhập & quản trị người dùng qua Apps Script Ghi chú
// (người dùng lưu trong sheet "username"; mật khẩu được kiểm tra phía server,
// web chỉ nhận về token + danh sách quyền, KHÔNG có danh sách mật khẩu).
// ============================================================
(function (global) {
  "use strict";

  function urlOf(cfg) {
    const u = cfg && cfg.NOTES_SOURCE && cfg.NOTES_SOURCE.APPSCRIPT_URL;
    if (!u) throw new Error("Chưa cấu hình NOTES_SOURCE.APPSCRIPT_URL trong config.js — đăng nhập cần Apps Script Ghi chú.");
    return u;
  }

  async function call(cfg, payload, timeoutMs) {
    const url = urlOf(cfg);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || 30000);
    try {
      // text/plain => không bị CORS preflight (Apps Script không xử lý OPTIONS)
      const res = await fetch(url, { method: "POST", body: JSON.stringify(payload), signal: ctrl.signal });
      if (!res.ok) throw new Error("Lỗi kết nối máy chủ (HTTP " + res.status + ")");
      return await res.json();
    } catch (err) {
      if (err && err.name === "AbortError") throw new Error("Máy chủ phản hồi quá lâu — vui lòng thử lại.");
      if (err instanceof TypeError) {
        throw new Error("Không kết nối được máy chủ đăng nhập (Failed to fetch). Kiểm tra mạng, hoặc Apps Script Ghi chú chưa được deploy bản mới.");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  function need(json) {
    const msg = json && json.error ? String(json.error) : "";
    if (/Hành động không hợp lệ|Không có quyền chỉnh sửa/.test(msg) && /auth|me|listUsers|saveUser|deleteUser/.test(msg + "auth")) {
      throw Object.assign(new Error("Apps Script Ghi chú trên Google CHƯA là bản mới (chưa hỗ trợ đăng nhập từ sheet username). Hãy dán code mới, chạy initUsersSheet, rồi Deploy → Manage deployments → Edit → New version → Deploy."), { server: false });
    }
    if (!json || json.ok === false || json.error) throw Object.assign(new Error((json && json.error) || "Không thực hiện được."), { server: true });
    return json;
  }

  const login = async (cfg, user, password) => need(await call(cfg, { action: "auth", user, password }));
  const me = async (cfg, token) => need(await call(cfg, { action: "me", token }));
  const logLogin = (cfg, token) => call(cfg, { action: "logLogin", token }, 15000).catch(() => null);
  const changePassword = async (cfg, token, oldPassword, newPassword) => need(await call(cfg, { action: "changePassword", token, oldPassword, newPassword }));
  const listUsers = async (cfg, token) => need(await call(cfg, { action: "listUsers", token }));
  const saveUser = async (cfg, token, data) => need(await call(cfg, Object.assign({ action: "saveUser", token }, data)));
  const deleteUser = async (cfg, token, username) => need(await call(cfg, { action: "deleteUser", token, username }));

  global.DutyAuth = { login, logLogin, me, changePassword, listUsers, saveUser, deleteUser };
})(window);
