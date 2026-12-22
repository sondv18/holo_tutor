// SPDX-License-Identifier: GPL-3.0-or-later
// Bản dịch tiếng Anh của module Hướng dẫn. Khóa = câu tiếng Việt gốc (như packages/shared/src/i18n/en).
// Để riêng trong module để chép sang app HOLO khác chỉ cần chép cả thư mục onboarding/.
const en: Record<string, string> = {
  // Giao diện chung
  'Hướng dẫn': 'Guide',
  'Hướng dẫn màn này': 'Guide for this screen',
  'Tiếp': 'Next',
  'Trước': 'Back',
  'Xong': 'Done',
  'Đóng': 'Close',
  'Bước {current}/{total}': 'Step {current}/{total}',
  'Xem': 'Start',
  'Xem lại': 'Replay',
  'Đã xem': 'Viewed',
  'Có cập nhật': 'Updated',
  'Mới': 'New',
  'Tất cả hướng dẫn': 'All guides',
  'Hướng dẫn từng bước': 'Step-by-step guides',
  'Bấm "Xem" để được chỉ từng bước ngay trên màn hình. Chỉ liệt kê các màn tài khoản của bạn được dùng.':
    'Click "Start" for an on-screen walkthrough. Only screens your account can use are listed.',
  'Hiện lại hướng dẫn cho người mới': 'Show beginner guides again',
  'Đã bật lại hướng dẫn cho người mới.': 'Beginner guides are back on.',
  'Bật hướng dẫn và mẹo trên màn hình': 'Show on-screen guides and tips',
  'Tắt thì không tự hiện hướng dẫn, ẩn nút ❓ và danh sách việc cần làm. Lưu riêng trên máy này cho tài khoản của bạn.':
    'When off, guides no longer start on their own and the ❓ button and to-do list are hidden. Saved on this device for your account.',
  'Hướng dẫn đang tắt. Bật lại để dùng nút ❓ và danh sách việc cần làm.': 'Guides are turned off. Turn them on to use the ❓ button and the to-do list.',
  'Hướng dẫn đã bị tắt khi đóng gói phần mềm.': 'Guides were disabled when this build was made.',
  'Hướng dẫn nhanh (văn bản)': 'Quick guide (text)',
  'Bản hướng dẫn dạng chữ hiện có bằng tiếng Việt.': 'The text guide is currently available in Vietnamese only.',
  'Không mở được hướng dẫn trên màn này.': 'Could not open the guide on this screen.',
  'Màn này chưa có hướng dẫn từng bước. Xem tất cả hướng dẫn?': 'This screen has no walkthrough yet. See all guides?',
  // Checklist
  'Việc cần làm để bắt đầu': 'Getting started',
  'Bấm một việc để được hướng dẫn từng bước.': 'Click a task for a step-by-step walkthrough.',
  '{done}/{total} việc': '{done}/{total} tasks',
  'Thu gọn': 'Collapse',
  'Mở rộng': 'Expand',
  'Ẩn': 'Hide',
  'Hiện danh sách việc cần làm': 'Show the to-do list',
  'Đã ẩn danh sách việc cần làm. Mở lại ở trang Hướng dẫn.': 'To-do list hidden. Reopen it from the Guide page.',
  'Tuyệt vời! Bạn đã hoàn thành các bước bắt đầu.': 'Great! You have finished getting started.',
  'Điền thông tin trung tâm': 'Fill in center details',
  'Tạo môn học đầu tiên': 'Create your first course',
  'Mở lớp đầu tiên': 'Open your first class',
  'Ghi danh học sinh vào lớp': 'Enroll a student in a class',
  'Điểm danh buổi học đầu tiên': 'Take attendance for the first session',
  'Thu học phí đầu tiên': 'Collect the first tuition payment',
  // Tour: Chào mừng
  'Chào mừng đến HOLO Tutor': 'Welcome to HOLO Tutor',
  'Làm quen menu, ngôn ngữ và danh sách việc cần làm.': 'Get to know the menu, languages and the to-do list.',
  'Hướng dẫn sẽ đi lần lượt qua các màn chính của trung tâm. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.':
    'This guide walks through the main screens of your center. Click "Next" to continue, "Skip" to stop; reopen and continue anytime from Guide.',
  'Menu chính': 'Main menu',
  'Lịch học, lớp, học sinh, học phí, tiền công... Bạn chỉ thấy các màn mà tài khoản được phép dùng; giáo viên chỉ thấy lịch dạy và tiền công của mình.':
    'Schedule, classes, students, tuition, teacher pay... You only see the screens your account may use; teachers see only their own schedule and pay.',
  'Tiếng Việt / English': 'Vietnamese / English',
  'Đổi ngôn ngữ giao diện ngay tại đây. Lưu riêng trên từng máy.': 'Switch the interface language here. Saved separately on each device.',
  'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu của trung tâm). Bấm một việc để được hướng dẫn từng bước.':
    'Six tasks that tick themselves off when done (based on your center data). Click a task for a step-by-step walkthrough.',
  'Cần trợ giúp?': 'Need help?',
  'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.':
    'The ❓ button in the corner runs the guide from the current screen to the end, or just this screen. The Guide page in the menu replays everything or continues where you left off.',
  // Tour: Cài đặt trung tâm
  'Thông tin trung tâm': 'Center details',
  'Cài đặt trung tâm': 'Center settings',
  'Tên, địa chỉ, số điện thoại, chính sách học phí, tài khoản nhận chuyển khoản.': 'Name, address, phone, tuition policy, bank account for transfers.',
  'Điền tên, địa chỉ, số điện thoại. Các thông tin này hiện trên giao diện và in trên phiếu thu.':
    'Fill in the name, address and phone number. They appear in the app and on printed receipts.',
  'Chính sách học phí và điểm danh': 'Tuition and attendance policy',
  'Vắng không phép có trừ buổi không, tỷ lệ hoàn khi thôi học, mức giảm giá tối đa của giáo vụ / thu ngân và các ngày nghỉ lễ khi sinh lịch.':
    'Whether unexcused absences use up a session, the refund rate on withdrawal, the maximum discount for academic staff / cashiers, and holidays skipped when generating schedules.',
  'Tài khoản nhận chuyển khoản': 'Bank account for transfers',
  'Chọn ngân hàng và số tài khoản để phiếu thu hiện mã VietQR: phụ huynh quét là chuyển đúng số tiền.':
    'Choose the bank and account number so receipts show a VietQR code: parents scan it and transfer the exact amount.',
  'Lưu thay đổi': 'Save changes',
  'Bấm "Lưu thay đổi" sau khi sửa. Việc này trong danh sách tự đánh dấu xong khi đã có số điện thoại hoặc địa chỉ.':
    'Click "Save changes" after editing. This task ticks itself off once a phone number or address is set.',
  // Tour: Môn học và phòng
  'Môn học và phòng': 'Courses and rooms',
  'Môn học & phòng': 'Courses & rooms',
  'Khai báo môn học (số buổi, học phí), phòng học và chi nhánh.': 'Set up courses (sessions, tuition), classrooms and branches.',
  'Môn học, phòng học, chi nhánh': 'Courses, rooms, branches',
  'Ba thẻ để khai báo môn học (số buổi, thời lượng, học phí trọn khóa / theo tháng / theo buổi), phòng học (sức chứa) và chi nhánh.':
    'Three tabs to set up courses (sessions, length, tuition per course / month / session), classrooms (capacity) and branches.',
  'Thêm mới': 'Add new',
  'Bấm "+ Thêm" để tạo môn học, phòng hoặc chi nhánh theo thẻ đang mở. Giáo viên thêm ở mục Nhân sự.':
    'Click "+ Add" to create a course, room or branch for the open tab. Teachers are added under Staff.',
  'Danh sách': 'List',
  'Bấm vào một dòng để sửa. Môn học ngừng dùng thì tắt thay vì xóa, lịch sử lớp cũ vẫn giữ nguyên.':
    'Click a row to edit. Turn off a course you no longer run instead of deleting it; past classes stay intact.',
  // Tour: Lớp học
  'Lớp học': 'Classes',
  'Mở lớp, sinh lịch theo tuần, ghi danh học sinh vào lớp.': 'Open classes, generate weekly schedules, enroll students.',
  'Mở lớp mới': 'Open a new class',
  'Chọn môn học, phòng, giáo viên, ngày khai giảng và các buổi trong tuần. Phần mềm sinh lịch cả khóa, bỏ qua ngày lễ và chặn trùng phòng, trùng giáo viên.':
    'Choose the course, room, teacher, start date and weekly slots. The app generates the whole schedule, skips holidays and blocks room or teacher clashes.',
  'Tìm và lọc lớp': 'Find and filter classes',
  'Tìm theo mã lớp, tên, giáo viên; lọc theo trạng thái và môn học.': 'Search by class code, name or teacher; filter by status and course.',
  'Chi tiết lớp': 'Class details',
  'Bấm vào một lớp để ghi danh học sinh, xem buổi học, đổi lịch, thêm buổi, bảo lưu, chuyển lớp hoặc thôi học.':
    'Click a class to enroll students, view sessions, reschedule, add sessions, pause, transfer or withdraw students.',
  // Tour: Học sinh
  'Học sinh': 'Students',
  'Hồ sơ học sinh và phụ huynh, ghi danh, thu tiền.': 'Student and parent records, enrollment, payments.',
  'Thêm học sinh': 'Add a student',
  'Thêm học sinh tiềm năng ngay khi phụ huynh hỏi thông tin: tên, phụ huynh, số điện thoại, nguồn biết đến.':
    'Add a prospective student as soon as a parent enquires: name, parent, phone, how they heard of you.',
  'Tìm học sinh': 'Find a student',
  'Tìm theo tên, mã hoặc số điện thoại; lọc theo trạng thái (tiềm năng, đang học, ngừng học).':
    'Search by name, code or phone; filter by status (prospect, studying, stopped).',
  'Hồ sơ học sinh': 'Student record',
  'Bấm vào một học sinh để ghi danh vào lớp, thu tiền (có mã VietQR), xem điểm danh, kết quả kiểm tra và công nợ.':
    'Click a student to enroll them in a class, collect payment (with VietQR), and see attendance, test results and balance.',
  // Tour: Lịch học và điểm danh
  'Lịch học và điểm danh': 'Schedule and attendance',
  'Lịch học & điểm danh': 'Schedule & attendance',
  'Xem buổi học trong tuần, điểm danh, ghi nội dung bài, xếp học bù.': 'See the week\'s sessions, take attendance, log lessons, arrange make-ups.',
  'Chọn tuần': 'Pick a week',
  'Xem tuần trước, tuần sau hoặc quay về tuần này. Ngày hôm nay có viền màu.': 'Go to the previous or next week, or back to this week. Today has a colored border.',
  'Lọc theo giáo viên, phòng': 'Filter by teacher or room',
  'Xem lịch của một giáo viên hoặc một phòng; bật "Hiện buổi đã hủy" khi cần.': 'See one teacher\'s or one room\'s schedule; tick "Show cancelled sessions" when needed.',
  'Điểm danh một buổi': 'Take attendance',
  'Bấm vào buổi học: chọn có mặt, muộn, vắng có phép, vắng không phép cho từng học sinh, ghi nội dung bài và bài tập rồi "Lưu điểm danh". Số buổi còn lại tự trừ.':
    'Click a session: mark each student present, late, excused or unexcused, log the lesson and homework, then "Save attendance". Remaining sessions update automatically.',
  'Lịch trong tuần': 'This week\'s schedule',
  'Buổi xanh lá đã điểm danh, buổi màu chủ đạo chưa dạy, buổi đỏ đã hủy. Học sinh vắng có phép được xếp học bù vào buổi của lớp khác cùng khóa.':
    'Green sessions are done, accent-colored ones are upcoming, red ones are cancelled. Students with an excused absence can make it up in another class of the same subject.',
  // Tour: Học phí
  'Học phí và công nợ': 'Tuition and balances',
  'Học phí': 'Tuition',
  'Công nợ từng học sinh, phiếu thu / phiếu chi, lập học phí tháng.': 'Each student\'s balance, receipts / refunds, monthly tuition.',
  'Công nợ, phiếu thu, học phí tháng': 'Balances, receipts, monthly tuition',
  'Công nợ: ai còn nợ bao nhiêu. Phiếu thu, phiếu chi: in lại, hủy có lý do. Lập học phí tháng: tạo khoản phải thu cho các lớp học theo tháng.':
    'Balances: who owes how much. Receipts and refunds: reprint, void with a reason. Monthly tuition: create charges for monthly-billed classes.',
  'Ai còn nợ': 'Who still owes',
  'Tìm học sinh, xem tổng nợ. Thu tiền ở hồ sơ học sinh (nút "Thu tiền"): tiền mặt, chuyển khoản VietQR hoặc thẻ, in phiếu 58/80 mm.':
    'Find a student and see the total owed. Collect payment from the student record ("Collect" button): cash, VietQR transfer or card, with 58/80 mm receipts.',
  'Xuất Excel': 'Export to Excel',
  'Tải danh sách công nợ về máy để gọi nhắc phụ huynh hoặc gửi kế toán.': 'Download the balance list to remind parents or send to your accountant.',
  // Tour: Thu chi, Tiền công
  'Thu chi và kiểm két': 'Cash book and till count',
  'Thu chi': 'Cash book',
  'Sổ quỹ tiền mặt theo ngày, phiếu thu chi khác, kiểm két cuối ngày.': 'Daily cash book, other income and expenses, end-of-day till count.',
  'Sổ quỹ tiền mặt': 'Cash book',
  'Tiền mặt của phiếu thu học phí và phiếu hoàn phí tự vào sổ. Tồn đầu lấy từ lần kiểm két trước, cộng thu, trừ chi ra tồn cuối dự kiến. Dòng dưới cùng là tiền chuyển khoản trong ngày để đối chiếu sao kê.':
    'Cash from tuition receipts and refunds is recorded automatically. Opening balance comes from the last till count; add income, subtract expenses to get the expected closing balance. The bottom line shows the day\'s transfers to match against your bank statement.',
  'Mặc định là hôm nay. Chọn ngày khác để xem lại sổ quỹ và phiếu thu chi của ngày đó.':
    'Today by default. Pick another day to review its cash book and entries.',
  'Phiếu thu, phiếu chi khác': 'Other income and expenses',
  'Ghi các khoản ngoài học phí: bán giáo trình, mặt bằng, điện nước, tài liệu, marketing, ứng lương. Chọn nhóm có sẵn hoặc gõ nhóm khác.':
    'Record anything besides tuition: textbook sales, rent, utilities, materials, marketing, salary advances. Pick a preset group or type your own.',
  'Kiểm két cuối ngày': 'End-of-day till count',
  'Đếm tiền mặt thật trong két và nhập vào, phần mềm báo khớp, thừa hay thiếu so với sổ. Số đếm được là tồn đầu của ngày hôm sau.':
    'Count the actual cash in the till and enter it; the software shows whether it matches, is over or short against the book. The counted amount becomes the next day\'s opening balance.',
  'Phiếu thu chi trong ngày': 'Today\'s entries',
  'Các phiếu đã ghi trong ngày, có người ghi và cách trả. Ghi nhầm thì xóa và ghi lại.':
    'Entries recorded for the day, with who recorded them and the payment method. Delete and re-enter a mistake.',
  'Tiền công': 'Teacher pay',
  'Tiền dạy theo buổi đã điểm danh, phí giới thiệu gia sư, lương cứng, thưởng, phạt, tạm ứng, chốt kỳ.':
    'Teaching pay from attended sessions, tutor referral fees, base salary, bonuses, penalties, advances, closing a period.',
  'Tiền công từng người': 'Pay per person',
  'Còn nhận = tiền dạy + lương cứng + thưởng − phạt − tạm ứng − phí giới thiệu. Tiền dạy tính theo buổi đã điểm danh với đơn giá lúc dạy; lớp gia sư do trung tâm giới thiệu thì trừ phí giới thiệu theo tỷ lệ của lớp. Giáo viên, gia sư chỉ thấy dòng của mình.':
    'Net pay = teaching pay + base salary + bonuses − penalties − advances − referral fees. Teaching pay counts attended sessions at the rate in effect when taught; for tutoring jobs the center referred, the class referral percentage is deducted. Teachers and tutors only see their own row.',
  'Chọn kỳ': 'Pick a period',
  'Chọn tháng này, tháng trước hoặc khoảng ngày tùy ý để xem tiền công.': 'Choose this month, last month or any date range to see pay.',
  'Điều chỉnh, in, xuất Excel': 'Adjust, print, export',
  'Quản lý ghi thưởng, phạt, tạm ứng cho từng người. In bảng hoặc tải Excel để trả lương. Cuối kỳ chủ bấm Chốt kỳ: điểm danh, lịch học và các khoản tiền công trong kỳ không sửa được nữa, muốn sửa phải mở chốt có lý do.':
    'Managers record bonuses, penalties and advances per person. Print the table or download Excel to pay staff. At period end the owner clicks Close period: attendance, schedules and pay items in the period are locked; reopening requires a reason.',
  'Khoản điều chỉnh trong kỳ': 'Adjustments this period',
  'Danh sách thưởng, phạt, tạm ứng đã ghi, có ngày và người ghi. Xóa được khi kỳ chưa chốt.':
    'Bonuses, penalties and advances recorded, with date and who recorded them. Can be deleted while the period is open.',
  // Tour: Báo cáo
  'Báo cáo': 'Reports',
  'Thực thu, ghi danh mới, chuyên cần, công nợ; in và xuất Excel.': 'Collections, new enrollments, attendance, balances; print and export to Excel.',
  'Chọn kỳ báo cáo': 'Pick a period',
  'Hôm nay, tuần này, tháng này, tháng trước hoặc khoảng ngày tùy ý.': 'Today, this week, this month, last month or any date range.',
  'Số liệu chính': 'Key figures',
  'Đã thu, ghi danh mới, chuyên cần, công nợ hiện tại. Bên dưới là thực thu theo ngày, sĩ số theo lớp và số buổi dạy của giáo viên.':
    'Collected, new enrollments, attendance, current balances. Below: daily collections, class sizes and teachers\' sessions.',
  'In và xuất Excel': 'Print and export',
  'In báo cáo hoặc tải file Excel để lưu trữ, gửi kế toán.': 'Print the report or download an Excel file to keep or send to your accountant.',
  'Có gì mới': "What's new",
  // Hành trình
  'Hướng dẫn đầy đủ': 'Complete walkthrough',
  'Đi lần lượt qua các màn chính, từ chuẩn bị trung tâm, mở lớp, ghi danh tới điểm danh, thu học phí và xem báo cáo.':
    'Goes through the main screens in order: setting up your center, opening classes, enrolling, taking attendance, collecting tuition and reading reports.',
  'Tổng quan': 'Overview',
  'Tiếp: {screen} →': 'Next: {screen} →',
  'Màn {screen}/{screens} · Bước {current}/{total}': 'Screen {screen}/{screens} · Step {current}/{total}',
  'Bỏ qua': 'Skip',
  'Dừng hướng dẫn': 'Stop the guide',
  'Xem toàn bộ từ đầu': 'Start from the beginning',
  'Tiếp tục từ chỗ dừng': 'Continue where you left off',
  'Đang dừng ở: {screen}': 'Stopped at: {screen}',
  'Từ màn này đến hết': 'From this screen to the end',
  'Chỉ màn này': 'This screen only',
  'Hướng dẫn theo từng màn': 'Guides by screen',
  'Xem lại một màn riêng lẻ.': 'Replay a single screen.',
  'Chạy liền mạch qua {n} màn; màn tài khoản của bạn không dùng sẽ tự bỏ qua.': 'Runs through {n} screens in one go; screens your account cannot use are skipped.',
  // HOLO Tutor
  'Hướng dẫn sẽ đi lần lượt qua các màn chính của lớp học thêm, trung tâm gia sư. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.': 'The guide walks you through the main screens for tutoring classes and tutor centers. Press "Next" to continue, "Skip" to stop; reopen and continue any time from Guide.',
  'Điểm danh, lịch học, lớp, học sinh, học phí, tiền công... Bạn chỉ thấy các màn mà tài khoản được phép dùng; giáo viên, gia sư chỉ thấy điểm danh, lịch dạy và tiền công của mình.': 'Attendance, schedule, classes, students, fees, pay... You only see the screens your account may use; teachers and tutors only see attendance, their own schedule and pay.',
  'Vắng không phép có trừ buổi không, học phí tháng thu trước hay sau, số buổi nghỉ có phép được giảm trừ, số buổi học thử miễn phí, phí giới thiệu gia sư mặc định và các ngày nghỉ lễ khi sinh lịch.': 'Whether unexcused absences use up a session, monthly fees billed in advance or after, how many excused absences are deducted, free trial sessions, the default tutor placement fee and holidays skipped when generating the schedule.',
  'Chọn ngân hàng và số tài khoản để phiếu thu và phiếu báo học phí hiện mã VietQR: phụ huynh quét là chuyển đúng số tiền.': 'Pick the bank and account number so receipts and fee notices show a VietQR code: parents scan it to transfer the exact amount.',
  'Ba thẻ để khai báo môn học (Toán, Văn, Tiếng Anh..., học phí theo tháng hoặc theo buổi), phòng học (sức chứa) và chi nhánh. Lớp nhỏ tại nhà chỉ cần một phòng.': 'Three tabs to set up subjects (Math, Literature, English..., fee per month or per session), rooms (capacity) and branches. A small class at home needs just one room.',
  'Bấm "+ Thêm" để tạo môn học, phòng hoặc chi nhánh theo thẻ đang mở. Giáo viên, gia sư thêm ở màn kế tiếp.': 'Press "+ Add" to create a subject, room or branch for the open tab. Teachers and tutors are added on the next screen.',
  'Giáo viên và gia sư': 'Teachers and tutors',
  'Khai báo giáo viên, gia sư và đơn giá dạy để tính tiền công.': 'Add teachers and tutors with their teaching rate for pay.',
  'Thêm giáo viên, gia sư': 'Add a teacher or tutor',
  'Nhập tên, số điện thoại, đơn giá dạy theo buổi hoặc theo giờ. Tạo tài khoản đăng nhập khi gia sư cần tự điểm danh trên điện thoại.': 'Enter name, phone and the rate per session or per hour. Create a login when a tutor needs to take attendance on their phone.',
  'Bấm vào một người để sửa. Người nghỉ thì bỏ chọn Đang làm, lịch sử dạy và tiền công vẫn giữ.': 'Click a person to edit. When someone leaves, untick Working; their teaching history and pay are kept.',
  'Mở lớp nhóm hoặc lớp gia sư 1-1, sinh lịch theo tuần, ghi danh học sinh.': 'Open group classes or 1-on-1 tutoring, generate the weekly schedule, enroll students.',
  'Mở lớp nhóm hoặc lớp gia sư 1-1': 'Open a group class or 1-on-1 tutoring',
  'Lớp nhóm: chọn môn, khối, phòng, giáo viên và các buổi trong tuần. Lớp gia sư 1-1: thêm địa chỉ nhà học sinh, gia sư phụ trách, phụ huynh đóng tiền qua trung tâm hay trả thẳng gia sư và % phí giới thiệu. Phần mềm sinh lịch, bỏ qua ngày lễ, chặn trùng phòng và trùng giáo viên.': 'Group class: pick subject, grade, room, teacher and weekly sessions. 1-on-1 tutoring: add the student\'s home address, the assigned tutor, whether parents pay the center or the tutor directly, and the placement fee %. The schedule is generated, skipping holidays and blocking room and teacher clashes.',
  'Lọc lớp nhóm hay gia sư 1-1, theo trạng thái và môn học; tìm theo mã lớp, tên, khối, giáo viên, học sinh.': 'Filter group classes or 1-on-1 tutoring, by status and subject; search by class code, name, grade, teacher, student.',
  'Bấm vào một lớp để ghi danh học sinh (có học thử miễn phí), xem buổi học, đổi lịch, thêm buổi, bảo lưu, chuyển lớp, thôi học và theo dõi phí giới thiệu gia sư.': 'Click a class to enroll students (free trial available), see sessions, reschedule, add sessions, pause, transfer, withdraw and track the tutor placement fee.',
  'Bấm vào một học sinh để ghi danh, thu tiền (có mã VietQR), gửi phiếu báo học phí và kết quả học tập cho phụ huynh, xem điểm danh và công nợ.': 'Click a student to enroll, take payment (with VietQR), send fee notices and progress reports to parents, see attendance and balance.',
  'Điểm danh nhanh': 'Quick attendance',
  'Điểm danh buổi học trong ngày ngay trên điện thoại.': 'Take attendance for today\'s sessions right on your phone.',
  'Chọn ngày': 'Pick a day',
  'Mặc định là hôm nay. Bấm ‹ › để xem hôm trước, hôm sau.': 'Today by default. Press ‹ › for the previous or next day.',
  'Buổi học trong ngày': 'Sessions today',
  'Bấm vào một buổi: chọn có mặt, muộn, vắng có phép, vắng không phép cho từng em (lớp đông thì bấm Tất cả có mặt), ghi nội dung bài, bài tập, nhận xét rồi Lưu điểm danh. Nhận xét chép gửi phụ huynh được.': 'Tap a session: mark present, late, excused or unexcused for each student (for big classes press All present), add the lesson, homework and comments, then Save attendance. Comments can be copied and sent to parents.',
  'Công nợ, phiếu thu, học phí tháng, phiếu báo học phí và phí giới thiệu gia sư.': 'Balances, receipts, monthly fees, fee notices and tutor placement fees.',
  'Công nợ: ai còn nợ bao nhiêu. Phiếu thu, phiếu chi: in lại, hủy có lý do. Lập học phí tháng: tạo khoản phải thu cho các lớp theo tháng. Phiếu báo học phí: in hoặc chép tin nhắn gửi phụ huynh. Phí giới thiệu gia sư: thu phần trăm tháng đầu.': 'Balances: who owes how much. Receipts and payments: reprint, void with a reason. Monthly fees: create charges for monthly classes. Fee notices: print or copy a message for parents. Tutor placement fees: collect the first-month percentage.',
  'Đi lần lượt qua các màn chính, từ chuẩn bị lớp, khai báo gia sư, mở lớp, ghi danh tới điểm danh, thu học phí và xem báo cáo.': 'Goes through the main screens in order: setting up, adding tutors, opening classes, enrolling, then attendance, collecting fees and reports.',
  'Giáo viên & gia sư': 'Teachers & tutors',
  'Điểm danh': 'Attendance',
};

export default en;
