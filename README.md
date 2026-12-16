# HOLO Tutor

Phần mềm quản lý **lớp học thêm, gia sư** (giáo viên tự mở lớp, trung tâm gia sư): lớp nhóm theo môn + khối, gia sư 1-1 tại nhà (địa chỉ, gia sư được ghép, lịch cố định), học sinh và phụ huynh, điểm danh nhanh trên điện thoại, học thử, học bù, học phí theo buổi thực học hoặc theo tháng (giảm trừ buổi nghỉ có phép), phiếu báo học phí và tin nhắn nhận xét gửi phụ huynh, công nợ, bảo lưu / chuyển lớp / hoàn phí, lương giáo viên theo buổi, phí giới thiệu gia sư. Chạy trên máy Windows không cần mạng (máy khác trong trung tâm vào qua Wi-Fi) hoặc trên VPS gắn tên miền.

Là **khuôn nhóm giáo dục** của bộ HOLO: Gym, Tutor, Music, Preschool, Daycare sao chép lõi từ đây. Giấy phép: GPL-3.0-or-later.

## Cách trung tâm dùng

```
Khóa học → Mở lớp (lịch tuần) → Sinh lịch học → Ghi danh học viên → Thu học phí
Đến giờ học → bấm buổi → điểm danh → (vắng có phép → xếp học bù)
Cuối tháng → lập học phí tháng → công nợ → chốt kỳ tiền công giáo viên
```

Quy tắc nghiệp vụ (mã BR-xx, test đặt tên theo mã): [docs/02-dac-ta.md](docs/02-dac-ta.md). Kế hoạch: [docs/03-ke-hoach.md](docs/03-ke-hoach.md).

## Trạng thái

Bản 0.1.0 (Giai đoạn 1): chi nhánh, phòng, khóa học; lớp và buổi học (sinh lịch theo tuần, bỏ ngày lễ, đổi lịch / hủy buổi có lý do, chặn trùng phòng và giáo viên); học viên + phụ huynh + kết quả kiểm tra; ghi danh chống gửi trùng, bảo lưu, chuyển lớp, thôi học; điểm danh 4 trạng thái, học bù; học phí, giảm giá có giới hạn, phiếu thu / phiếu chi, VietQR, in phiếu, công nợ, học phí tháng; tiền công giáo viên chốt theo buổi, chốt kỳ; thu chi, kiểm két; báo cáo; nhật ký thao tác; 5 vai trò (chủ, quản lý, giáo vụ, thu ngân, giáo viên) và phạm vi chi nhánh; xuất Excel; sao lưu; tiếng Việt / English; bản Windows và bản VPS.

## Chạy khi phát triển

Cần Node 26 và pnpm 10.

```bash
pnpm install
pnpm dev          # máy chủ :48170 (tsx watch) + giao diện Vite :5180
pnpm typecheck && pnpm lint && pnpm test
pnpm build        # apps/web/dist + apps/server/dist/main.cjs
```

Chạy bản đã build:

```bash
TU_WEB_DIR=apps/web/dist node apps/server/dist/main.cjs
```

Mở trình duyệt tại địa chỉ máy chủ in ra, tạo tài khoản chủ trung tâm.

## Cài trên VPS

```bash
curl -fsSL https://raw.githubusercontent.com/sondv18/holo_tutor/main/deploy/install.sh -o install.sh
sudo bash install.sh
```

Docker + Caddy (HTTPS tự động), sao lưu hằng ngày. Chi tiết: [docs/04-cai-dat-vps.md](docs/04-cai-dat-vps.md).

## Biến môi trường

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `TU_DATA_DIR` | Thư mục dữ liệu (`tutor.db`, `secret.key`, log) | `%LOCALAPPDATA%\TutorHoloAI\data` hoặc `~/.local/share/TutorHoloAI/data` |
| `TU_PORT` | Cổng | 48170 (chế độ máy tự tìm cổng trống) |
| `TU_WEB_DIR` | Thư mục giao diện đã build | — |
| `TU_SECRET` | Chuỗi bí mật để mã hóa thông tin nhạy cảm (nên đặt trên VPS); nếu trống tự sinh `secret.key` | — |
| `TU_MODE` | `desktop` hoặc `server` (VPS) | desktop |
| `TU_PUBLIC_HOSTS` | Tên miền được phép (chế độ server) | — |
| `TU_SETUP_TOKEN` | Mã bắt buộc khi tạo tài khoản chủ trên VPS | sinh ngẫu nhiên, in ra log và file `setup-token.txt` |
| `TU_HOST`, `TU_ALLOW_LAN` | Địa chỉ lắng nghe (server); cho máy khác trong LAN truy cập (desktop) | 127.0.0.1 ở desktop, 0.0.0.0 ở server |
| `TU_SECURE_COOKIE`, `TU_TRUST_PROXY` | Cookie chỉ qua HTTPS; IP proxy tin cậy (sau Caddy/Nginx) | 1; loopback,uniquelocal |
| `TU_BACKUP_DIR`, `TU_BACKUP_KEEP` | Thư mục sao lưu hằng ngày; số bản giữ lại | `<dữ liệu>/backups`; 14 |

## Cấu trúc

```
apps/server     Fastify 5 + node:sqlite, API /api/v1
apps/web        React 19 + Vite + Tailwind 4 + TanStack Query
packages/shared Kiểu dữ liệu, Zod, vai trò/quyền, bản dịch
tests           Test API bằng vitest
docs            Mô tả, đặc tả, kế hoạch
```

Tài liệu chi tiết: [docs/README.md](docs/README.md).

## Miễn trừ trách nhiệm, điều khoản bổ sung, bảo mật

HOLO Tutor được cung cấp **nguyên trạng, không có bảo hành**. Tác giả chỉ chịu trách nhiệm về bản phát hành chính thức tại kho mã này; **bản do người khác sửa đổi, đóng gói lại hoặc tải từ nguồn khác thuộc trách nhiệm của người sửa đổi, phân phối**, kể cả lỗi bảo mật do họ gây ra.

- [MIEN-TRU-TRACH-NHIEM.md](MIEN-TRU-TRACH-NHIEM.md): miễn trừ trách nhiệm (tiếng Việt, có tóm tắt tiếng Anh).
- [DIEU-KHOAN-BO-SUNG.md](DIEU-KHOAN-BO-SUNG.md): điều khoản bổ sung theo Điều 7 GPL-3 (bản sửa đổi phải ghi rõ, không dùng tên và thương hiệu HOLO, bồi hoàn).
- [SECURITY.md](SECURITY.md): cơ chế bảo mật và cách báo lỗ hổng (báo riêng, không mở issue công khai).

The additional terms under GPLv3 section 7 in `DIEU-KHOAN-BO-SUNG.md` apply to this program and all modified versions.
