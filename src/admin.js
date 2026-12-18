// ============================================================
// admin.js — Màn hình QUẢN TRỊ người dùng (chỉ admin): thêm / sửa / xoá user,
// phân quyền. Dữ liệu nằm trong sheet "username" của file Ghi chú.
// ============================================================
(function (global) {
  "use strict";

  const PERMS = [
    ["summary", "Tổng hợp theo người"],
    ["export", "Xuất Excel"],
    ["search", "Tìm kiếm"],
    ["money", "Xem tiền"],
    ["solution", "Solution"],
    ["ai", "Hỏi đáp AI"]
  ];
  const $ = (id) => document.getElementById(id);
  let cfg = null, getToken = () => "", users = [], wired = false, editing = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function setStatus(html, isErr) {
    $("adminStatus").innerHTML = isErr ? '<span class="sol-error">' + html + "</span>" : html;
  }

  function render() {
    const q = $("adminFilter").value.trim().toLowerCase();
    const list = users.filter((u) => !q || u.username.includes(q));
    $("adminCount").textContent = users.length + " tài khoản" + (q ? " · hiển thị " + list.length : "");
    $("adminBody").innerHTML = list.map((u) => {
      const perms = PERMS.map((p) => '<td class="adm-c">' + (u.perms[p[0]] ? '<span class="adm-yes">✓</span>' : '<span class="adm-no">—</span>') + "</td>").join("");
      return (
        '<tr data-user="' + esc(u.username) + '"' + (u.active ? "" : ' class="adm-locked"') + ">" +
        "<td><strong>" + esc(u.username) + "</strong>" + (u.isAdmin ? ' <span class="adm-badge">Admin</span>' : "") + "</td>" +
        '<td class="adm-c">' + (u.active ? "Hoạt động" : '<span class="adm-lock">Khóa</span>') + "</td>" +
        perms +
        '<td class="adm-c adm-muted">' + esc(u.updatedAt) + "</td>" +
        '<td class="adm-actions"><button class="btn adm-edit" type="button">✎ Sửa</button>' +
        (u.isAdmin ? "" : '<button class="btn adm-del" type="button">🗑 Xoá</button>') + "</td></tr>"
      );
    }).join("") || '<tr><td colspan="9" class="adm-muted">Không có tài khoản nào.</td></tr>';
  }

  async function load() {
    setStatus("Đang tải danh sách…");
    try {
      const r = await global.DutyAuth.listUsers(cfg, getToken());
      users = r.users || [];
      setStatus("");
      render();
    } catch (err) {
      setStatus("✖ " + esc(err.message), true);
    }
  }

  function openForm(u) {
    editing = u || null;
    $("admFormTitle").textContent = u ? "Sửa tài khoản: " + u.username : "Thêm tài khoản";
    $("admUsername").value = u ? u.username : "";
    $("admUsername").disabled = !!u;
    $("admPassword").value = "";
    $("admPassword").type = "password";
    $("admShowPw").checked = false;
    $("admPassword").placeholder = u ? "Để trống = giữ nguyên mật khẩu cũ" : "Tối thiểu 4 ký tự";
    $("admActive").checked = u ? u.active : true;
    $("admActive").disabled = !!(u && u.isAdmin);
    PERMS.forEach((p) => {
      const cb = $("admPerm_" + p[0]);
      cb.checked = u ? !!u.perms[p[0]] : (p[0] !== "summary" && p[0] !== "export"); // user mới: mặc định như tài khoản thường
      cb.disabled = !!(u && u.isAdmin);
    });
    $("admFormNote").textContent = u && u.isAdmin ? "Tài khoản admin luôn có đủ mọi quyền và không thể khoá — chỉ đổi được mật khẩu." : "";
    $("admFormError").textContent = "";
    $("admForm").style.display = "flex";
    (u ? $("admPassword") : $("admUsername")).focus();
  }

  function closeForm() { $("admForm").style.display = "none"; }

  async function submitForm() {
    const username = $("admUsername").value.trim().toLowerCase();
    const perms = {};
    PERMS.forEach((p) => { perms[p[0]] = $("admPerm_" + p[0]).checked; });
    $("admFormError").textContent = "";
    $("admSave").disabled = true;
    try {
      await global.DutyAuth.saveUser(cfg, getToken(), {
        username, password: $("admPassword").value, perms, active: $("admActive").checked
      });
      closeForm();
      await load();
    } catch (err) {
      $("admFormError").textContent = err.message;
    } finally {
      $("admSave").disabled = false;
    }
  }

  function wire() {
    if (wired) return;
    wired = true;
    $("adminClose").addEventListener("click", close);
    $("adminReload").addEventListener("click", load);
    $("adminAdd").addEventListener("click", () => openForm(null));
    $("adminFilter").addEventListener("input", render);
    $("admCancel").addEventListener("click", closeForm);
    $("admSave").addEventListener("click", submitForm);
    $("admShowPw").addEventListener("change", (e) => { $("admPassword").type = e.target.checked ? "text" : "password"; });
    $("admForm").addEventListener("click", (e) => { if (e.target === $("admForm")) closeForm(); });
    $("admForm").addEventListener("keydown", (e) => { if (e.key === "Enter") submitForm(); if (e.key === "Escape") closeForm(); });
    $("adminBody").addEventListener("click", async (e) => {
      const tr = e.target.closest("tr[data-user]");
      if (!tr) return;
      const u = users.find((x) => x.username === tr.getAttribute("data-user"));
      if (!u) return;
      if (e.target.closest(".adm-edit")) openForm(u);
      else if (e.target.closest(".adm-del")) {
        if (!confirm('Xoá tài khoản "' + u.username + '"?\nTài khoản sẽ không đăng nhập được nữa và không khôi phục được.')) return;
        try {
          await global.DutyAuth.deleteUser(cfg, getToken(), u.username);
          await load();
        } catch (err) { setStatus("✖ " + esc(err.message), true); }
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && $("adminScreen").style.display !== "none" && $("admForm").style.display === "none") close();
    });
  }

  function open(config, tokenProvider) {
    cfg = config; getToken = tokenProvider;
    wire();
    $("adminScreen").style.display = "flex";
    document.body.classList.add("solution-open");
    load();
  }
  function close() {
    $("adminScreen").style.display = "none";
    closeForm();
    document.body.classList.remove("solution-open");
  }

  global.DutyAdmin = { open, close };
})(window);
