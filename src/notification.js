// ============================================================
// notification.js — Xác định ai đang trực / ca tiếp theo
// Tự nhận diện giờ bắt đầu/kết thúc từ chính tên "Loại ca"
// (vd: "...(17h – 24h)..." hoặc "...(8h00 - 17h00)...")
// ============================================================
(function (global) {
  "use strict";

  const TIME_RANGE_RE = /(\d{1,2})[h:](\d{2})?\s*[-–]\s*(\d{1,2})[h:](\d{2})?/;

  function pad(n) { return String(n).padStart(2, "0"); }

  function parseTimeWindowFromLabel(label) {
    if (!label) return null;
    const m = String(label).match(TIME_RANGE_RE);
    if (!m) return null;
    let h1 = parseInt(m[1], 10);
    let mi1 = m[2] ? parseInt(m[2], 10) : 0;
    let h2 = parseInt(m[3], 10);
    let mi2 = m[4] ? parseInt(m[4], 10) : 0;
    if (isNaN(h1) || isNaN(h2)) return null;
    if (h1 > 24 || h2 > 24) return null;
    if (h2 === 24) h2 = 0; // 24h = 00h hôm sau
    return { start: pad(h1 % 24) + ":" + pad(mi1), end: pad(h2 % 24) + ":" + pad(mi2) };
  }

  function findOverride(label, overrides) {
    if (!overrides || !label) return null;
    const key = Object.keys(overrides).find((k) => label.includes(k));
    return key ? overrides[key] : null;
  }

  function timeStrToMinutes(t) {
    const [h, m] = String(t).split(":").map((x) => parseInt(x, 10));
    return h * 60 + (m || 0);
  }

  function buildWindow(dateObj, startStr, endStr) {
    const startMin = timeStrToMinutes(startStr);
    const endMin = timeStrToMinutes(endStr);
    const start = new Date(dateObj);
    start.setHours(0, 0, 0, 0);
    start.setMinutes(startMin);

    const end = new Date(dateObj);
    end.setHours(0, 0, 0, 0);
    if (endMin <= startMin) {
      end.setDate(end.getDate() + 1); // qua đêm
    }
    end.setMinutes(endMin);
    return { start, end };
  }

  function resolveShiftWindow(row, overrides) {
    const manual = findOverride(row.shiftType, overrides);
    const parsed = manual || parseTimeWindowFromLabel(row.shiftType);
    if (!parsed) return null;
    return buildWindow(row.date, parsed.start, parsed.end);
  }

  /**
   * Trả về { current: [rows đang trực], next: { row, start, end } | null,
   *          unresolvedToday: [rows hôm nay không xác định được giờ] }
   */
  function computeNowAndNext(rows, overrides, now) {
    now = now || new Date();

    const windows = rows
      .map((r) => {
        const w = resolveShiftWindow(r, overrides);
        return w ? { row: r, start: w.start, end: w.end } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.start - b.start);

    const current = windows.filter((w) => now >= w.start && now < w.end).map((w) => w.row);
    const upcoming = windows.filter((w) => w.start > now);
    const next = upcoming.length ? upcoming[0] : null;

    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const unresolvedToday = rows.filter((r) => {
      const d = new Date(r.date);
      d.setHours(0, 0, 0, 0);
      return d.getTime() === today.getTime() && !resolveShiftWindow(r, overrides);
    });

    return {
      current,
      next: next ? { row: next.row, start: next.start, end: next.end } : null,
      unresolvedToday
    };
  }

  global.DutyNotification = { computeNowAndNext, parseTimeWindowFromLabel, resolveShiftWindow };
})(window);
