// ============================================================
// CẤU HÌNH NGUỒN DỮ LIỆU GOOGLE SHEETS — LỊCH TRỰC
// ============================================================
// Sửa các giá trị bên dưới để kết nối website với Google Sheets
// thật của bạn. Xem hướng dẫn chi tiết trong README.md.
//
// Mỗi NGÀY có thể có NHIỀU người trực, mỗi người ứng với 1 LOẠI CA
// (ví dụ: "TTHT – Trực 247 Online (17h – 24h) NB 4h"). Dữ liệu cần ở
// dạng "phẳng" — mỗi dòng là 1 người trực 1 ca, gồm 4 cột:
//
//   Date | Name | Amount | ShiftType
//   (Ngày trực | Tên | Số tiền | Loại ca)
//
// LƯU Ý BẢO MẬT:
//   - KHÔNG commit API Key thật lên nơi công khai (GitHub public...).
//   - Cách an toàn nhất (khuyến nghị) là dùng MODE = "csv" hoặc
//     MODE = "appscript": không cần API Key nào trong code frontend.
//   - MODE = "api" cần Google Sheets API Key, chỉ nên dùng khi chạy
//     local và đã giới hạn (restrict) API Key theo HTTP referrer.
// ============================================================

window.DUTY_CONFIG = {
  // Chế độ lấy dữ liệu:
  //   "demo"      -> dùng dữ liệu mẫu có sẵn (mặc định khi chưa cấu hình)
  //   "csv"        -> đọc Google Sheet đã "Publish to web" dạng CSV (khuyến nghị)
  //   "appscript"  -> gọi Google Apps Script Web App trả về JSON (khuyến nghị —
  //                   có thể đọc trực tiếp layout nhiều khối/nhiều tuần như
  //                   file hiện tại của bạn, xem mẫu script trong README.md)
  //   "api"        -> gọi trực tiếp Google Sheets API v4 bằng API Key
  MODE: "appscript",

  // Dùng khi MODE = "csv"
  // Link CSV lấy từ: File > Share > Publish to web > chọn tab dữ liệu > CSV
  CSV_URL: "",

  // Dùng khi MODE = "appscript"
  // Link Web App sau khi Deploy Google Apps Script (xem README.md)
  APPSCRIPT_URL: "https://script.google.com/macros/s/AKfycbzlI5NvqDScFif56fus3edchBT_IKPjorYZh8DZXUqCMet5vQMnbwYS6XpcxQGUORrv/exec",

  // Dùng khi MODE = "api"
  SHEET_ID: "",
  SHEET_NAME: "Sheet1",
  API_KEY: "",

  // Tên hiển thị ở header
  ORG_NAME: "TRUNG TÂM HỖ TRỢ",

  // Tự động đồng bộ lại sau mỗi X phút (1 - 5 phút)
  SYNC_INTERVAL_MINUTES: 2,

  // Hệ thống tự nhận diện giờ bắt đầu/kết thúc ca trực từ chính tên
  // "Loại ca" (ví dụ tự đọc được "17h – 24h", "8h00 - 17h00"...) để tính
  // "đang trực" / "ca tiếp theo". Nếu một Loại ca nào đó không tự nhận
  // diện đúng giờ, có thể khai báo đè (override) thủ công ở đây — chỉ
  // cần MỘT PHẦN tên loại ca trùng khớp (substring) là áp dụng được:
  SHIFT_TIME_OVERRIDES: {
    // "TTHT – Trực 247 Online": { start: "17:00", end: "24:00" },
    // "Trực cuối ngày Onsite": { start: "17:00", end: "19:30" }
  },

  // ĐĂNG NHẬP & PHÂN QUYỀN: không còn khai báo ở đây. Danh sách tài khoản,
  // mật khẩu (đã băm) và quyền (Tổng hợp theo người / Xuất Excel / Tìm kiếm / Xem tiền /
  // Solution / Hỏi đáp AI) nằm trong sheet "username" của file Google Sheet
  // Ghi chú và được quản lý bằng nút "⚙ Quản trị" (chỉ admin cuongnt10).
  // Đăng nhập dùng URL Apps Script Ghi chú: NOTES_SOURCE.APPSCRIPT_URL bên dưới.

  // ==========================================================
  // NGUỒN DỮ LIỆU PHỤ (lịch trực của đơn vị/bộ phận khác) — hiển thị
  // thành 1 khối riêng ở ĐẦU mục "Thông báo lịch trực", chỉ hiện
  // NGƯỜI TRỰC HÔM NAY, lọc theo đúng các "Công việc" khai báo bên
  // dưới. Xem hướng dẫn lấy APPSCRIPT_URL ở README.md mục 9.
  // ==========================================================
  SECONDARY_SOURCE: {
    ENABLED: true, // đổi thành true sau khi đã điền APPSCRIPT_URL bên dưới

    // "appscript" (khuyến nghị) hoặc "csv"
    MODE: "appscript",

    // Link Web App sau khi Deploy Apps Script gắn với Google Sheet phụ
    // (sheet có các cột: Ngày, Ca trực, Điện thoại, Họ và tên, Công việc...)
    APPSCRIPT_URL: "https://script.google.com/macros/s/AKfycbzfgrNiXPJuuxVywt6ahumkXNPF6xt0IEtxSFXCXXe-BeBm2sMhFar6xQFibPfil_k7/exec",

    // Dùng khi MODE = "csv" (Publish to web dạng CSV)
    CSV_URL: "",

    // Tiêu đề hiển thị cho khối này
    TITLE: "Trực hỗ trợ khác hôm nay",

    // CHỈ lấy các dòng có cột "Công việc" khớp đúng (không phân biệt
    // hoa/thường) với 1 trong các giá trị sau — các "Công việc" khác
    // trong sheet (ví dụ "Hỗ trợ cuối ngày", "Giám sát An ninh mạng"...)
    // sẽ bị bỏ qua, không hiển thị:
    JOB_FILTERS: ["Vận hành & hỗ trợ L2 Saha APP", "EOD"]
  },

  // ==========================================================
  // GHI CHÚ CHUNG — hiển thị trong khối "Ghi chú" của mục "Thông báo
  // lịch trực". Mọi người xem được, nhưng CHỈ tài khoản EDITOR_USERNAME
  // (phải đang đăng nhập) mới thấy nút "✎ Sửa"
  // và lưu được nội dung mới cho mọi người cùng xem.
  // ==========================================================
  NOTES_SOURCE: {
    ENABLED: true,
    APPSCRIPT_URL: "https://script.google.com/macros/s/AKfycbx5HCprjgXN2SuMB5icGiCfzRWU2ResIAaX8tsw7XkvRGT3mGlot5UFVmRpbc4Frfma/exec",
    EDITOR_USERNAME: "cuongnt10"
  },

  // ==========================================================
  // TRA CỨU SOLUTION — nút "📚 Solution" ở đầu trang mở màn hình tra cứu.
  // Dữ liệu lấy từ Google Sheet (cột: solution | mau | link) qua Apps Script
  // riêng (file SolutionAppsScript.gs.txt). Triển khai xong dán URL /exec
  // vào APPSCRIPT_URL bên dưới.
  //   REQUIRE_LOGIN: true  => chỉ người đã đăng nhập mới thấy nút Solution.
  // ==========================================================
  SOLUTION_SOURCE: {
    ENABLED: true,
    APPSCRIPT_URL: "https://script.google.com/macros/s/AKfycbxC5FtQcCq7xcOhGot7AT6FYC8OVRP_DnZeM7mFui_T0WkgfparFyRTYycQqYcNo73F/exec",
    REQUIRE_LOGIN: true
  },

  // ==========================================================
  // HỎI ĐÁP AI (Groq) — tab "🤖 Hỏi đáp AI" trong màn hình Solution.
  // Dùng CHUNG Apps Script Ghi chú (NOTES_SOURCE.APPSCRIPT_URL ở trên): API key
  // Groq KHÔNG đặt ở đây mà nằm trong Script properties (GROQ_API_KEY) của
  // Apps Script Ghi chú; mỗi lượt hỏi/đáp được ghi vào sheet "chatlog".
  // APPSCRIPT_URL để trống = dùng URL của NOTES_SOURCE.
  // ==========================================================
  AI_SOURCE: {
    ENABLED: true,
    APPSCRIPT_URL: ""
  },

  // ==========================================================
  // ĐỔI LỊCH TRỰC — 2 mức quyền:
  //   - EDITOR_USERNAME (cuongnt10): sửa trực tiếp 1 ô, đổi tên giữa 2
  //     ngày NGAY LẬP TỨC (ghi thẳng vào Google Sheet), và DUYỆT/TỪ CHỐI
  //     các yêu cầu đổi lịch mà người khác gửi.
  //   - BẤT KỲ tài khoản nào khác (đã đăng nhập):
  //     CHỈ được kéo-thả để GỬI YÊU CẦU đổi ngày trực — không ghi gì vào
  //     Sheet ngay, phải chờ EDITOR_USERNAME duyệt mới có hiệu lực, và
  //     không có quyền nào khác (không sửa trực tiếp, không duyệt).
  // Yêu cầu Apps Script của nguồn chính (APPSCRIPT_URL ở đầu file config
  // này) phải có thêm doPost xử lý editRow/swapNames/requestSwap/
  // listPending/myRequests/approveRequest/rejectRequest — xem README.md
  // mục 12 và 13.
  // ==========================================================
  EDIT_SOURCE: {
    ENABLED: true,
    EDITOR_USERNAME: "cuongnt10"
  }
};
