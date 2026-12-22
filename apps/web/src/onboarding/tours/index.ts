// SPDX-License-Identifier: GPL-3.0-or-later
// Nội dung các tour của HOLO Tutor. Chỉ là dữ liệu: câu tiếng Việt gốc (dịch ở ../i18n.ts) + tên data-tour.
// Thêm tour mới: viết một TourDef, thêm vào TOURS, gắn data-tour="..." vào JSX của màn tương ứng,
// thêm bản dịch tiếng Anh vào ../i18n.en.ts. onboarding.test.ts tự kiểm tra selector có trong mã nguồn.
// Quyền (perms) lấy theo menu ở components/Layout.tsx và ROLE_PERMISSIONS ở packages/shared/src/roles.ts.
import type { ChecklistItemDef, JourneyDef, TourDef } from '../types.ts';

const welcome: TourDef = {
  id: 'welcome',
  title: 'Chào mừng đến HOLO Tutor',
  screen: 'Tổng quan',
  summary: 'Làm quen menu, ngôn ngữ và danh sách việc cần làm.',
  routes: ['/dashboard'],
  steps: [
    {
      route: '/dashboard',
      title: 'Chào mừng đến HOLO Tutor',
      body: 'Hướng dẫn sẽ đi lần lượt qua các màn chính của lớp học thêm, trung tâm gia sư. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.',
    },
    {
      target: ['nav-main', 'nav-mobile-menu'],
      title: 'Menu chính',
      body: 'Điểm danh, lịch học, lớp, học sinh, học phí, tiền công... Bạn chỉ thấy các màn mà tài khoản được phép dùng; giáo viên, gia sư chỉ thấy điểm danh, lịch dạy và tiền công của mình.',
      side: 'right',
    },
    {
      target: 'lang-switch',
      optional: true,
      title: 'Tiếng Việt / English',
      body: 'Đổi ngôn ngữ giao diện ngay tại đây. Lưu riêng trên từng máy.',
      side: 'top',
    },
    {
      target: 'onb-checklist',
      route: '/dashboard',
      optional: true,
      title: 'Việc cần làm để bắt đầu',
      body: 'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu của trung tâm). Bấm một việc để được hướng dẫn từng bước.',
      side: 'bottom',
    },
    {
      target: 'onb-help',
      title: 'Cần trợ giúp?',
      body: 'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.',
      side: 'left',
    },
  ],
};

const centerInfo: TourDef = {
  id: 'center-info',
  title: 'Thông tin trung tâm',
  screen: 'Cài đặt trung tâm',
  summary: 'Tên, địa chỉ, số điện thoại, chính sách học phí, tài khoản nhận chuyển khoản.',
  routes: ['/settings'],
  perms: ['settings.manage'],
  steps: [
    {
      target: 'settings-shop',
      route: '/settings',
      title: 'Thông tin trung tâm',
      body: 'Điền tên, địa chỉ, số điện thoại. Các thông tin này hiện trên giao diện và in trên phiếu thu.',
      side: 'bottom',
    },
    {
      target: 'settings-policy',
      optional: true,
      title: 'Chính sách học phí và điểm danh',
      body: 'Vắng không phép có trừ buổi không, học phí tháng thu trước hay sau, số buổi nghỉ có phép được giảm trừ, số buổi học thử miễn phí, phí giới thiệu gia sư mặc định và các ngày nghỉ lễ khi sinh lịch.',
      side: 'top',
    },
    {
      target: 'settings-bank',
      optional: true,
      title: 'Tài khoản nhận chuyển khoản',
      body: 'Chọn ngân hàng và số tài khoản để phiếu thu và phiếu báo học phí hiện mã VietQR: phụ huynh quét là chuyển đúng số tiền.',
      side: 'top',
    },
    {
      target: 'settings-save',
      title: 'Lưu thay đổi',
      body: 'Bấm "Lưu thay đổi" sau khi sửa. Việc này trong danh sách tự đánh dấu xong khi đã có số điện thoại hoặc địa chỉ.',
      side: 'bottom',
    },
  ],
};

const catalog: TourDef = {
  id: 'catalog',
  title: 'Môn học và phòng',
  screen: 'Môn học & phòng',
  summary: 'Khai báo môn học (số buổi, học phí), phòng học và chi nhánh.',
  routes: ['/catalog'],
  perms: ['catalog.manage'],
  steps: [
    {
      target: 'catalog-tabs',
      route: '/catalog',
      title: 'Môn học, phòng học, chi nhánh',
      body: 'Ba thẻ để khai báo môn học (Toán, Văn, Tiếng Anh..., học phí theo tháng hoặc theo buổi), phòng học (sức chứa) và chi nhánh. Lớp nhỏ tại nhà chỉ cần một phòng.',
      side: 'bottom',
    },
    {
      target: 'catalog-add',
      title: 'Thêm mới',
      body: 'Bấm "+ Thêm" để tạo môn học, phòng hoặc chi nhánh theo thẻ đang mở. Giáo viên, gia sư thêm ở màn kế tiếp.',
      side: 'bottom',
    },
    {
      target: 'catalog-list',
      optional: true,
      title: 'Danh sách',
      body: 'Bấm vào một dòng để sửa. Môn học ngừng dùng thì tắt thay vì xóa, lịch sử lớp cũ vẫn giữ nguyên.',
      side: 'top',
    },
  ],
};

const staff: TourDef = {
  id: 'staff',
  title: 'Giáo viên và gia sư',
  screen: 'Giáo viên & gia sư',
  summary: 'Khai báo giáo viên, gia sư và đơn giá dạy để tính tiền công.',
  routes: ['/staff'],
  perms: ['catalog.manage'],
  steps: [
    {
      target: 'staff-add',
      route: '/staff',
      title: 'Thêm giáo viên, gia sư',
      body: 'Nhập tên, số điện thoại, đơn giá dạy theo buổi hoặc theo giờ. Tạo tài khoản đăng nhập khi gia sư cần tự điểm danh trên điện thoại.',
      side: 'bottom',
    },
    {
      target: 'staff-list',
      optional: true,
      title: 'Danh sách',
      body: 'Bấm vào một người để sửa. Người nghỉ thì bỏ chọn Đang làm, lịch sử dạy và tiền công vẫn giữ.',
      side: 'top',
    },
  ],
};

const classes: TourDef = {
  id: 'classes',
  title: 'Lớp học',
  screen: 'Lớp học',
  summary: 'Mở lớp nhóm hoặc lớp gia sư 1-1, sinh lịch theo tuần, ghi danh học sinh.',
  routes: ['/classes'],
  perms: ['class.manage'],
  steps: [
    {
      target: 'classes-new',
      route: '/classes',
      title: 'Mở lớp nhóm hoặc lớp gia sư 1-1',
      body: 'Lớp nhóm: chọn môn, khối, phòng, giáo viên và các buổi trong tuần. Lớp gia sư 1-1: thêm địa chỉ nhà học sinh, gia sư phụ trách, phụ huynh đóng tiền qua trung tâm hay trả thẳng gia sư và % phí giới thiệu. Phần mềm sinh lịch, bỏ qua ngày lễ, chặn trùng phòng và trùng giáo viên.',
      side: 'bottom',
    },
    {
      target: 'classes-filter',
      title: 'Tìm và lọc lớp',
      body: 'Lọc lớp nhóm hay gia sư 1-1, theo trạng thái và môn học; tìm theo mã lớp, tên, khối, giáo viên, học sinh.',
      side: 'bottom',
    },
    {
      target: 'classes-list',
      optional: true,
      title: 'Chi tiết lớp',
      body: 'Bấm vào một lớp để ghi danh học sinh (có học thử miễn phí), xem buổi học, đổi lịch, thêm buổi, bảo lưu, chuyển lớp, thôi học và theo dõi phí giới thiệu gia sư.',
      side: 'top',
    },
  ],
};

const students: TourDef = {
  id: 'students',
  title: 'Học sinh',
  screen: 'Học sinh',
  summary: 'Hồ sơ học sinh và phụ huynh, ghi danh, thu tiền.',
  routes: ['/students'],
  perms: ['student.view'],
  steps: [
    {
      target: 'students-add',
      route: '/students',
      optional: true,
      title: 'Thêm học sinh',
      body: 'Thêm học sinh tiềm năng ngay khi phụ huynh hỏi thông tin: tên, phụ huynh, số điện thoại, nguồn biết đến.',
      side: 'bottom',
    },
    {
      target: 'students-filter',
      route: '/students',
      title: 'Tìm học sinh',
      body: 'Tìm theo tên, mã hoặc số điện thoại; lọc theo trạng thái (tiềm năng, đang học, ngừng học).',
      side: 'bottom',
    },
    {
      target: 'students-list',
      optional: true,
      title: 'Hồ sơ học sinh',
      body: 'Bấm vào một học sinh để ghi danh, thu tiền (có mã VietQR), gửi phiếu báo học phí và kết quả học tập cho phụ huynh, xem điểm danh và công nợ.',
      side: 'top',
    },
  ],
};

const schedule: TourDef = {
  id: 'schedule',
  title: 'Lịch học và điểm danh',
  screen: 'Lịch học & điểm danh',
  summary: 'Xem buổi học trong tuần, điểm danh, ghi nội dung bài, xếp học bù.',
  routes: ['/schedule'],
  perms: ['class.view'],
  steps: [
    {
      target: 'schedule-week',
      route: '/schedule',
      title: 'Chọn tuần',
      body: 'Xem tuần trước, tuần sau hoặc quay về tuần này. Ngày hôm nay có viền màu.',
      side: 'bottom',
    },
    {
      target: 'schedule-filter',
      optional: true,
      title: 'Lọc theo giáo viên, phòng',
      body: 'Xem lịch của một giáo viên hoặc một phòng; bật "Hiện buổi đã hủy" khi cần.',
      side: 'bottom',
    },
    {
      target: 'schedule-session',
      optional: true,
      title: 'Điểm danh một buổi',
      body: 'Bấm vào buổi học: chọn có mặt, muộn, vắng có phép, vắng không phép cho từng học sinh, ghi nội dung bài và bài tập rồi "Lưu điểm danh". Số buổi còn lại tự trừ.',
      side: 'right',
    },
    {
      target: 'schedule-grid',
      title: 'Lịch trong tuần',
      body: 'Buổi xanh lá đã điểm danh, buổi màu chủ đạo chưa dạy, buổi đỏ đã hủy. Học sinh vắng có phép được xếp học bù vào buổi của lớp khác cùng khóa.',
      side: 'top',
    },
  ],
};

const attendance: TourDef = {
  id: 'attendance',
  title: 'Điểm danh nhanh',
  screen: 'Điểm danh',
  summary: 'Điểm danh buổi học trong ngày ngay trên điện thoại.',
  routes: ['/attendance'],
  perms: ['attendance.mark'],
  steps: [
    {
      target: 'attendance-day',
      route: '/attendance',
      title: 'Chọn ngày',
      body: 'Mặc định là hôm nay. Bấm ‹ › để xem hôm trước, hôm sau.',
      side: 'bottom',
    },
    {
      target: 'attendance-list',
      optional: true,
      title: 'Buổi học trong ngày',
      body: 'Bấm vào một buổi: chọn có mặt, muộn, vắng có phép, vắng không phép cho từng em (lớp đông thì bấm Tất cả có mặt), ghi nội dung bài, bài tập, nhận xét rồi Lưu điểm danh. Nhận xét chép gửi phụ huynh được.',
      side: 'top',
    },
  ],
};

const fees: TourDef = {
  id: 'fees',
  title: 'Học phí và công nợ',
  screen: 'Học phí',
  summary: 'Công nợ, phiếu thu, học phí tháng, phiếu báo học phí và phí giới thiệu gia sư.',
  routes: ['/fees'],
  perms: ['fee.view'],
  steps: [
    {
      target: 'fees-tabs',
      route: '/fees',
      title: 'Công nợ, phiếu thu, học phí tháng',
      body: 'Công nợ: ai còn nợ bao nhiêu. Phiếu thu, phiếu chi: in lại, hủy có lý do. Lập học phí tháng: tạo khoản phải thu cho các lớp theo tháng. Phiếu báo học phí: in hoặc chép tin nhắn gửi phụ huynh. Phí giới thiệu gia sư: thu phần trăm tháng đầu.',
      side: 'bottom',
    },
    {
      target: 'fees-debts',
      title: 'Ai còn nợ',
      body: 'Tìm học sinh, xem tổng nợ. Thu tiền ở hồ sơ học sinh (nút "Thu tiền"): tiền mặt, chuyển khoản VietQR hoặc thẻ, in phiếu 58/80 mm.',
      side: 'bottom',
    },
    {
      target: 'fees-export',
      title: 'Xuất Excel',
      body: 'Tải danh sách công nợ về máy để gọi nhắc phụ huynh hoặc gửi kế toán.',
      side: 'left',
    },
  ],
};

const cash: TourDef = {
  id: 'cash',
  title: 'Thu chi và kiểm két',
  screen: 'Thu chi',
  summary: 'Sổ quỹ tiền mặt theo ngày, phiếu thu chi khác, kiểm két cuối ngày.',
  routes: ['/cash'],
  perms: ['cash.manage'],
  steps: [
    {
      target: 'cash-book',
      route: '/cash',
      title: 'Sổ quỹ tiền mặt',
      body: 'Tiền mặt của phiếu thu học phí và phiếu hoàn phí tự vào sổ. Tồn đầu lấy từ lần kiểm két trước, cộng thu, trừ chi ra tồn cuối dự kiến. Dòng dưới cùng là tiền chuyển khoản trong ngày để đối chiếu sao kê.',
      side: 'right',
    },
    {
      target: 'cash-day',
      title: 'Chọn ngày',
      body: 'Mặc định là hôm nay. Chọn ngày khác để xem lại sổ quỹ và phiếu thu chi của ngày đó.',
      side: 'bottom',
    },
    {
      target: 'cash-entry',
      title: 'Phiếu thu, phiếu chi khác',
      body: 'Ghi các khoản ngoài học phí: bán giáo trình, mặt bằng, điện nước, tài liệu, marketing, ứng lương. Chọn nhóm có sẵn hoặc gõ nhóm khác.',
      side: 'bottom',
    },
    {
      target: 'cash-count',
      title: 'Kiểm két cuối ngày',
      body: 'Đếm tiền mặt thật trong két và nhập vào, phần mềm báo khớp, thừa hay thiếu so với sổ. Số đếm được là tồn đầu của ngày hôm sau.',
      side: 'bottom',
    },
    {
      target: 'cash-entries',
      title: 'Phiếu thu chi trong ngày',
      body: 'Các phiếu đã ghi trong ngày, có người ghi và cách trả. Ghi nhầm thì xóa và ghi lại.',
      side: 'top',
    },
  ],
};

const payroll: TourDef = {
  id: 'payroll',
  title: 'Tiền công',
  screen: 'Tiền công',
  summary: 'Tiền dạy theo buổi đã điểm danh, phí giới thiệu gia sư, lương cứng, thưởng, phạt, tạm ứng, chốt kỳ.',
  routes: ['/payroll'],
  steps: [
    {
      target: 'payroll-table',
      route: '/payroll',
      title: 'Tiền công từng người',
      body: 'Còn nhận = tiền dạy + lương cứng + thưởng − phạt − tạm ứng − phí giới thiệu. Tiền dạy tính theo buổi đã điểm danh với đơn giá lúc dạy; lớp gia sư do trung tâm giới thiệu thì trừ phí giới thiệu theo tỷ lệ của lớp. Giáo viên, gia sư chỉ thấy dòng của mình.',
      side: 'top',
    },
    {
      target: 'payroll-period',
      title: 'Chọn kỳ',
      body: 'Chọn tháng này, tháng trước hoặc khoảng ngày tùy ý để xem tiền công.',
      side: 'bottom',
    },
    {
      target: 'payroll-actions',
      title: 'Điều chỉnh, in, xuất Excel',
      body: 'Quản lý ghi thưởng, phạt, tạm ứng cho từng người. In bảng hoặc tải Excel để trả lương. Cuối kỳ chủ bấm Chốt kỳ: điểm danh, lịch học và các khoản tiền công trong kỳ không sửa được nữa, muốn sửa phải mở chốt có lý do.',
      side: 'bottom',
    },
    {
      target: 'payroll-items',
      optional: true,
      title: 'Khoản điều chỉnh trong kỳ',
      body: 'Danh sách thưởng, phạt, tạm ứng đã ghi, có ngày và người ghi. Xóa được khi kỳ chưa chốt.',
      side: 'top',
    },
  ],
};

const reports: TourDef = {
  id: 'reports',
  title: 'Báo cáo',
  screen: 'Báo cáo',
  summary: 'Thực thu, ghi danh mới, chuyên cần, công nợ; in và xuất Excel.',
  routes: ['/dashboard'],
  perms: ['report.view'],
  steps: [
    {
      target: 'reports-filter',
      route: '/dashboard',
      title: 'Chọn kỳ báo cáo',
      body: 'Hôm nay, tuần này, tháng này, tháng trước hoặc khoảng ngày tùy ý.',
      side: 'bottom',
    },
    {
      target: 'reports-stats',
      optional: true,
      title: 'Số liệu chính',
      body: 'Đã thu, ghi danh mới, chuyên cần, công nợ hiện tại. Bên dưới là thực thu theo ngày, sĩ số theo lớp và số buổi dạy của giáo viên.',
      side: 'bottom',
    },
    {
      target: 'reports-export',
      title: 'In và xuất Excel',
      body: 'In báo cáo hoặc tải file Excel để lưu trữ, gửi kế toán.',
      side: 'left',
    },
  ],
};

export const TOURS: TourDef[] = [welcome, centerInfo, catalog, staff, classes, students, schedule, attendance, fees, cash, payroll, reports];

/**
 * Hành trình đầy đủ theo thứ tự nghiệp vụ lớp học thêm, gia sư: chuẩn bị (thông tin, môn học, phòng) → giáo viên, gia sư
 * → mở lớp → học sinh, ghi danh → lịch học → điểm danh → học phí → thu chi → tiền công → báo cáo. Màn không có quyền thì tự bỏ qua
 * (giáo viên / gia sư: Tổng quan → Lịch học → Điểm danh → Tiền công).
 */
export const FULL_JOURNEY: JourneyDef = {
  id: 'journey-full',
  title: 'Hướng dẫn đầy đủ',
  summary: 'Đi lần lượt qua các màn chính, từ chuẩn bị lớp, khai báo gia sư, mở lớp, ghi danh tới điểm danh, thu học phí và xem báo cáo.',
  tourIds: ['welcome', 'center-info', 'catalog', 'staff', 'classes', 'students', 'schedule', 'attendance', 'fees', 'cash', 'payroll', 'reports'],
  autoStartRoles: ['owner'],
};
export const JOURNEYS: JourneyDef[] = [FULL_JOURNEY];

/** Checklist người mới (chỉ hiện cho chủ trung tâm, xem CHECKLIST_PERM). Mọi việc tính từ dữ liệu thật (facts.ts). */
export const CHECKLIST: ChecklistItemDef[] = [
  { id: 'center-info', title: 'Điền thông tin trung tâm', tourId: 'center-info', fact: 'centerInfo' },
  { id: 'first-course', title: 'Tạo môn học đầu tiên', tourId: 'catalog', fact: 'hasCourse' },
  { id: 'first-class', title: 'Mở lớp đầu tiên', tourId: 'classes', fact: 'hasClass' },
  { id: 'first-enroll', title: 'Ghi danh học sinh vào lớp', tourId: 'students', fact: 'hasEnrollment' },
  { id: 'attendance', title: 'Điểm danh buổi học đầu tiên', tourId: 'attendance', fact: 'hasAttendance' },
  { id: 'first-payment', title: 'Thu học phí đầu tiên', tourId: 'fees', fact: 'hasPayment' },
];

/** Quyền cần có để thấy checklist người mới (chủ trung tâm). */
export const CHECKLIST_PERM = 'settings.manage';
