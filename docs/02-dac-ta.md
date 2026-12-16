# 02 · Đặc tả nghiệp vụ và kỹ thuật — HOLO Tutor

Tiền lưu **số nguyên đồng**. Mốc thời gian (tạo, sửa, hủy) lưu **mili-giây UTC**. Lịch học là dữ liệu lịch:
lưu **ngày** `YYYY-MM-DD` theo múi giờ trung tâm + **phút trong ngày** (`start_min`, `end_min`), so trùng trên
hai giá trị này. Mỗi quy tắc có mã `BR-xx`; test trong `tests/` đặt tên theo mã.

Dựng từ khuôn HOLO Center: giữ bốn khối *lớp & buổi*, *ghi danh*, *điểm danh*, *khoản phải thu / phiếu thu*
(mục 1–13, BR-01..33, tên gọi đổi sang học sinh / môn học). Phần riêng lớp học thêm, gia sư ở **mục 14** (BR-34..42).
Bảng `courses` là **môn học**; buổi học theo lịch tuần cố định (`pattern`) hoặc thêm buổi linh hoạt.

## 1. Quy trình
```
Tiếp nhận (học viên tiềm năng) → kiểm tra đầu vào (điểm, trình độ) → tư vấn khóa
  → ghi danh vào lớp (chốt giá, giảm giá có lý do) → lập khoản phải thu → thu học phí (một hay nhiều lần)
  → học theo lịch: giáo viên điểm danh từng buổi, ghi nội dung / bài tập / nhận xét
  → vắng có phép: xếp học bù · bận dài: bảo lưu · đổi lớp: chuyển lớp · nghỉ hẳn: thôi học + hoàn phí
  → cuối kỳ: kiểm tra, kết quả; tiền công giáo viên theo buổi dạy; chốt kỳ lương; báo cáo
```

## 2. Danh mục
- **Chi nhánh** `branches`: tên, địa chỉ, đang dùng. Có ít nhất một chi nhánh (tạo sẵn khi thiết lập).
- **Phòng** `rooms`: chi nhánh, tên, sức chứa, đang dùng.
- **Khóa học** `courses`: mã, tên, trình độ, **số buổi**, **phút mỗi buổi**, **kiểu học phí** `fee_mode`
  (`course` trọn khóa · `month` theo tháng · `session` theo buổi), **đơn giá** (giá trọn khóa / giá tháng / giá
  một buổi), mô tả.
- **Nhân sự** `staff` (giữ từ khuôn gốc): tên, SĐT, tài khoản gắn kèm, **là giáo viên**, **cách tính tiền
  dạy** `pay_kind` (`session` theo buổi / `hour` theo giờ), **đơn giá dạy**, lương cứng có lịch sử.

## 3. Lớp & lịch học
- **Lớp** `classes`: mã, tên, khóa, chi nhánh, phòng, giáo viên, sĩ số tối đa, ngày khai giảng, **số buổi**
  (lấy từ khóa, sửa được), kiểu học phí + đơn giá (chốt từ khóa lúc tạo lớp, sửa được trước khi có ghi danh),
  **đơn giá dạy** riêng của lớp (trống = theo giáo viên), **mẫu lịch tuần** (thứ, giờ bắt đầu, số phút),
  trạng thái `planned` / `open` / `finished` / `cancelled`.
- **Buổi học** `class_sessions`: lớp, số thứ tự, ngày, `start_min`, `end_min`, phòng, giáo viên, loại
  (`regular` chính · `extra` bù cuối khóa / thêm · `makeup` buổi học bù riêng), trạng thái `scheduled` / `done`
  / `cancelled`, nội dung bài, bài tập, lý do hủy, tiền dạy chốt (`teacher_pay`).

| Mã | Tình huống | Xử lý |
|---|---|---|
| BR-01 | Hai buổi chưa hủy **cùng phòng**, cùng ngày, giờ giao nhau | Chặn `409 ROOM_CONFLICT`, báo lớp đang chiếm phòng |
| BR-02 | Hai buổi chưa hủy **cùng giáo viên**, giờ giao nhau (kể cả khác chi nhánh) | Chặn `409 TEACHER_CONFLICT` |
| BR-03 | Sinh lịch cho lớp | Theo mẫu tuần từ ngày khai giảng đến đủ số buổi, **bỏ ngày nghỉ lễ** (Cài đặt); một buổi trùng → không sinh buổi nào (tất cả hoặc không), trả danh sách trùng |
| BR-04 | Đổi lịch một buổi (ngày, giờ, phòng, giáo viên) | Kiểm lại BR-01/02; bắt buộc lý do; lưu nhật ký giá trị cũ / mới; buổi đã dạy không đổi được |
| BR-05 | Hủy buổi (giáo viên ốm, lễ…) | Bắt buộc lý do; không trừ buổi học viên, không tính tiền dạy; tùy chọn **thêm buổi bù cuối khóa** (kiểm trùng) |
| BR-06 | Trung tâm hủy lớp | Hủy mọi buổi chưa dạy; mọi ghi danh đang học / bảo lưu chuyển **thôi học, hoàn 100%** giá trị buổi còn lại (BR-17) |

## 4. Học viên & ghi danh
- **Học viên** `students`: mã `HVnnnnn`, họ tên, ngày sinh, SĐT, email, trường / nơi làm, **phụ huynh** (tên,
  quan hệ, SĐT), chi nhánh, nguồn biết đến, trạng thái `lead` tiềm năng / `active` đang học / `inactive`,
  ghi chú. Tìm kiếm không dấu theo tên, mã, SĐT học viên và SĐT phụ huynh.
- **Kiểm tra & kết quả** `student_tests`: ngày, loại (`placement` đầu vào / `quiz` / `midterm` / `final`),
  lớp (nếu có), điểm / thang điểm, trình độ xếp, nhận xét.
- **Ghi danh** `enrollments`: học viên, lớp, mã `GDyyMMnnnn`, kiểu học phí + đơn giá **chốt**, **số buổi**
  mua (trọn khóa / gói buổi), giảm giá + lý do, ngày bắt đầu / kết thúc, trạng thái `active` / `reserved`
  bảo lưu / `transferred` đã chuyển / `withdrawn` thôi học / `completed` hoàn thành, liên kết ghi danh
  nguồn / đích khi chuyển lớp, `client_key`.

| Mã | Tình huống | Xử lý |
|---|---|---|
| BR-07 | Ghi danh khi lớp đã đủ sĩ số | Chặn `409 CLASS_FULL` (sĩ số = ghi danh `active` + `reserved`) |
| BR-08 | Ghi danh trùng: đã có ghi danh đang học / bảo lưu ở lớp đó | Chặn `409 ALREADY_ENROLLED` |
| BR-09 | Gửi lại yêu cầu ghi danh / phiếu thu (mất mạng, bấm hai lần) | Cùng `client_key` → trả lại bản ghi đã tạo, không tạo thêm |
| BR-10 | Ghi danh lớp **trọn khóa** khi lớp đã học một phần | Số buổi mặc định = số buổi chưa dạy còn lại; học phí = giá khóa × số buổi ÷ tổng buổi (làm tròn đồng) |
| BR-11 | Học viên tiềm năng ghi danh | Tự chuyển trạng thái `active`; hết ghi danh đang học → không tự đổi |

## 5. Điểm danh, trừ buổi, học bù
- `attendance`: buổi, ghi danh, học viên, trạng thái `present` có mặt / `late` muộn / `excused` vắng có phép /
  `absent` vắng không phép, nhận xét, **buổi vắng được bù** (`makeup_of`), người / giờ điểm danh.

| Mã | Tình huống | Xử lý |
|---|---|---|
| BR-12 | Điểm danh lại một buổi | Mỗi (buổi, học viên) **một dòng**: lần sau cập nhật, không thêm dòng; buổi chuyển `done`, chốt tiền dạy |
| BR-13 | Trừ buổi | `present`, `late`, `absent` **tính là đã dùng buổi**; `excused` không trừ (Cài đặt *Vắng không phép vẫn trừ buổi*, mặc định bật; tắt thì `absent` cũng không trừ) |
| BR-14 | Học bù | Chỉ buổi `excused` (hoặc buổi bị hủy riêng học viên) được bù; xếp vào buổi khác **cùng khóa** (lớp khác hay buổi bù riêng); mỗi buổi vắng bù **một lần**; buổi bù có mặt thì trừ buổi như bình thường |
| BR-15 | Học viên bảo lưu / đã chuyển / thôi học | Không có trong danh sách điểm danh các buổi trong thời gian đó |
| BR-16 | Gói buổi đã hết (kiểu `session`) mà vẫn học | Vẫn điểm danh được; mỗi buổi dùng vượt gói **tự lập khoản phải thu** một buổi (đơn giá chốt); sửa thành `excused` thì hủy khoản đó |

## 6. Bảo lưu, chuyển lớp, thôi học, hoàn phí
Giá trị một buổi của ghi danh = tổng khoản phải thu khóa / buổi còn hiệu lực ÷ số buổi mua.
Số buổi còn lại = số buổi mua − số buổi đã dùng (BR-13).

| Mã | Tình huống | Xử lý |
|---|---|---|
| BR-17 | Thôi học | Ghi có = giá trị buổi còn lại × **tỷ lệ hoàn** (Cài đặt, mặc định 100%; lớp bị hủy luôn 100%) bằng một **khoản điều chỉnh âm** liên kết ghi danh; kiểu tháng: ghi có phần buổi chưa học của các tháng đã lập phí |
| BR-18 | Bảo lưu | Bắt buộc lý do, từ ngày – đến ngày; giữ nguyên số buổi còn lại; không lập học phí tháng cho các buổi trong thời gian bảo lưu; **học lại** → `active` |
| BR-19 | Chuyển lớp | Ghi danh cũ `transferred`; ghi danh mới nhận **số buổi còn lại**; ghi có giá trị còn lại lớp cũ, lập phải thu số buổi đó theo giá lớp mới → chênh lệch thành công nợ hoặc tiền thừa; hai ghi danh liên kết; lớp mới kiểm BR-07/08 |
| BR-20 | Hoàn tiền mặt / chuyển khoản | Chỉ khi học viên đang **dư** (đã thu > phải thu); không vượt số dư; cần quyền `fee.refund` + lý do; là phiếu chi liên kết, không xóa phiếu thu cũ |

## 7. Học phí & công nợ
- **Khoản phải thu** `fee_charges`: học viên, ghi danh, loại (`course` / `month` / `session` / `adjust` điều
  chỉnh / `credit` ghi có thôi học / chuyển lớp), kỳ `YYYY-MM` (học phí tháng), số buổi, số tiền, giảm giá + lý do,
  thành tiền, liên kết chứng từ gốc, trạng thái `open` / `void` (+ người, giờ, lý do hủy).
- **Phiếu thu / phiếu hoàn** `fee_payments`: mã `PTyyMMddnnn` / `PCyyMMddnnn`, học viên, loại `receipt` / `refund`,
  ngày, hình thức (`cash` / `transfer` / `card`), số tiền, ghi chú, `client_key`, trạng thái `done` / `void`.
- **Công nợ học viên** = Σ khoản phải thu `open` − Σ phiếu thu `done` + Σ phiếu hoàn `done`. Dương: còn nợ; âm: dư.

| Mã | Tình huống | Xử lý |
|---|---|---|
| BR-21 | Học phí trọn khóa / gói buổi | Lập ngay lúc ghi danh, giá chốt; đổi giá khóa sau đó không đổi khoản đã lập |
| BR-22 | Học phí tháng | *Lập học phí tháng* cho một kỳ: mỗi ghi danh kiểu tháng một khoản; **không lập trùng** (ghi danh, kỳ); tính theo tỷ lệ số buổi trong tháng thuộc thời gian học (vào giữa tháng, kết thúc, bảo lưu) |
| BR-23 | Giảm giá | Bắt buộc lý do; giáo vụ / thu ngân giảm tối đa *mức giảm tối đa không cần duyệt* (Cài đặt, mặc định 10%), vượt → chỉ quản lý / chủ; lưu người, thời điểm |
| BR-24 | Thu một phần, thu nhiều lần | Phiếu thu bất kỳ số tiền > 0; công nợ còn lại tính lại ngay |
| BR-25 | Phiếu thu đã lập | **Không sửa**. Hủy cần quyền `fee.void` + lý do và chỉ khi **ngày đó chưa kiểm két**; sau đó điều chỉnh bằng phiếu hoàn / khoản điều chỉnh liên kết |
| BR-26 | Khoản phải thu sai | Hủy cần quyền + lý do (khoản đã có phiếu thu vẫn hủy được, công nợ thành số dư); điều chỉnh tăng / giảm bằng khoản `adjust` có lý do |

## 8. Tiền công giáo viên
| Mã | Tình huống | Xử lý |
|---|---|---|
| BR-27 | Buổi đã dạy (điểm danh xong) | Tiền dạy = đơn giá dạy của lớp (trống: của giáo viên); theo giờ thì × số phút ÷ 60; **chốt vào buổi**, đổi đơn giá sau không đổi buổi cũ; tính cho **giáo viên dạy thực tế** của buổi (dạy thay) |
| BR-28 | Buổi hủy | Không tính tiền dạy |
| BR-29 | Kỳ lương đã chốt | Không điểm danh lại, đổi lịch, hủy buổi trong kỳ; không thêm / xóa khoản thưởng, phạt, tạm ứng; mở chốt cần chủ + lý do |

Bảng tiền công = tiền dạy + lương cứng (chia theo ngày) + thưởng − phạt − tạm ứng (giữ từ khuôn gốc).

## 9. Phân quyền & chi nhánh
| Quyền | Chủ | Quản lý | Giáo vụ | Thu ngân | Giáo viên |
|---|---|---|---|---|---|
| Xem lịch, lớp | ✓ | ✓ | ✓ | ✓ | của mình |
| Lớp, lịch, đổi / hủy buổi (`class.manage`) | ✓ | ✓ | ✓ | | |
| Điểm danh (`attendance.mark`) | ✓ | ✓ | ✓ | | buổi của mình |
| Học viên, kiểm tra (`student.manage`) | ✓ | ✓ | ✓ | xem | |
| Ghi danh, bảo lưu, chuyển lớp (`enroll.manage`) | ✓ | ✓ | ✓ | | |
| Thôi học + hoàn phí (`enroll.withdraw`) | ✓ | ✓ | | | |
| Xem / thu học phí (`fee.view`, `fee.collect`) | ✓ | ✓ | ✓ | ✓ | |
| Giảm giá vượt mức (`fee.discount_any`) | ✓ | ✓ | | | |
| Hủy phiếu / khoản, hoàn tiền (`fee.void`, `fee.refund`) | ✓ | ✓ | | | |
| Thu chi, kiểm két (`cash.manage`) | ✓ | ✓ | | ✓ | |
| Danh mục (`catalog.manage`), báo cáo, nhật ký | ✓ | ✓ | | | |
| Tiền công mọi người / chốt kỳ | ✓ / ✓ | ✓ / | | | của mình |
| Cài đặt, tài khoản, sao lưu | ✓ | | | | |

| Mã | Tình huống | Xử lý |
|---|---|---|
| BR-30 | Giáo viên điểm danh buổi không phải của mình | `403` |
| BR-31 | Tài khoản gắn chi nhánh | Chỉ thấy / thao tác lớp, phòng, buổi, học viên của chi nhánh đó; tài khoản không gắn chi nhánh thấy tất cả |
| BR-32 | Sửa, hủy, giảm giá, hoàn, đổi lịch, mở chốt | Ghi nhật ký `audit_log`: người, thời điểm, lý do, giá trị cũ / mới; chủ / quản lý xem và lọc được |

## 10. Quỹ, đối soát, sao lưu, xuất Excel
- Sổ quỹ ngày (giữ từ khuôn): tồn đầu + thu học phí tiền mặt − hoàn tiền mặt + thu khác − chi = tồn dự kiến;
  **kiểm két** ghi số đếm được, chênh lệch, ghi chú (BR-33). Ngày đã kiểm két khóa hủy phiếu thu (BR-25).
- Xuất Excel: danh sách học viên, công nợ, báo cáo, bảng tiền công.
- Sao lưu: tự động hằng ngày, trước nâng cấp, khi thoát; chủ bấm **Sao lưu ngay** trong Cài đặt.

## 11. Báo cáo (theo khoảng ngày)
Tuyển sinh (ghi danh mới, học viên mới), sĩ số từng lớp, **chuyên cần** (tỷ lệ có mặt + muộn trên số lượt
điểm danh), **tỷ lệ tái đăng ký** (học viên có ghi danh kết thúc trong kỳ và đã có ghi danh mới sau đó),
doanh thu theo khóa (phải thu thuần), thực thu theo hình thức, công nợ hiện tại, buổi dạy và tiền dạy theo
giáo viên, thu chi.

## 12. Dữ liệu (tóm tắt bảng)
`branches`, `rooms`, `courses`, `staff` (+ `pay_kind`, `pay_rate`, `is_teacher`), `classes`, `class_sessions`,
`session_changes` (lịch sử đổi lịch), `students`, `student_tests`, `enrollments`, `attendance`, `fee_charges`,
`fee_payments`, `cash_entries`, `cash_counts`, `payroll_items`, `payroll_periods`, `staff_salaries`,
`users` (+ `branch_id`), `sessions`, `settings`, `audit_log`. Migration chỉ thêm mới.

## 13. Cài đặt chính sách (`policy`)
`absentCounts` (vắng không phép trừ buổi, mặc định bật), `refundPercent` (tỷ lệ hoàn khi thôi học, 100),
`maxDiscountPercent` (giảm tối đa không cần duyệt, 10), `holidays` (ngày nghỉ lễ bỏ qua khi sinh lịch).

## 14. Phần riêng HOLO Tutor
### Dữ liệu thêm (migration `0003_tutor`)
- `classes`: `kind` (`group` lớp nhóm · `private` gia sư 1-1), `grade` khối, `address` địa chỉ dạy tại nhà,
  `pay_flow` (`center` phụ huynh đóng trung tâm · `direct` phụ huynh trả thẳng gia sư), `referral_percent`.
- `students`: `grade`, `address`. `enrollments`: `trial` học thử, `free_sessions` số buổi học thử miễn phí đã dùng.
- `referral_fees`: phí giới thiệu gia sư (lớp, gia sư, cơ sở tính, %, số tiền, `open` / `paid` / `void`, hình thức
  `cash` / `transfer` / `payroll`, ngày thu, `pay_key` chống gửi trùng, phiếu thu chi liên kết, lý do hủy).
- `fee_notices`: nhật ký gửi phiếu báo học phí (học sinh, kỳ, số tiền, `print` / `copy`, người, giờ).
- Chính sách thêm: `monthBilling` (`prepaid` / `postpaid`, mặc định thu trước), `excusedDeductMax` (2),
  `trialSessions` (1), `referralPercent` (30).

| Mã | Tình huống | Xử lý |
|---|---|---|
| BR-34 | Lớp gia sư 1-1 | Bắt buộc địa chỉ dạy (`422`); sĩ số luôn 1 (học sinh thứ hai `409 CLASS_FULL`); không cần phòng; gia sư vẫn bị chặn trùng giờ (BR-02). Lớp nhóm luôn `pay_flow = center`, `referral_percent = 0` |
| BR-35 | Phụ huynh trả thẳng gia sư (`direct`) | Ghi danh, điểm danh, học phí tháng không lập khoản phải thu; buổi dạy tiền dạy = 0; trung tâm chỉ thu phí giới thiệu |
| BR-36 | Phí giới thiệu gia sư | Lớp 1-1 có gia sư, % > 0, có học sinh học **chính thức** → tự lập một khoản cho gia sư đó (không trùng theo lớp + gia sư). Cơ sở = học phí tháng đầu: lớp tháng = đơn giá tháng; theo buổi = đơn giá × số buổi từ ngày bắt đầu đến cùng ngày tháng sau (theo buổi đã xếp, chưa xếp thì theo lịch tuần); trọn khóa = giá khóa × buổi tháng đầu ÷ tổng buổi. Số tiền = cơ sở × % (làm tròn đồng). Đổi gia sư → khoản **chưa thu** của gia sư cũ tự hủy (lý do *Đổi gia sư*), lập khoản cho gia sư mới. Lập tay khi cần (quyền `fee.void`) |
| BR-37 | Thu phí giới thiệu | Quyền `fee.collect`; tiền mặt / chuyển khoản ghi một dòng *Thu khác* trong sổ thu chi hôm nay (vào kiểm két); trừ tiền công cần `payroll.manage`, ngày thu không thuộc kỳ đã chốt (`409 PERIOD_CLOSED`), bảng tiền công trừ cột *Phí giới thiệu*. Cùng `clientKey` → trả kết quả cũ; khoản đã thu thu lại `409`. Hủy cần lý do + `fee.void`; khoản đã thu thì hủy luôn dòng thu chi (ngày đã kiểm két → `409 DAY_CLOSED`) hoặc khoản trừ (kỳ chốt → `409`) |
| BR-38 | Học phí tháng, giảm trừ nghỉ có phép | Thu trước: lập đầu tháng (lúc ghi danh lập luôn tháng đầu), giảm trừ buổi **vắng có phép chưa học bù** của tháng trước; trả sau: không lập lúc ghi danh, lập cuối tháng, giảm trừ buổi nghỉ của chính tháng đó. Mỗi buổi = đơn giá tháng ÷ số buổi của tháng có buổi nghỉ; tối đa `excusedDeductMax` buổi; không vượt số tiền kỳ; ghi vào giảm giá kèm lý do *Giảm trừ n buổi nghỉ có phép tháng MM/YYYY* |
| BR-39 | Học thử | Ghi danh `trial`: số buổi = `trialSessions`, **không lập học phí**, không có phí giới thiệu; dùng hết buổi thử thì không còn trong danh sách điểm danh. *Chuyển chính thức*: từ hôm nay, các buổi đã học thử ghi vào `free_sessions` (không trừ gói), lập học phí như ghi danh mới (BR-10/21/23); chỉ chuyển được một lần |
| BR-40 | Phiếu báo học phí | Các dòng của kỳ = học phí tháng của kỳ + khoản khác lập trong tháng; *nợ (thừa) kỳ trước* = công nợ hiện tại − tổng dòng; *tổng cần đóng* = công nợ hiện tại. Kèm số buổi đã học / nghỉ trong tháng, tài khoản + nội dung chuyển khoản `HP <mã HS> <MMYYYY>`, VietQR khi in. Mỗi lần in / chép ghi `fee_notices`; danh sách theo kỳ hiện *Đã gửi / Chưa gửi* |
| BR-41 | Nhận xét cho phụ huynh | Tin nhắn buổi học: ngày giờ, chuyên cần, nội dung, bài tập, nhận xét riêng học sinh. Kết quả học tập 30 ngày: số buổi học / nghỉ, điểm kiểm tra, 3 nhận xét gần nhất. Báo cáo kỳ có số buổi thực học và học phí còn thiếu từng học sinh |
| BR-42 | Thông báo đổi / hủy lịch | Sau khi đổi lịch (BR-04) / hủy buổi (BR-05) hiện tin soạn sẵn: giờ cũ → giờ mới (đổi phòng thì ghi nơi học), hoặc nghỉ + buổi bù, lý do; sửa được rồi chép gửi nhóm phụ huynh |

Điểm danh nhanh (`/attendance`): danh sách buổi trong ngày (giáo viên / gia sư chỉ thấy buổi của mình — BR-30),
mỗi học sinh 4 nút lớn, *Tất cả có mặt*, lưu lại nhiều lần chỉ cập nhật (BR-12). Giáo viên đăng nhập vào thẳng màn này.

Học phí **theo buổi thực học**: lớp kiểu `session`, ghi danh *0 buổi mua trước* → mỗi buổi có mặt / muộn (và vắng
không phép nếu Cài đặt bật) tự lập một khoản (BR-16), buổi phép không tính.
