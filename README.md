# LỊCH TRỰC — Website quản lý & thông báo lịch trực (chạy local)

Website tĩnh (HTML/CSS/JS thuần, không framework, không build step), được
thiết kế riêng cho **lịch trực theo tháng** dạng "mỗi ngày có nhiều người,
mỗi người một loại ca" — đúng với cách bạn đang quản lý hiện tại, có:

- Lịch dạng **lưới theo tháng** (giống file Excel/Sheets bạn đang dùng),
  mỗi ngày hiển thị tên người trực kèm **màu theo Loại ca**, bấm vào ngày
  để xem đầy đủ danh sách + số tiền.
- **Chú giải màu Loại ca** để tra cứu nhanh ca nào là ca nào.
- Banner "**đang trực / ca tiếp theo**" — tự nhận diện giờ bắt đầu/kết thúc
  ngay trong tên Loại ca (ví dụ tự hiểu `"(17h – 24h)"`).
- **Tìm kiếm** theo tên / ngày / loại ca.
- **Tổng hợp theo người** trong tháng đang xem (số ca trực + tổng tiền).

```
duty-schedule/
├── index.html          # Trang chính
├── config.js           # Cấu hình kết nối Google Sheets (SỬA FILE NÀY)
├── README.md
└── src/
    ├── style.css        # Giao diện (Minimalist Dashboard)
    ├── sheets.js         # Lấy & chuẩn hoá dữ liệu từ Google Sheets
    ├── calendar.js       # Render lịch tháng / tuần, tag màu loại ca
    ├── notification.js   # Tính "ai đang trực" / "ca tiếp theo"
    └── main.js            # Khởi tạo & gắn kết toàn bộ ứng dụng
```

## 1. Chạy website ở local

Không bắt buộc cài gì, nhưng **nên chạy qua một local server nhỏ** thay vì mở
trực tiếp file `index.html` bằng `file://`, để tránh một số trình duyệt chặn
`fetch()` dữ liệu từ Google Sheets.

```bash
# Cách 1: Python (đã có sẵn trên hầu hết máy)
python3 -m http.server 8080

# Cách 2: Node.js
npx serve .
```

Mở trình duyệt vào `http://localhost:8080`. Nếu chưa cấu hình gì, website
chạy ở **chế độ demo** với dữ liệu mẫu (có banner vàng cảnh báo rõ).

## 1b. Đưa lên mạng LAN nội bộ để nhiều người cùng xem

Để đồng nghiệp trong cùng văn phòng/mạng Wifi mở được bằng 1 link, chọn **1
máy tính luôn bật** (máy đó không cần là máy mạnh, chỉ cần luôn mở), copy cả
thư mục `duty-schedule` vào máy đó, rồi:

**Cách khuyến nghị — chia sẻ thư mục qua mạng (không cần chạy server, không
cần mở cổng):**

1. Chuột phải vào thư mục `duty-schedule` → **Properties → tab Sharing →
   Share...** (hoặc **Give access to → Specific people...**) → thêm
   người/nhóm cần xem (hoặc "Everyone" nếu máy cùng mạng nội bộ công ty).
2. Tìm IP LAN của máy đó: Windows gõ `ipconfig` (dòng "IPv4 Address"),
   macOS/Linux gõ `ifconfig` hoặc `ip addr`.
3. Người khác cùng mạng mở **File Explorer**, gõ `\\<IP-máy-bạn>\duty-schedule`,
   bấm đúp `index.html` để mở (hoặc gõ thẳng `file://<IP-máy-bạn>/duty-schedule/index.html`
   vào thanh địa chỉ Chrome/Edge).

**Cách khác — chạy qua 1 local server nhỏ (nếu máy có sẵn Python/Node và
được phép dùng):**

1. Mở Terminal/Command Prompt, cd vào thư mục `duty-schedule`, chạy:
   ```
   python3 -m http.server 8080 --bind 0.0.0.0
   ```
   (thêm `--bind 0.0.0.0` để máy khác trong LAN truy cập được, không chỉ
   riêng máy này). Cửa sổ này phải để **mở suốt** thời gian mọi người cần
   truy cập.
2. Mở Firewall cho cổng 8080 nếu cần (Windows: Windows Defender Firewall >
   Advanced settings > Inbound Rules > New Rule > Port > TCP 8080 > Allow).
3. Từ máy khác cùng mạng, mở trình duyệt vào:
   `http://<IP-máy-chủ>:8080/index.html`.

Lưu ý: đây chỉ là cách phục vụ file HTML/JS/CSS trong LAN — dữ liệu lịch
trực vẫn được tải từ Google Sheets qua Internet, nên **mỗi máy truy cập vẫn
cần kết nối Internet** để đồng bộ được dữ liệu thật.

## 2. Mô hình dữ liệu (mỗi dòng = 1 người trực 1 ca)

Để website đọc được, dữ liệu cần ở dạng **phẳng** (flat), mỗi dòng gồm:

| Ngày trực (Date) | Tên (Name)    | Số tiền (Amount) | Loại ca (ShiftType)                           |
|-------------------|---------------|-------------------|------------------------------------------------|
| 12/12/2026        | Nguyễn Thị Trang | 450000         | TTHT – Trực 247 Online (17h – 24h) NB 4h       |
| 12/12/2026        | Phạm Văn Thanh   | 350000         | TTHT – Trực cuối ngày Onsite (17h – 19h30)     |

- `Date` theo định dạng `DD/MM/YYYY`.
- `Amount`: số tiền, chỉ cần ghi số (có thể có dấu phẩy ngăn cách).
- `ShiftType`: tên loại ca — **nên giữ nguyên khung giờ trong ngoặc**
  (ví dụ `"(17h – 24h)"`, `"(8h00 - 17h00)"`) vì hệ thống dựa vào đó để tự
  tính "đang trực / ca tiếp theo". Mỗi loại ca khác nhau sẽ tự được gán
  một màu riêng và hiện trong phần "Chú giải loại ca".
- Cột **"Ghi chú" (không bắt buộc)** — thêm được 1 cột thứ 5 ngay sau
  "Loại ca" để đánh dấu người trực **THVP** (hỗ trợ văn phòng) trong các
  ngày mà loại ca của họ giống hệt mọi người khác cùng ngày (nên không có
  cách nào tự phân biệt bằng chữ). Chỉ cần gõ **"THVP"** vào ô Ghi chú của
  đúng dòng người đó, các dòng còn lại để trống. Người được đánh dấu sẽ
  tự động: (1) hiện thêm nhãn nhỏ màu đỏ "THVP" cạnh "Onsite", và (2) được
  xếp xuống vị trí **áp chót** trong danh sách của ngày đó (ngay trên ca
  trực qua đêm/Online, dưới tất cả người Onsite khác) — xem chi tiết cách
  khai báo trong Apps Script ở mục Cách A bên dưới.

File hiện tại của bạn trình bày theo **nhiều khối cột cạnh nhau** (mỗi khối
là một tuần, cột ngày dùng merged-cell cho nhiều người cùng ngày) — bạn
**không cần đổi cách trình bày quen thuộc đó**. Chọn 1 trong 2 cách bên dưới
để website đọc đúng dữ liệu từ đúng layout này mỗi khi bạn cập nhật tháng mới.

---

### Cách A — Google Apps Script Web App (khuyến nghị — đọc đúng layout nhiều khối hiện tại)

Cách này viết sẵn để đọc **đúng cấu trúc nhiều khối cột + merged-cell theo
ngày** như file của bạn, không cần bạn phải làm lại sheet.

1. Trong Google Sheet: **Extensions → Apps Script**.
2. Dán đoạn code sau (đổi `"TÊN_TAB"` thành đúng tên tab/sheet đang chứa
   lịch trực tháng hiện tại):

```javascript
function doGet() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("TÊN_TAB");
  const data = sheet.getDataRange().getValues();

  // Dòng tiêu đề (chứa các chữ "Ngày trực", "Tên", "Số tiền", "Loại ca")
  const headerRowIndex = 0; // đổi thành số dòng tiêu đề - 1 nếu không phải dòng đầu
  const header = data[headerRowIndex];

  // Tự tìm mọi khối cột bắt đầu bằng tiêu đề "Ngày trực"
  // (file của bạn có nhiều khối như vậy cạnh nhau, mỗi khối ứng 1 tuần)
  const blockStarts = [];
  header.forEach((cell, colIdx) => {
    if (String(cell).trim().toLowerCase() === "ngày trực") blockStarts.push(colIdx);
  });

  const result = [];
  blockStarts.forEach(function (startCol) {
    let lastDate = null; // forward-fill cho ô ngày bị merge/để trống
    for (let r = headerRowIndex + 1; r < data.length; r++) {
      const dateCell = data[r][startCol];
      const nameCell = data[r][startCol + 1];
      const amountCell = data[r][startCol + 2];
      const shiftCell = data[r][startCol + 3];

      if (dateCell instanceof Date) {
        lastDate = Utilities.formatDate(dateCell, Session.getScriptTimeZone(), "dd/MM/yyyy");
      } else if (typeof dateCell === "string" && dateCell.trim() !== "") {
        lastDate = dateCell.trim();
      }

      if (!nameCell || String(nameCell).trim() === "") continue; // dòng trống
      if (!lastDate) continue;

      // Cột thứ 5 (ngay sau "Loại ca") — KHÔNG BẮT BUỘC, chỉ dùng khi bạn
      // cần đánh dấu người trực THVP (xem mục 2). Nếu khối cột của bạn
      // không có cột này, noteCell sẽ luôn rỗng — không ảnh hưởng gì.
      const noteCell = data[r][startCol + 4];

      result.push({
        Date: lastDate,
        Name: String(nameCell).trim(),
        Amount: amountCell,
        ShiftType: shiftCell ? String(shiftCell).trim() : "",
        Note: noteCell ? String(noteCell).trim() : ""
      });
    }
  });

  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}
```

> Script tự tìm mọi cột có tiêu đề đúng chữ **"Ngày trực"** trong dòng tiêu đề,
> và giả định 3 cột ngay sau đó lần lượt là **Tên, Số tiền, Loại ca** — đúng
> thứ tự hiện có trong file của bạn. Nếu dòng tiêu đề không phải dòng đầu
> tiên của sheet, đổi `headerRowIndex` cho đúng (0 = dòng 1, 1 = dòng 2, ...).
>
> **Để đánh dấu người trực THVP**: thêm 1 cột tiêu đề bất kỳ (ví dụ "Ghi
> chú") ngay sau cột "Loại ca" trong mỗi khối tuần, chỉ gõ chữ **"THVP"**
> vào đúng ô của người đó mỗi ngày, để trống các ô còn lại. Script ở trên
> đã tự đọc cột này (`startCol + 4`) — không cần sửa gì thêm, chỉ cần
> redeploy lại (**Deploy → Manage deployments → Edit → New version**).

3. **Deploy → New deployment → Web app**.
   - Execute as: *Me*
   - Who has access: *Anyone* (hoặc *Anyone within [tổ chức]* nếu dùng Google Workspace nội bộ)
4. Copy URL Web App được cấp, dán vào `config.js`:

```js
window.DUTY_CONFIG = {
  MODE: "appscript",
  APPSCRIPT_URL: "https://script.google.com/macros/s/XXXXXXXX/exec",
  ...
};
```

**Mỗi tháng đổi lịch:** chỉ cần sửa `TÊN_TAB` trong script (hoặc tạo tab mới
mỗi tháng và cập nhật lại tên tab đó trong script) — không cần sửa gì ở
website hay `config.js`.

---

### Cách B — Publish to web dạng CSV (đơn giản nhất, nhưng cần 1 tab dữ liệu "phẳng" riêng)

Nếu không muốn dùng Apps Script, tạo thêm **1 tab phụ** trong cùng Google
Sheet, chỉ với 4 cột theo đúng mô hình phẳng ở Mục 2 (có thể dùng công thức
`=QUERY` hoặc copy/paste từ các khối hiện tại mỗi khi đổi lịch tháng mới).
Sau đó:

1. **File → Share → Publish to web**, chọn đúng tab phẳng này, định dạng
   **Comma-separated values (.csv)**.
2. Copy link được cấp, dán vào `config.js`:

```js
window.DUTY_CONFIG = {
  MODE: "csv",
  CSV_URL: "https://docs.google.com/spreadsheets/d/e/XXXXXXXX/pub?output=csv",
  ...
};
```

---

### Cách C — Google Sheets API trực tiếp (dùng API Key — chỉ nên dùng khi chạy local)

1. Tạo API Key tại [Google Cloud Console](https://console.cloud.google.com/apis/credentials),
   bật **Google Sheets API**, và **giới hạn (restrict) API Key** theo HTTP
   referrer (ví dụ `localhost/*`).
2. Cập nhật `config.js`:

```js
window.DUTY_CONFIG = {
  MODE: "api",
  SHEET_ID: "ID_CUA_GOOGLE_SHEET",
  SHEET_NAME: "TÊN_TAB_PHẲNG",
  API_KEY: "API_KEY_CUA_BAN",
  ...
};
```

> ⚠️ Cách này nhúng API Key vào mã nguồn frontend — chỉ dùng khi chạy thuần
> local/nội bộ và đã giới hạn API Key.

---

## 3. Các tuỳ chọn khác trong `config.js`

```js
window.DUTY_CONFIG = {
  MODE: "appscript",
  ORG_NAME: "Phòng Vận Hành",      // Tên hiển thị ở header
  SYNC_INTERVAL_MINUTES: 2,        // Tự động đồng bộ lại mỗi 1–5 phút
  SHIFT_TIME_OVERRIDES: {
    // Chỉ cần khai báo nếu hệ thống tự đọc SAI giờ từ tên loại ca.
    // Key chỉ cần là MỘT PHẦN tên loại ca (so khớp substring):
    "Trực 247 Online": { start: "17:00", end: "24:00" }
  }
};
```

## 4. Hành vi khi mất kết nối Google Sheets

- Nếu `fetch` thất bại (mất mạng, sai cấu hình, Sheet bị đổi quyền truy cập…),
  website **không** tự động hiển thị dữ liệu demo/giả. Thay vào đó sẽ hiện
  banner lỗi màu đỏ và giữ nguyên dữ liệu thật gần nhất đã tải thành công.
- Chế độ demo **chỉ** được dùng khi `MODE: "demo"` (mặc định khi chưa chỉnh
  `config.js`), luôn có banner vàng cảnh báo rõ ràng.

## 5. Tính năng chính

- **Lịch theo tháng** (chế độ mặc định, đúng với cách bạn quản lý): mỗi ô
  ngày liệt kê tên người trực kèm chấm màu theo loại ca; bấm vào ngày để
  xem bảng đầy đủ (tên, loại ca, số tiền).
- **Chú giải loại ca**: liệt kê mọi loại ca đang có trong dữ liệu kèm màu
  tương ứng, để tra cứu ý nghĩa màu nhanh.
- **Thông báo "đang trực / ca tiếp theo"**: tự đọc khung giờ trong tên loại
  ca để xác định; nếu không tự đọc được, báo rõ ở mục "Ghi chú" thay vì đoán
  sai.
- **Lịch trực hôm nay** dạng card, kèm loại ca và số tiền.
- **Tìm kiếm** theo tên / ngày / loại ca.
- **Tổng hợp theo người** trong tháng đang xem: số ca trực + tổng tiền, hữu
  ích để đối chiếu công/lương cuối tháng. **Chỉ hiện sau khi đăng nhập** (xem
  mục 6).
- Nút đồng bộ thủ công + tự động đồng bộ theo chu kỳ cấu hình, nút in lịch,
  responsive cho điện thoại.

## 6. Đăng nhập để xem "Tổng hợp theo người" và "Xuất Excel"

Hai mục **"Tổng hợp theo người"** và **"Xuất Excel"** liên quan đến số tiền /
lương nên mặc định **ẨN**, chỉ hiện sau khi đăng nhập đúng tài khoản. Bấm nút
**"🔒 Đăng nhập"** ở góc trên bên phải, nhập 1 trong các tài khoản cấu hình
sẵn trong `config.js` (mục `AUTH_USERS`):

```
Tài khoản: cuongnt10   — Mật khẩu: 1
Tài khoản: nhandt5     — Mật khẩu: 1
```

- Đổi mật khẩu hoặc thêm/bớt tài khoản bằng cách sửa object `AUTH_USERS`
  trong `config.js`.
- Trạng thái đăng nhập được lưu theo **phiên trình duyệt** (sessionStorage) —
  đóng tab/đóng trình duyệt sẽ phải đăng nhập lại. Bấm nút (lúc này hiển thị
  "🔓 Đăng xuất...") để đăng xuất bất cứ lúc nào.
- Đây là lớp kiểm soát hiển thị đơn giản ở phía trình duyệt (phù hợp dùng nội
  bộ, chạy local), **không phải** cơ chế bảo mật máy chủ — ai có quyền sửa
  file cũng xem được mật khẩu trong `config.js`.

## 7. Xuất Excel theo khoảng ngày

Mục **"Xuất Excel"** (chỉ hiện sau khi đăng nhập, xem mục 6) cho xuất **1 file
`.xlsx` duy nhất** theo khoảng **Từ ngày – Đến ngày** bất kỳ, gồm **2 bảng
(2 sheet)**:

**Sheet "Tong hop"** — gom theo từng người, dùng để đối chiếu lương:

```
Tên | Ngày | Mã nhân viên | Số tiền | Ca trực | Tổng tiền
```

- Dữ liệu được gom theo từng người (sắp xếp tên A-Z), mỗi người các ca sắp
  xếp theo ngày tăng dần.
- **Tổng tiền** chỉ hiện ở dòng đầu tiên của mỗi người — là tổng số tiền của
  người đó cộng dồn trong toàn bộ khoảng ngày đã chọn.
- **Mã nhân viên** lấy từ bảng tra cứu `src/staff.js` (tạo sẵn từ file
  `TBL_UMS_STAFF_INFO.xlsx` bạn cung cấp — tên khớp chính xác (có dấu, đúng
  chính tả) với tên trong Google Sheet thì mới tự tìm ra mã). Nếu khi xuất
  thấy cảnh báo "Không tìm thấy Mã nhân viên cho: ...", nghĩa là tên đó chưa
  có trong bảng — mở `src/staff.js`, thêm 1 dòng theo đúng mẫu:

  ```js
  "Tên đầy đủ đúng như trong Sheet": "Mã nhân viên",
  ```

**Sheet "Chi tiet"** — liệt kê từng dòng theo ngày tăng dần, đúng định dạng
dữ liệu gốc trên Google Sheet:

```
Ngày trực | Họ tên | Số tiền | Loại ca
```

Cả 2 bảng nằm trong **cùng 1 file** `.xlsx` (2 tab/sheet khác nhau), việc
xuất file chạy hoàn toàn trong trình duyệt (dùng thư viện
[SheetJS](https://sheetjs.com) đã đóng gói sẵn ở `vendor/xlsx.full.min.js`),
không gửi dữ liệu lên server nào khác.

## 9. Hiển thị lịch trực của đơn vị khác (nguồn phụ) ở đầu trang

Mục này cho hiển thị thêm 1 khối **"Trực hỗ trợ khác hôm nay"** ngay đầu phần
**"Thông báo lịch trực"**, lấy dữ liệu từ 1 Google Sheet KHÁC (ví dụ sheet
phân ca trực của một đơn vị/bộ phận khác), chỉ hiện **người trực hôm nay**
và chỉ lọc theo đúng các giá trị cột **"Công việc"** bạn khai báo (ví dụ chỉ
lấy "Vận hành & hỗ trợ L2 Saha APP" và "EOD", bỏ qua mọi công việc khác
trong sheet).

Sheet nguồn cần có tối thiểu các cột (không quan trọng thứ tự, có cột ẩn hay
cột khác xen giữa cũng không sao — hệ thống tự dò theo TÊN cột):

```
Ngày | Ca trực | Điện thoại | Họ và tên | Công việc
```

### 9.1. Cách lấy dữ liệu — Apps Script (khuyến nghị)

1. Mở chính Google Sheet nguồn phụ đó → menu **Extensions → Apps Script**.
2. Xoá nội dung mặc định trong `Code.gs`, dán đoạn code sau:

   ```javascript
   function doGet(e) {
     var ss = SpreadsheetApp.getActiveSpreadsheet();
     var tz = ss.getSpreadsheetTimeZone();
     var sheets = ss.getSheets();
     var allRows = [];
     var debugInfo = [];

     // Tên cột chấp nhận (không phân biệt hoa/thường, đã trim khoảng trắng)
     var ALIASES = {
       date: ["ngày", "ngày trực", "date"],
       name: ["họ và tên", "họ tên", "tên", "name"],
       shiftType: ["ca trực", "ca", "shifttype"],
       phone: ["điện thoại", "số điện thoại", "sđt", "phone"],
       job: ["công việc", "job"]
     };

     function matchCol(headerCell) {
       var cell = String(headerCell || "").trim().toLowerCase();
       for (var key in ALIASES) {
         if (ALIASES[key].indexOf(cell) !== -1) return key;
       }
       return null;
     }

     sheets.forEach(function (sheet) {
       var data = sheet.getDataRange().getValues();
       var headerRowIndex = -1;
       var colMap = {};

       for (var r = 0; r < Math.min(10, data.length); r++) {
         var found = {};
         for (var c = 0; c < data[r].length; c++) {
           var key = matchCol(data[r][c]);
           if (key) found[key] = c;
         }
         if (found.date !== undefined && found.name !== undefined) {
           headerRowIndex = r;
           colMap = found;
           break;
         }
       }

       if (headerRowIndex === -1) {
         debugInfo.push({ sheet: sheet.getName(), headerRowIndex: -1 });
         return;
       }

       for (var i = headerRowIndex + 1; i < data.length; i++) {
         var row = data[i];
         var dateVal = row[colMap.date];
         var nameVal = colMap.name !== undefined ? row[colMap.name] : "";
         if (!dateVal && !nameVal) continue;

         var dateStr = dateVal instanceof Date ? Utilities.formatDate(dateVal, tz, "dd/MM/yyyy") : String(dateVal || "");

         allRows.push({
           date: dateStr,
           name: String(nameVal || "").trim(),
           shiftType: colMap.shiftType !== undefined ? String(row[colMap.shiftType] || "").trim() : "",
           phone: colMap.phone !== undefined ? String(row[colMap.phone] || "").trim() : "",
           job: colMap.job !== undefined ? String(row[colMap.job] || "").trim() : ""
         });
       }
     });

     if (e && e.parameter && e.parameter.debug) {
       return ContentService.createTextOutput(
         JSON.stringify({ sheets: debugInfo, totalRows: allRows.length, sample: allRows.slice(0, 3) }, null, 2)
       ).setMimeType(ContentService.MimeType.JSON);
     }

     return ContentService.createTextOutput(JSON.stringify(allRows)).setMimeType(ContentService.MimeType.JSON);
   }
   ```

3. Bấm **Deploy → New deployment** → chọn loại **Web app**:
   - **Execute as**: **Me** (Tôi).
   - **Who has access**: **Anyone** (Bất cứ ai) — *không* chọn "Anyone with Google account", nếu không trình duyệt sẽ bị redirect sang trang đăng nhập Google và báo lỗi `Failed to fetch`.
4. Bấm **Deploy**, copy link **Web app URL** (dạng
   `https://script.google.com/macros/s/.../exec`).
5. Dán vào `config.js`:

   ```javascript
   SECONDARY_SOURCE: {
     ENABLED: true,
     MODE: "appscript",
     APPSCRIPT_URL: "https://script.google.com/macros/s/..../exec",
     TITLE: "Trực hỗ trợ khác hôm nay",
     JOB_FILTERS: ["Vận hành & hỗ trợ L2 Saha APP", "EOD"]
   }
   ```

6. Mở lại trang web (hoặc bấm "Đồng bộ") — khối mới sẽ xuất hiện ở đầu mục
   "Thông báo lịch trực" nếu hôm nay có người trực khớp 1 trong các
   "Công việc" đã khai báo.

Nếu không chắc dữ liệu đã đọc đúng, mở thử link Web App kèm `?debug=1` ở
cuối (ví dụ `.../exec?debug=1`) để xem Apps Script tự báo cáo đã tìm thấy
dòng tiêu đề ở đâu và đọc được bao nhiêu dòng.

### 9.2. Cách khác — CSV (đơn giản hơn, không cần viết code)

Nếu sheet nguồn phụ có thể **Publish to web** dạng CSV (File → Share →
Publish to web → chọn đúng tab → CSV), chỉ cần:

```javascript
SECONDARY_SOURCE: {
  ENABLED: true,
  MODE: "csv",
  CSV_URL: "https://docs.google.com/spreadsheets/d/.../pub?output=csv",
  TITLE: "Trực hỗ trợ khác hôm nay",
  JOB_FILTERS: ["Vận hành & hỗ trợ L2 Saha APP", "EOD"]
}
```

Vì tên cột trong sheet nguồn (`Ngày`, `Ca trực`, `Điện thoại`, `Họ và tên`,
`Công việc`) đã trùng khớp sẵn với tên cột hệ thống tự nhận diện, cách này
thường chạy được ngay mà không cần sửa gì thêm. Lưu ý: CSV Publish to web
xuất ra **toàn bộ cột kể cả cột đang ẩn**, không ảnh hưởng tới việc đọc dữ
liệu.

### 9.3. Đổi danh sách "Công việc" muốn lọc

Sửa mảng `JOB_FILTERS` trong `config.js` — phải khớp **chính xác chữ** (có
dấu, không phân biệt hoa/thường) với giá trị trong cột "Công việc" của
sheet nguồn. Có thể thêm/bớt bao nhiêu mục tuỳ ý, mỗi mục sẽ hiện thành 1
khối riêng.

## 10. Ghi chú chung — chỉ 1 tài khoản được sửa, mọi người xem

Khối **"Ghi chú"** (cạnh "Trực cuối ngày" / "Ca trực tiếp theo") hiển thị
dạng **sticky note** (giấy nhớ màu vàng), lưu 1 đoạn ghi chú dùng chung cho
**mọi người** xem, nhưng chỉ tài khoản khai báo ở
`NOTES_SOURCE.EDITOR_USERNAME` (mặc định `cuongnt10`) mới thấy nút
**"✎ Sửa"** (hoặc bấm thẳng vào tờ giấy nhớ) để sửa và lưu (phải đang
**đăng nhập** đúng tài khoản đó — xem mục 6).

**Ghi chú tính theo THÁNG**: mỗi tháng có 1 ghi chú riêng, lưu theo đúng
tháng hiện tại của máy chủ (Apps Script), không phải tháng đang xem trên
lịch. Sang tháng mới, ô ghi chú tự động **rỗng/null** để bắt đầu lại —
ghi chú của các tháng trước vẫn được lưu lại trong sheet (mỗi tháng 1
dòng), chỉ là không hiển thị nữa.

### 10.1. Tạo Apps Script lưu ghi chú

1. Tạo (hoặc dùng lại) **1 Google Sheet bất kỳ, còn trống** làm nơi lưu
   ghi chú theo tháng (không cần kẻ sẵn tiêu đề cột — code tự thêm dòng).
2. Mở sheet đó → **Extensions → Apps Script**, xoá code mặc định, dán:

   ```javascript
   function doGet(e) {
     var ss = SpreadsheetApp.getActiveSpreadsheet();
     var sheet = ss.getSheets()[0];
     var tz = ss.getSpreadsheetTimeZone();
     var monthKey = Utilities.formatDate(new Date(), tz, "yyyy-MM");

     var data = sheet.getDataRange().getValues();
     var found = null;
     for (var i = 0; i < data.length; i++) {
       if (String(data[i][0]) === monthKey) {
         found = data[i];
         break;
       }
     }

     return ContentService.createTextOutput(JSON.stringify({
       month: monthKey,
       text: found ? String(found[1] || "") : "",
       updatedBy: found ? String(found[2] || "") : "",
       updatedAt: found ? String(found[3] || "") : ""
     })).setMimeType(ContentService.MimeType.JSON);
   }

   function doPost(e) {
     // CHỈ những tài khoản trong danh sách này mới được ghi đè ghi chú.
     var ALLOWED_USERS = ["cuongnt10"];

     var payload = {};
     try {
       payload = JSON.parse(e.postData.contents);
     } catch (err) {
       return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "Payload không hợp lệ" }))
         .setMimeType(ContentService.MimeType.JSON);
     }

     var user = String(payload.user || "").trim();
     if (ALLOWED_USERS.indexOf(user) === -1) {
       return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "Không có quyền chỉnh sửa" }))
         .setMimeType(ContentService.MimeType.JSON);
     }

     var ss = SpreadsheetApp.getActiveSpreadsheet();
     var sheet = ss.getSheets()[0];
     var tz = ss.getSpreadsheetTimeZone();
     var monthKey = Utilities.formatDate(new Date(), tz, "yyyy-MM");
     var text = String(payload.text || "").slice(0, 2000);
     var updatedAt = Utilities.formatDate(new Date(), tz, "dd/MM/yyyy HH:mm");

     var data = sheet.getDataRange().getValues();
     var rowIndex = -1;
     for (var i = 0; i < data.length; i++) {
       if (String(data[i][0]) === monthKey) {
         rowIndex = i + 1; // getRange dùng chỉ số bắt đầu từ 1
         break;
       }
     }

     if (rowIndex === -1) {
       sheet.appendRow([monthKey, text, user, updatedAt]);
     } else {
       sheet.getRange(rowIndex, 2).setValue(text);
       sheet.getRange(rowIndex, 3).setValue(user);
       sheet.getRange(rowIndex, 4).setValue(updatedAt);
     }

     return ContentService.createTextOutput(JSON.stringify({
       ok: true,
       month: monthKey,
       text: text,
       updatedBy: user,
       updatedAt: updatedAt
     })).setMimeType(ContentService.MimeType.JSON);
   }
   ```

3. **Deploy → New deployment → Web app**: **Execute as: Me**, **Who has
   access: Anyone** (giống các Apps Script khác trong dự án này).
4. Copy link Web App, dán vào `config.js`:

   ```javascript
   NOTES_SOURCE: {
     ENABLED: true,
     APPSCRIPT_URL: "https://script.google.com/macros/s/..../exec",
     EDITOR_USERNAME: "cuongnt10"
   }
   ```

5. Nếu sau này cần đổi người được quyền sửa, sửa **CẢ 2 nơi** cho khớp
   nhau: mảng `ALLOWED_USERS` trong Apps Script (rồi **Deploy → Manage
   deployments → Edit → New version** để áp dụng, giữ nguyên URL cũ) và
   `EDITOR_USERNAME` trong `config.js`.

### 10.2. Lưu ý

- Việc giới hạn quyền sửa dựa trên tên đăng nhập của hệ thống đăng nhập
  đơn giản ở mục 6 — phù hợp dùng nội bộ, không phải cơ chế bảo mật mạnh.
- Sheet sẽ tự có thêm 1 dòng mới mỗi khi sang tháng có người ghi chú:
  cột A = tháng (dạng `yyyy-MM`), B = nội dung, C = người sửa, D = thời
  điểm sửa gần nhất. Có thể mở sheet xem lại lịch sử ghi chú các tháng
  trước, nhưng nên sửa ghi chú tháng hiện tại qua giao diện web (không
  sửa tay trong sheet) để luôn cập nhật đúng tên người sửa + thời gian.

## 11. Mở rộng trong tương lai

Mỗi phần được tách file riêng (`sheets.js`, `secondary.js`, `notes.js`,
`calendar.js`, `notification.js`, `main.js`) nên có thể mở rộng độc lập, ví dụ: thêm cột
ghi chú, thêm dạng xuất Excel, hoặc đổi cách tự nhận diện giờ ca trực.

## 12. Đổi lịch trực trực tiếp trên web (chỉ cuongnt10)

Tài khoản khai báo ở `EDIT_SOURCE.EDITOR_USERNAME` (mặc định `cuongnt10`,
phải đang **đăng nhập** — xem mục 6) có thể:

- **Kéo-thả** 1 người vào đúng vị trí người khác (trên lịch tháng, hoặc
  trong panel "xem chi tiết 1 ngày") để **hoán đổi ngày trực** cho nhau —
  web sẽ hỏi xác nhận, rồi đổi tên ở 2 ô cho nhau (giữ nguyên ca/số tiền
  của từng ô, tức mỗi người nhận đúng ngày + ca của người kia).
- Bấm nút **"✎ Sửa"** ở mỗi dòng trong panel chi tiết ngày để sửa trực
  tiếp tên / loại ca / số tiền của đúng ô đó.

Mọi thay đổi ghi **thẳng vào ô gốc trong Google Sheet chính** (không qua
lớp trung gian nào) nên ai mở web cũng thấy ngay, đồng thời ai mở chính
Google Sheet đó cũng thấy thay đổi.

**Yêu cầu**: chỉ hoạt động khi `MODE: "appscript"` (không hỗ trợ CSV/API),
và Apps Script của nguồn chính (mục 2 — Cách A) phải được thay bằng bản
đầy đủ bên dưới (có thêm `doPost` xử lý sửa/đổi, và `doGet` có thêm
`_sheet/_row/_col` để xác định đúng ô gốc):

```javascript
function doGet(e) {
  const ss = SpreadsheetApp.openById("ID_SHEET_CUA_BAN");
  const sheets = ss.getSheets();
  const result = [];

  sheets.forEach(function (sheet) {
    const data = sheet.getDataRange().getValues();
    let headerRowIndex = -1;
    for (let r = 0; r < Math.min(10, data.length); r++) {
      if (data[r].some(cell => String(cell).trim().toLowerCase() === "ngày trực")) {
        headerRowIndex = r;
        break;
      }
    }
    if (headerRowIndex === -1) return;

    const header = data[headerRowIndex];
    const blockStarts = [];
    header.forEach((cell, colIdx) => {
      if (String(cell).trim().toLowerCase() === "ngày trực") blockStarts.push(colIdx);
    });

    blockStarts.forEach(function (startCol, blockIdx) {
      const nextBlockStart = blockStarts[blockIdx + 1];
      const noteColIdx = startCol + 4;
      const hasNoteCol = nextBlockStart === undefined || noteColIdx < nextBlockStart;

      let lastDate = null;
      for (let r = headerRowIndex + 1; r < data.length; r++) {
        const dateCell = data[r][startCol];
        const nameCell = data[r][startCol + 1];
        const amountCell = data[r][startCol + 2];
        const shiftCell = data[r][startCol + 3];
        const noteCell = hasNoteCol ? data[r][noteColIdx] : "";

        if (dateCell instanceof Date) {
          lastDate = Utilities.formatDate(dateCell, Session.getScriptTimeZone(), "dd/MM/yyyy");
        } else if (typeof dateCell === "string" && dateCell.trim() !== "") {
          lastDate = dateCell.trim();
        }

        if (!nameCell || String(nameCell).trim() === "") continue;
        if (!lastDate) continue;

        result.push({
          Date: lastDate,
          Name: String(nameCell).trim(),
          Amount: amountCell,
          ShiftType: shiftCell ? String(shiftCell).trim() : "",
          Note: noteCell ? String(noteCell).trim() : "",
          _sheet: sheet.getName(),
          _row: r + 1,
          _col: startCol
        });
      }
    });
  });

  return jsonOutput_(result);
}

function doPost(e) {
  const ALLOWED_USERS = ["cuongnt10"]; // ai được phép sửa/đổi lịch trực

  let payload = {};
  try {
    payload = JSON.parse(e.postData.contents);
  } catch (err) {
    return jsonOutput_({ ok: false, error: "Payload không hợp lệ" });
  }

  const user = String(payload.user || "").trim();
  if (ALLOWED_USERS.indexOf(user) === -1) {
    return jsonOutput_({ ok: false, error: "Không có quyền chỉnh sửa" });
  }

  const ss = SpreadsheetApp.openById("ID_SHEET_CUA_BAN");

  try {
    if (payload.action === "editRow") {
      editRow_(ss, payload);
    } else if (payload.action === "swapNames") {
      swapNames_(ss, payload);
    } else {
      return jsonOutput_({ ok: false, error: "Hành động không hợp lệ: " + payload.action });
    }
  } catch (err) {
    return jsonOutput_({ ok: false, error: String((err && err.message) || err) });
  }

  return jsonOutput_({ ok: true });
}

function editRow_(ss, payload) {
  const sheet = ss.getSheetByName(payload.sheet);
  if (!sheet) throw new Error("Không tìm thấy sheet: " + payload.sheet);

  const row = Number(payload.row);
  const col = Number(payload.col);
  if (!row || isNaN(col)) throw new Error("Thiếu vị trí ô (row/col)");

  if (payload.name) sheet.getRange(row, col + 2).setValue(String(payload.name).trim());
  if (payload.amount !== undefined && payload.amount !== null && String(payload.amount).trim() !== "") {
    sheet.getRange(row, col + 3).setValue(Number(payload.amount));
  }
  if (payload.shiftType) sheet.getRange(row, col + 4).setValue(String(payload.shiftType).trim());

  SpreadsheetApp.flush();
}

function swapNames_(ss, payload) {
  const a = payload.a, b = payload.b;
  if (!a || !b) throw new Error("Thiếu thông tin 2 ô cần đổi");

  const sheetA = ss.getSheetByName(a.sheet);
  const sheetB = ss.getSheetByName(b.sheet);
  if (!sheetA || !sheetB) throw new Error("Không tìm thấy sheet để đổi");

  const rangeA = sheetA.getRange(Number(a.row), Number(a.col) + 2);
  const rangeB = sheetB.getRange(Number(b.row), Number(b.col) + 2);

  // CHỈ đổi TÊN NGƯỜI TRỰC giữa 2 ngày — Loại ca và Số tiền giữ nguyên tại
  // từng vị trí (ca/tiền gắn với ngày/ca đó, không gắn với người).
  const nameA = rangeA.getValue();
  const nameB = rangeB.getValue();

  rangeA.setValue(nameB);
  rangeB.setValue(nameA);

  SpreadsheetApp.flush();
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
```

Deploy như bình thường (**Manage deployments → Edit → New version**, giữ
nguyên URL — không cần sửa `config.js` vì vẫn dùng chung `APPSCRIPT_URL`
của nguồn chính).

`config.js` cần thêm (đã có sẵn trong bản mới nhất):

```javascript
EDIT_SOURCE: {
  ENABLED: true,
  EDITOR_USERNAME: "cuongnt10"
}
```

### Lưu ý

- Nếu cần đổi người được quyền sửa, sửa **CẢ 2 nơi**: mảng `ALLOWED_USERS`
  trong Apps Script, và `EDITOR_USERNAME` trong `config.js`.
- Chỉ dòng có đủ `_sheet/_row/_col` (tức lấy qua Apps Script, không phải
  CSV) mới sửa/kéo-thả được — các chế độ khác sẽ không hiện nút sửa.
- Thao tác ghi thẳng vào ô gốc, không có "hoàn tác" (undo) trên web — nếu
  cần, dùng lịch sử phiên bản của Google Sheet (File → Lịch sử phiên bản)
  để khôi phục nếu lỡ đổi nhầm.

## 13. Kéo-thả đổi lịch cho mọi người — qua yêu cầu duyệt + Telegram

Từ bản này, **bất kỳ tài khoản nào** trong `AUTH_USERS` (không chỉ
`cuongnt10`) đều có thể kéo-thả 1 người vào người khác để đổi ngày trực
cho nhau — nhưng khác với `cuongnt10`:

- `cuongnt10`: kéo-thả đổi **NGAY LẬP TỨC**, ghi thẳng vào Google Sheet.
- Tài khoản khác: kéo-thả chỉ **GỬI YÊU CẦU** — Apps Script lưu yêu cầu
  vào 1 sheet riêng tên `YeuCauDoiLich` (tự tạo nếu chưa có) và gửi tin
  nhắn Telegram báo cho `cuongnt10`. Lịch trực **chưa đổi** cho tới khi
  `cuongnt10` đăng nhập web, vào khối "Yêu cầu đổi lịch chờ duyệt" và bấm
  **✅ Duyệt** (lúc đó mới thật sự ghi đổi tên vào Sheet) hoặc **❌ Từ
  chối**. Tài khoản gửi yêu cầu chỉ thấy trạng thái yêu cầu của chính
  mình (Chờ duyệt / Đã duyệt / Đã từ chối) trong khối "Yêu cầu đổi lịch
  của tôi" — không thấy và không duyệt được yêu cầu của người khác,
  không có nút "✎ Sửa" trực tiếp nào khác.

Cập nhật Apps Script của **nguồn chính** (file lịch trực, không phải
"ghichu") bằng bản đầy đủ đã được gửi trong hội thoại (có thêm sheet
`YeuCauDoiLich`, các action `requestSwap`/`listPending`/`myRequests`/
`approveRequest`/`rejectRequest`, và hàm gửi Telegram dùng
`TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` khai báo ngay trong file script).
Deploy lại theo đúng cách cũ: Deploy → Manage deployments → bút chì ✏️ →
New version → Deploy.

Lưu ý:
- Mỗi yêu cầu lưu lại ai gửi, 2 ô định đổi (sheet/dòng/cột), tên+ngày tại
  thời điểm gửi (chỉ để hiển thị), trạng thái, thời gian tạo/xử lý và ai
  xử lý — xem trực tiếp trong sheet `YeuCauDoiLich` nếu cần tra cứu.
- Nếu Telegram gửi lỗi (sai token, mất mạng...) yêu cầu vẫn được lưu bình
  thường, chỉ là không có tin nhắn báo — `cuongnt10` vẫn thấy yêu cầu khi
  mở web.
- Logic này chỉ áp dụng cho **lịch trực chính** (file Trung tâm hỗ trợ) —
  không liên quan tới "Ghi chú chung" hay "Nguồn phụ".


---

## Đăng nhập & Quản trị người dùng (sheet "username")

Từ bản này, tài khoản, mật khẩu và quyền **không còn nằm trong `config.js`** (đã bỏ `AUTH_USERS`, `SUMMARY_EXPORT_USERS`) mà nằm trong sheet **`username`** của file Google Sheet Ghi chú, do Apps Script Ghi chú kiểm tra phía server.

Cài đặt (làm 1 lần):
1. Dán toàn bộ `NotesAppsScript-GhiChu.gs.txt` thay code Apps Script Ghi chú.
2. Chọn hàm `initUsersSheet` → Run (nạp 26 tài khoản hiện có, mật khẩu cũ, lưu dạng băm).
3. Chọn hàm `testGroqKey` → Run (cấp quyền UrlFetch nếu chưa).
4. Deploy → Manage deployments → Edit → New version → Deploy (giữ nguyên URL /exec).
5. Đăng nhập `cuongnt10` → nút **⚙ Quản trị** → đổi mật khẩu admin.

Quyền theo tài khoản: Tổng hợp theo người, Xuất Excel, Tìm kiếm, Xem tiền, Solution, Hỏi đáp AI. Chỉ admin (`cuongnt10`) có màn Quản trị, sửa/đổi lịch trực, duyệt yêu cầu và quản lý Ghi chú.
