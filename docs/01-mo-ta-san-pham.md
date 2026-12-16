# 01 · Mô tả sản phẩm — HOLO Tutor

**HOLO Tutor** — phần mềm quản lý **lớp học thêm và gia sư**: giáo viên tự mở lớp ở nhà, nhóm lớp nhỏ theo môn
và khối, trung tâm gia sư ghép gia sư dạy 1-1 tại nhà học sinh. Từ hồ sơ học sinh / phụ huynh, xếp lớp, lịch
cố định hoặc linh hoạt, điểm danh nhanh trên điện thoại, học thử, học bù, thu học phí theo buổi thực học hoặc
theo tháng, gửi phiếu báo học phí và nhận xét cho phụ huynh, đến lương giáo viên / gia sư theo buổi và phí
giới thiệu gia sư.

Thuộc bộ sản phẩm HOLO, dựng từ khuôn HOLO Center (nhóm giáo dục): chạy **offline trên một máy Windows**
(điện thoại của giáo viên vào qua Wi‑Fi) hoặc **trên VPS** gắn tên miền; giao diện Việt / Anh, sáng / tối;
mã nguồn mở GPL‑3.0‑or‑later.

## Vấn đề
- Lớp học thêm ghi sổ tay: không nhớ em nào nghỉ buổi nào, tháng này đóng bao nhiêu, ai còn nợ.
- Thu theo buổi thực học hay theo tháng có trừ buổi nghỉ: cuối tháng ngồi đếm, nhắn từng phụ huynh rất mất công.
- Trung tâm gia sư: ghép gia sư về nhà học sinh, gia sư nộp phí nhận lớp (% tháng đầu) — dễ quên thu, khó
  đối chiếu; gia sư dạy trùng giờ hai nhà.
- Phụ huynh muốn biết con học gì, bài tập gì, có đi học không; báo đổi lịch phải gõ lại mỗi lần.

## Giải pháp
1. **Lớp nhóm theo môn + khối** và **lớp gia sư 1-1** (địa chỉ dạy, gia sư được ghép, lịch tuần cố định,
   thêm buổi linh hoạt), chặn trùng giờ giáo viên / gia sư và trùng phòng.
2. **Điểm danh nhanh trên điện thoại**: danh sách buổi trong ngày của giáo viên, chạm có mặt / muộn / phép /
   vắng, ghi nội dung, bài tập, nhận xét; lưu lại nhiều lần không trùng.
3. **Học phí**: theo buổi thực học (trả sau từng buổi hoặc mua gói buổi), theo tháng (thu trước / trả sau, giảm
   trừ buổi nghỉ có phép theo quy định), trọn khóa; học thử miễn phí; bảo lưu, chuyển lớp, thôi học + hoàn phí;
   công nợ, phiếu thu chống gửi trùng.
4. **Phụ huynh**: phiếu báo học phí (in A5 có VietQR hoặc chép tin nhắn Zalo, lưu nhật ký đã gửi), nhận xét
   buổi học, kết quả học tập / điểm kiểm tra, thông báo đổi / hủy lịch soạn sẵn.
5. **Tiền công & phí giới thiệu**: lương giáo viên / gia sư theo buổi đã dạy; lớp phụ huynh trả thẳng gia sư
   thì trung tâm không trả lương; phí giới thiệu gia sư = % học phí tháng đầu, thu tiền mặt / chuyển khoản / trừ
   tiền công.

Cộng phần **kiểm soát chung** của bộ HOLO: phân quyền theo vai trò và chi nhánh, nhật ký người / thời điểm /
lý do sửa hủy giảm giá, chứng từ đã chốt chỉ điều chỉnh bằng chứng từ liên kết, chống gửi trùng khi mất
mạng, tìm kiếm lọc, xuất Excel, sao lưu, kiểm két cuối ngày, chốt kỳ lương.

## Người dùng
| Vai trò | Việc chính |
|---|---|
| Chủ lớp / trung tâm | Toàn quyền, cài đặt chính sách, chốt lương, báo cáo |
| Quản lý | Lớp, lịch, học sinh, học phí, giảm giá lớn, hoàn phí, hủy phí giới thiệu, báo cáo |
| Giáo vụ / điều phối gia sư | Tiếp nhận học sinh, ghép gia sư, xếp lớp, lịch, điểm danh, học thử, học bù |
| Kế toán / thu ngân | Thu học phí, phí giới thiệu, phiếu báo, công nợ, thu chi, kiểm két |
| Giáo viên / gia sư | Điểm danh nhanh buổi của mình, nhận xét, xem tiền công của mình |

Lớp nhỏ một người làm hết thì chỉ cần tài khoản chủ; chi nhánh ẩn khi chỉ có một chi nhánh.

## Ngoài phạm vi bản 0.1
- Gửi Zalo / SMS tự động (bản 0.1 soạn sẵn tin để chép gửi tay).
- Cổng phụ huynh tự xem lịch, điểm danh, học phí; gia sư tự nhận lớp trên web.
- Kho gia sư (hồ sơ, bằng cấp, khu vực) và đăng tin tìm gia sư.
- Học trực tuyến, kết nối ngân hàng tự xác nhận chuyển khoản.
