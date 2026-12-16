# HOLO Tutor — ghi chú cho Claude

- Phần mềm quản lý **lớp học thêm, gia sư** (giáo viên tự mở lớp, trung tâm gia sư). Dựng từ khuôn HOLO Center
  (`D:/ai_code/holo_center`, khuôn nhóm giáo dục). Nghiệp vụ và mã `BR-xx` ở `docs/02-dac-ta.md` (BR-01..33 lõi
  khuôn, BR-34..42 phần Tutor ở mục 14); test đặt tên theo mã (`tests/center.test.ts`, `tests/tutor.test.ts`).
- Lõi giữ từ khuôn: **lớp & buổi** (`app/schedule.ts`, chống trùng phòng / giáo viên), **ghi danh** (`app/enrollments.ts`),
  **điểm danh** (`app/attendance.ts`), **học phí** (`app/fees.ts`; công nợ = phải thu − thu + hoàn).
- Phần Tutor: `classes.kind` (`group` / `private` gia sư 1-1, `address`, `grade`, `pay_flow` center/direct,
  `referral_percent`); học thử (`enrollments.trial`, `free_sessions`); phí giới thiệu gia sư `app/referrals.ts`
  (`referral_fees`, trừ tiền công qua cột `referral` của bảng tiền công); phiếu báo học phí `app/notices.ts`
  (`fee_notices`); giảm trừ nghỉ có phép trong `chargeMonth`; tin nhắn phụ huynh là hàm thuần ở
  `packages/shared/src/tutor.ts`; giao diện riêng ở `apps/web/src/components/tutor.tsx`, `pages/QuickAttendance.tsx`,
  `print/PrintNotice.tsx`.
- Bảng `courses` = **môn học**; giao diện gọi học sinh (không phải học viên).
- Lịch học lưu `day` (YYYY-MM-DD theo múi giờ trung tâm) + `start_min`/`end_min`; mốc thời gian khác lưu ms UTC.
- Monorepo pnpm: `apps/server` (Fastify 5 + node:sqlite), `apps/web` (React 19 + Vite + Tailwind 4), `packages/shared`.
- Tên kỹ thuật `TutorHoloAI`; tiền tố biến `TU_`; cổng 48170; localStorage `tu.`; cookie phiên `tusid`;
  gói `@tutor/...`; repo `sondv18/holo_tutor`.
- Node 26 portable trên máy dev: `export PATH="/d/ai_code/pos_local/.tools/node:$PATH"` (dùng `pnpm exec`, không npx).
- Trước khi commit: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.
- Giao diện tiếng Việt qua `t()`; câu mới phải có bản tiếng Anh: `node scripts/i18n.mjs missing thieu.json` rồi
  `node scripts/i18n.mjs merge thieu.json "Nhóm"`. Không bọc tiếng Việt trong dấu nháy kép trang trí; không
  font-weight 800 (dùng 700).
- Mọi route API trong `apps/server/src/http/routes.ts`; kiểm quyền `requirePerm` theo `packages/shared/src/roles.ts`;
  phạm vi chi nhánh qua `app/scope.ts`.
- Tiền số nguyên đồng. Migration chỉ thêm mới. Máy chủ đọc `index.html` một lần lúc khởi động.
- Giấy phép & miễn trừ bắt buộc (MIEN-TRU-TRACH-NHIEM / DIEU-KHOAN-BO-SUNG / SECURITY + ô đồng ý ở Thiết lập
  lần đầu). Không nhúng khóa / mật khẩu mặc định vào mã.
- Dữ liệu mẫu: `node scripts/seed-demo.mjs <địa-chỉ>` (tạo qua API, tài khoản do người chạy đặt).
