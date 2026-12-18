// ============================================================
// aichat.js — Tab "Hỏi đáp AI" (Groq qua Apps Script trung gian)
// Web KHÔNG giữ API key; chỉ gửi câu hỏi + ngữ cảnh liên quan lên Apps Script.
// ============================================================
(function (global) {
  "use strict";

  const $ = (id) => document.getElementById(id);
  let cfg = null;
  let getRows = () => [];
  let getUser = () => "";
  let getToken = () => "";
  let history = []; // [{role, content}] — chỉ hỏi/đáp, không kèm ngữ cảnh
  let busy = false;
  let wired = false;
  const MAX_TURNS = 6;
  const DOW = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
  const p2 = (n) => String(n).padStart(2, "0");
  const fmtD = (d) => p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + "/" + d.getFullYear();

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function plain(s) { return global.DutySolution.plain(s); }

  // Hiển thị câu trả lời: escape trước, rồi mới bật ``` / **đậm** / link.
  function fmtAnswer(text) {
    let t = esc(text);
    t = t.replace(/```[a-zA-Z]*\n?([\s\S]*?)```/g, (m, c) => '<pre class="ai-code">' + c.replace(/\n$/, "") + "</pre>");
    t = t.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/(https?:\/\/[^\s<)"]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
    return t;
  }

  // ---------- Ngữ cảnh: LỊCH TRỰC (gọn, chỉ khi câu hỏi liên quan lịch) ----------
  function wantsSchedule(q) {
    return /(truc|lich|\bca\b|onsite|online|offline|thvp|hom nay|ngay mai|hom qua|tuan|thang|\d{1,2}\/\d{1,2}|\bai\b)/.test(plain(q));
  }

  function scheduleContext() {
    const rows = getRows() || [];
    if (!rows.length) return "";
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const from = new Date(today); from.setDate(from.getDate() - 3);
    const to = new Date(today); to.setDate(to.getDate() + 35);
    const sel = rows.filter((r) => r.date >= from && r.date <= to).sort((a, b) => a.date - b.date);
    if (!sel.length) return "";
    const codes = new Map();
    const byDate = new Map();
    sel.forEach((r) => {
      if (!codes.has(r.shiftType)) codes.set(r.shiftType, "S" + (codes.size + 1));
      const k = r.date.getFullYear() * 10000 + (r.date.getMonth() + 1) * 100 + r.date.getDate();
      if (!byDate.has(k)) byDate.set(k, { date: r.date, groups: new Map() });
      const g = byDate.get(k).groups;
      const c = codes.get(r.shiftType);
      if (!g.has(c)) g.set(c, []);
      const thvp = global.DutyCalendar && global.DutyCalendar.isTHVPRow(r.shiftType, r.note) ? "(THVP)" : "";
      g.get(c).push(r.name + thvp);
    });
    let out = "Chú giải loại ca:\n";
    codes.forEach((c, label) => { out += c + " = " + label + "\n"; });
    out += "\nLịch theo ngày:\n";
    Array.from(byDate.keys()).sort().forEach((k) => {
      const d = byDate.get(k);
      out += fmtD(d.date) + " (" + DOW[d.date.getDay()] + "): " +
        Array.from(d.groups.entries()).map(([c, names]) => c + ": " + names.join(", ")).join(" | ") + "\n";
    });
    return out;
  }

  // ---------- Ngữ cảnh: SOLUTION liên quan (tìm "mềm" theo từ khoá) ----------
  const STOP = new Set(("cho toi nhu the nao la gi cac cua nay khong lam can duoc va hay co mot nhung trong voi khi de den tu ban minh xin hoi " +
    "huong dan cach thuc hien lam sao nhu tren duoi ve cung nua roi thi ma bi ra vao len xuong truc lich ai " +
    "tuan thang ngay hom nay mai qua nao nguyen tran pham hoang vu thu ha trang linh dinh thanh manh huyen " +
    "ca onsite online offline thvp tong hop bao nhieu may xem giup viet noi cho biet").split(" "));

  // Câu hỏi có ý định tra cứu quy trình/solution/lỗi/lệnh không? (chỉ khi đó mới kèm kho Solution)
  const SOLUTION_INTENT = /(solution|quy trinh|huong dan|cach |lam sao|lam the nao|loi |ma loi|saha|cau lenh|truy van|sql|update |script|giao dich|hach toan|dien giai|khoan vay|but toan|tu choi|ngoai le|xu ly|khac phuc|\b[a-z]{2,6}\d{3,}\b)/;

  function relevantSolutions(q, limit) {
    const items = (global.DutySolution.getItems && global.DutySolution.getItems()) || [];
    const pq = plain(q);
    // Hỏi thuần về lịch trực (không có ý định tra solution) => không kèm solution nào
    if (wantsSchedule(q) && !SOLUTION_INTENT.test(pq)) return [];
    // Bỏ từ quá chung/quá ngắn, số thuần (ngày, năm), từ trong STOP
    const toks = Array.from(new Set(pq.split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !STOP.has(t) && !/^\d+$/.test(t))));
    if (!toks.length || !items.length) return [];
    const isCode = (t) => /[a-z]/.test(t) && /\d/.test(t) && t.length >= 5; // mã như LO000054, CTSF12345
    const scored = items.map((it, idx) => {
      let s = 0, hit = 0, codeHit = false;
      toks.forEach((t) => {
        const inTitle = it._title.includes(t), inBody = !inTitle && it._body.includes(t);
        if (inTitle) s += 3; else if (inBody) s += 1;
        if (inTitle || inBody) { hit++; if (isCode(t)) { codeHit = true; s += 5; } }
      });
      // Cụm từ nguyên văn khớp tiêu đề => rất liên quan
      if (pq.length >= 6 && it._title.includes(pq)) s += 20;
      return { it, s, idx, hit, codeHit };
    })
    // Ít nhất 2 từ khoá khác nhau cùng khớp (hoặc 1 mã cụ thể) và điểm tối thiểu — tránh khớp tình cờ 1 từ
    .filter((x) => x.s >= 4 && (x.hit >= 2 || x.codeHit || x.s >= 20));
    scored.sort((a, b) => b.s - a.s || a.idx - b.idx);
    return scored.slice(0, limit || 3).map((x) => x.it);
  }

  function solutionContext(list) {
    return list.map((it, i) => {
      const mau = it.mau.length > 900 ? it.mau.slice(0, 900) + "…(còn tiếp, xem link)" : it.mau;
      return "[" + (i + 1) + "] " + it.solution + "\nNội dung mẫu: " + mau + "\nLink/ghi chú: " + it.link;
    }).join("\n\n");
  }

  function buildSystem(question, sols) {
    const now = new Date();
    let s =
      "Bạn là trợ lý nội bộ của TRUNG TÂM HỖ TRỢ (SHB). Trả lời bằng tiếng Việt, ngắn gọn, rõ ràng, dùng gạch đầu dòng khi liệt kê các bước.\n" +
      "Bây giờ là " + DOW[now.getDay()] + ", " + fmtD(now) + ", " + p2(now.getHours()) + ":" + p2(now.getMinutes()) + ".\n" +
      "Quy tắc:\n" +
      "1) Câu hỏi về lịch trực: chỉ dựa vào mục LỊCH TRỰC bên dưới; nếu không có dữ liệu thì nói không có, tuyệt đối không bịa tên người hay ca trực.\n" +
      "2) Câu hỏi về quy trình/hướng dẫn: nếu có mục SOLUTION THAM KHẢO bên dưới VÀ thật sự liên quan thì dùng, nêu tên solution và link; nếu không liên quan thì bỏ qua hoàn toàn, không nhắc tới. Nếu không có tài liệu phù hợp thì trả lời theo hiểu biết chung.\n" +
      "3) Câu hỏi chung khác: trả lời bình thường theo hiểu biết của bạn.\n" +
      "4) Không yêu cầu hay tiết lộ mật khẩu, API key.\n";
    if (wantsSchedule(question)) {
      const sc = scheduleContext();
      s += "\n=== LỊCH TRỰC ===\n" + (sc || "(Chưa có dữ liệu lịch trực)") + "\n";
    }
    if (sols.length) s += "\n=== SOLUTION THAM KHẢO ===\n" + solutionContext(sols) + "\n";
    return s;
  }

  // ---------- Gọi Apps Script ----------
  async function ask(question) {
    // Mặc định dùng chung Apps Script GHI CHÚ (NOTES_SOURCE.APPSCRIPT_URL); có thể đè bằng AI_SOURCE.APPSCRIPT_URL.
    const sc = (cfg && cfg.AI_SOURCE) || {};
    const url = sc.APPSCRIPT_URL || (cfg && cfg.NOTES_SOURCE && cfg.NOTES_SOURCE.APPSCRIPT_URL) || "";
    if (!url) throw new Error("Chưa có URL Apps Script: điền NOTES_SOURCE.APPSCRIPT_URL (hoặc AI_SOURCE.APPSCRIPT_URL) trong config.js.");
    // Kho Solution chỉ dùng làm ngữ cảnh khi đã đăng nhập (khách chỉ hỏi lịch trực + câu hỏi chung)
    let sols = [];
    if (getUser()) {
      try { await global.DutySolution.ensureLoaded(cfg); } catch (e) { /* không có solution vẫn hỏi được */ }
      sols = relevantSolutions(question, 3);
    }
    const messages = [{ role: "system", content: buildSystem(question, sols) }]
      .concat(history.slice(-MAX_TURNS * 2))
      .concat([{ role: "user", content: question }]);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 60000);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "chat", user: getUser() || "", token: getToken() || "", messages }),
        signal: ctrl.signal
      });
      if (!res.ok) throw new Error("Không gọi được Apps Script AI (HTTP " + res.status + ")");
      const json = await res.json();
      if (json.error) {
        // Script Ghi chú bản cũ chưa biết action "chat" nên trả về lỗi quyền chỉnh sửa
        if (/Không có quyền chỉnh sửa|Hành động không hợp lệ/.test(json.error)) {
          throw new Error("Apps Script Ghi chú chưa được cập nhật bản mới có hỗ trợ hỏi đáp AI — hãy dán bản mới rồi Deploy → New version.");
        }
        throw new Error(json.error);
      }
      return { answer: json.answer, sols };
    } catch (err) {
      if (err && err.name === "AbortError") throw new Error("AI phản hồi quá lâu (60 giây) — thử lại sau.");
      if (err instanceof TypeError) {
        throw new Error("Không kết nối được tới Apps Script Ghi chú (Failed to fetch). Thường do: (1) chưa cấp quyền cho script bản mới — mở Apps Script, chạy hàm testGroqKey, bấm Cho phép, rồi Deploy → New version; (2) deployment chưa để 'Ai có quyền truy cập = Bất kỳ ai'; (3) mạng đang chặn script.google.com.");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  // ---------- Giao diện ----------
  function addBubble(role, html, extraClass) {
    const log = $("aiLog");
    const div = document.createElement("div");
    div.className = "ai-msg ai-" + role + (extraClass ? " " + extraClass : "");
    div.innerHTML = html;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    return div;
  }

  function welcome() {
    $("aiLog").innerHTML = "";
    addBubble("bot",
      "Bạn có thể hỏi tôi <strong>mọi thứ</strong> nhé! Ví dụ:" +
      '<div class="ai-chips">' +
      '<button type="button" class="ai-chip">Ai trực ngày mai?</button>' +
      '<button type="button" class="ai-chip" data-fill="Tra cứu solution trong kho: ">Tra cứu solution trong kho</button>' +
      '<button type="button" class="ai-chip" data-fill="Giúp tôi viết truy vấn SQL: ">Cần tôi giúp viết truy vấn SQL</button>' +
      "</div>");
  }

  async function send(text) {
    const q = String(text == null ? $("aiInput").value : text).trim();
    if (!q || busy) return;
    busy = true;
    $("aiSend").disabled = true;
    $("aiInput").value = "";
    addBubble("user", esc(q));
    const wait = addBubble("bot", "Đang suy nghĩ…", "ai-wait");
    try {
      const r = await ask(q);
      history.push({ role: "user", content: q }, { role: "assistant", content: r.answer });
      if (history.length > MAX_TURNS * 2) history = history.slice(-MAX_TURNS * 2);
      let html = fmtAnswer(r.answer);
      const links = r.sols.filter((s) => /^https?:\/\//i.test(s.link));
      if (r.sols.length) {
        html += '<div class="ai-src">Solution đã tham khảo: ' +
          r.sols.map((s) => /^https?:\/\//i.test(s.link)
            ? '<a href="' + esc(s.link.trim()) + '" target="_blank" rel="noopener noreferrer">' + esc(s.solution) + "</a>"
            : esc(s.solution)).join(" · ") + "</div>";
      }
      wait.className = "ai-msg ai-bot";
      wait.innerHTML = html;
    } catch (err) {
      wait.className = "ai-msg ai-bot ai-err";
      wait.innerHTML = "✖ " + esc(err.message || String(err));
    } finally {
      busy = false;
      $("aiSend").disabled = false;
      $("aiLog").scrollTop = $("aiLog").scrollHeight;
      $("aiInput").focus();
    }
  }

  function hideTeaser() { const t = $("aiTeaser"); if (t) t.style.display = "none"; }
  function setOpen(open) {
    $("aiWidget").style.display = open ? "flex" : "none";
    $("aiFab").style.display = open || !visible ? "none" : "";
    if (open) { hideTeaser(); $("aiLog").scrollTop = $("aiLog").scrollHeight; $("aiInput").focus(); }
  }

  // Gợi ý nổi "Hỏi trợ lý AI" — hiện 1 lần mỗi phiên, tự tắt sau vài giây.
  function showTeaserOnce() {
    try { if (sessionStorage.getItem("aiTeaserShown")) return; sessionStorage.setItem("aiTeaserShown", "1"); } catch (e) {}
    setTimeout(() => {
      if (!visible || $("aiWidget").style.display !== "none") return;
      $("aiTeaser").style.display = "";
      setTimeout(hideTeaser, 9000);
    }, 1500);
  }

  // Trợ lý AI hiện cho cả khách; chỉ ẩn khi tắt trong config hoặc admin chặn tài khoản đang đăng nhập.
  let visible = false;
  function setVisible(v) {
    const was = visible;
    visible = !!v;
    if (!visible) {
      if (wired) { history = []; welcome(); }
      $("aiWidget").style.display = "none";
      $("aiFab").style.display = "none";
      hideTeaser();
    } else {
      if (wired && !history.length) welcome(); // đổi chào theo trạng thái đăng nhập
      if ($("aiWidget").style.display === "none") $("aiFab").style.display = "";
      if (!was) showTeaserOnce();
    }
  }

  function wire(config) {
    cfg = config;
    if (wired) return;
    wired = true;
    $("aiFab").addEventListener("click", () => setOpen(true));
    $("aiTeaser").addEventListener("click", () => setOpen(true));
    $("aiMin").addEventListener("click", () => setOpen(false));
    $("aiSend").addEventListener("click", () => send());
    $("aiInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
    });
    $("aiClear").addEventListener("click", () => { history = []; welcome(); });
    $("aiLog").addEventListener("click", (e) => {
      const c = e.target.closest(".ai-chip");
      if (!c) return;
      const fill = c.getAttribute("data-fill");
      if (fill) { // gợi ý cần người dùng nhập thêm: điền sẵn vào ô nhập để gõ tiếp
        const inp = $("aiInput");
        inp.value = fill;
        inp.focus();
        inp.setSelectionRange(fill.length, fill.length);
      } else send(c.textContent);
    });
    welcome();
  }

  function configure(opts) {
    if (opts.getRows) getRows = opts.getRows;
    if (opts.getUser) getUser = opts.getUser;
    if (opts.getToken) getToken = opts.getToken;
  }

  global.DutyAI = { wire, configure, setVisible, _buildSystem: buildSystem, _scheduleContext: scheduleContext, _relevant: relevantSolutions };
})(window);
