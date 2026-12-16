# 03 · Kế hoạch xây dựng — HOLO Tutor

Nguyên tắc:
- **Dựng từ khuôn HOLO Center** (`D:/ai_code/holo_center`, khuôn nhóm giáo dục): giữ lớp & lịch chống trùng, ghi danh,
  điểm danh, học bù, học phí, công nợ, tiền công, thu chi, kiểm két, phân quyền, i18n, launcher, bộ cài, Docker, CI.
  Thêm phần riêng lớp học thêm, gia sư (mục 14 đặc tả).
- Quy tắc nghiệp vụ theo mã `BR-xx` trong `02-dac-ta.md`; test đặt tên theo mã (`tests/center.test.ts` BR-01..33,
  `tests/tutor.test.ts` BR-34..42).
- Giấy phép & miễn trừ bắt buộc: `MIEN-TRU-TRACH-NHIEM.md`, `DIEU-KHOAN-BO-SUNG.md`, `SECURITY.md`, ô đồng ý ở
  Thiết lập lần đầu.

## Tên

| | Giá trị |
|---|---|
| Tên hiển thị | HOLO Tutor |
| Tên kỹ thuật (exe, thư mục dữ liệu, registry, mutex) | `TutorHoloAI` |
| Repo | `sondv18/holo_tutor` (thư mục máy `D:/ai_code/holo_tutor`) — chưa tạo |
| Thư mục dữ liệu Windows | `%LOCALAPPDATA%\TutorHoloAI\data`, file `tutor.db` |
| Tiền tố biến môi trường | `TU_` (`TU_DATA_DIR`, `TU_WEB_DIR`, `TU_PORT`, `TU_MODE`, `TU_ALLOW_LAN`, `TU_PUBLIC_HOSTS`…) |
| Khóa localStorage | `tu.` (`tu.lang`, `tu.mode`, `tu.accent`, `tu.menu`, `tu.nav`) |
| Cookie phiên | `tusid` |
| Gói | `@tutor/shared`, `@tutor/web`, `@tutor/server` |
| Cổng mặc định | 48170 |
| Ảnh Docker | `ghcr.io/sondv18/holo_tutor` |

> Đã phát hành thì **không đổi tên kỹ thuật**. Chỉ đổi tên hiển thị.

## Giai đoạn 0 — Dựng khung ✅
- Sao chép holo_center → đổi tên theo bảng, cookie `tusid`, 0.1.0 ở 4 `package.json`.
- Đổi cách gọi: học viên → học sinh, khóa học → môn học; vai trò Chủ lớp / trung tâm, Giáo vụ / điều phối gia sư,
  Giáo viên / gia sư. Menu thêm *Điểm danh*; ẩn chi nhánh khi chỉ có một.

## Giai đoạn 1 — MVP → bản 0.1 ✅
| STT | Phần | Quy tắc |
|---|---|---|
| 1 | Giữ lõi khuôn: lớp, lịch, ghi danh, điểm danh, học bù, bảo lưu, chuyển lớp, học phí, tiền công, quỹ | BR-01..33 |
| 2 | Lớp nhóm môn + khối, lớp gia sư 1-1 (địa chỉ, gia sư được ghép) | BR-34 |
| 3 | Phụ huynh trả thẳng gia sư | BR-35 |
| 4 | Phí giới thiệu gia sư: tự lập, thu tiền mặt / chuyển khoản / trừ lương, hủy | BR-36, BR-37 |
| 5 | Học phí tháng thu trước / trả sau, giảm trừ nghỉ có phép | BR-38 |
| 6 | Học thử, chuyển chính thức | BR-39 |
| 7 | Phiếu báo học phí (in A5 + VietQR, chép tin nhắn, nhật ký gửi) | BR-40 |
| 8 | Nhận xét buổi học, kết quả học tập, thông báo đổi / hủy lịch | BR-41, BR-42 |
| 9 | Điểm danh nhanh trên điện thoại; báo cáo buổi thực học, học phí còn thiếu, tiến độ, phí giới thiệu | |

**Xong khi:** typecheck, lint, test, build qua; chạy thử trên trình duyệt ở cổng 48170 với dữ liệu mẫu.

## Giai đoạn 2 — bản 0.2
1. Gửi Zalo OA / SMS tự động phiếu báo, nhắc học phí, nhận xét; lịch sử gửi theo phụ huynh.
2. Kho gia sư: hồ sơ, môn, khu vực, lịch rảnh; gợi ý ghép gia sư theo khu vực / môn.
3. Bảng điểm theo lớp, phiếu nhận xét tháng in được.
4. Học phí theo gói nhiều môn, anh em giảm giá; nhắc nợ theo hạn đóng.

## Giai đoạn 3 — 1.0
- Cổng phụ huynh xem lịch, điểm danh, học phí (bản VPS); gia sư tự xem lịch, nhận lớp.
- Hướng dẫn nhanh, dữ liệu mẫu + nút xóa; thử ở lớp thật; phát hành `v1.0.0`.
