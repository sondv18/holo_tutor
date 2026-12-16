// SPDX-License-Identifier: GPL-3.0-or-later
// Migration chỉ THÊM MỚI, không sửa migration đã phát hành. Thời gian lưu mili-giây UTC.
// Bảng nghiệp vụ giáo dục ở 0002, xem docs/02-dac-ta.md mục 12.

export interface Migration {
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    name: '0001_init',
    sql: `
CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','manager','academic','cashier','teacher')),
  branch_id TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  last_login_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  meta_json TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_audit_time ON audit_log(created_at);
`,
  },
  {
    // Lõi giáo dục + nhân sự, tiền công, thu chi giữ từ khuôn gốc (docs/02-dac-ta.md mục 12)
    name: '0002_center_core',
    sql: `
CREATE TABLE branches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE courses (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT '',
  total_sessions INTEGER NOT NULL,
  session_minutes INTEGER NOT NULL,
  fee_mode TEXT NOT NULL CHECK (fee_mode IN ('course','month','session')),
  fee INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE staff (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  user_id TEXT REFERENCES users(id),
  is_teacher INTEGER NOT NULL DEFAULT 1,
  pay_kind TEXT NOT NULL DEFAULT 'session' CHECK (pay_kind IN ('session','hour')),
  pay_rate INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE staff_salaries (
  staff_id TEXT NOT NULL REFERENCES staff(id),
  from_day TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (staff_id, from_day)
);

CREATE TABLE classes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  course_id TEXT NOT NULL REFERENCES courses(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  room_id TEXT REFERENCES rooms(id),
  teacher_id TEXT REFERENCES staff(id),
  capacity INTEGER NOT NULL,
  start_day TEXT NOT NULL,
  total_sessions INTEGER NOT NULL,
  session_minutes INTEGER NOT NULL,
  fee_mode TEXT NOT NULL CHECK (fee_mode IN ('course','month','session')),
  fee INTEGER NOT NULL,
  teacher_rate INTEGER,
  pattern_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('planned','open','finished','cancelled')),
  note TEXT NOT NULL DEFAULT '',
  cancel_reason TEXT,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_classes_branch ON classes(branch_id, status);

CREATE TABLE class_sessions (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id),
  seq INTEGER NOT NULL DEFAULT 0,
  day TEXT NOT NULL,
  start_min INTEGER NOT NULL,
  end_min INTEGER NOT NULL,
  room_id TEXT REFERENCES rooms(id),
  teacher_id TEXT REFERENCES staff(id),
  kind TEXT NOT NULL DEFAULT 'regular' CHECK (kind IN ('regular','extra','makeup')),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','done','cancelled')),
  content TEXT NOT NULL DEFAULT '',
  homework TEXT NOT NULL DEFAULT '',
  teacher_pay INTEGER NOT NULL DEFAULT 0,
  done_by TEXT,
  done_at INTEGER,
  cancel_reason TEXT,
  cancelled_by TEXT,
  cancelled_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_day ON class_sessions(day, start_min);
CREATE INDEX idx_sessions_class ON class_sessions(class_id, day);
CREATE INDEX idx_sessions_room ON class_sessions(room_id, day);
CREATE INDEX idx_sessions_teacher ON class_sessions(teacher_id, day);

CREATE TABLE session_changes (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES class_sessions(id),
  before_json TEXT NOT NULL,
  after_json TEXT NOT NULL,
  reason TEXT NOT NULL,
  user_id TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE students (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  birth_day TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  school TEXT NOT NULL DEFAULT '',
  parent_name TEXT NOT NULL DEFAULT '',
  parent_relation TEXT NOT NULL DEFAULT '',
  parent_phone TEXT NOT NULL DEFAULT '',
  branch_id TEXT REFERENCES branches(id),
  source TEXT NOT NULL DEFAULT '',
  level TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'lead' CHECK (status IN ('lead','active','inactive')),
  note TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_students_branch ON students(branch_id, status);

CREATE TABLE student_tests (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id),
  class_id TEXT REFERENCES classes(id),
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('placement','quiz','midterm','final')),
  score REAL,
  max_score REAL,
  result_level TEXT NOT NULL DEFAULT '',
  comment TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX idx_tests_student ON student_tests(student_id);

CREATE TABLE enrollments (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL REFERENCES students(id),
  class_id TEXT NOT NULL REFERENCES classes(id),
  fee_mode TEXT NOT NULL CHECK (fee_mode IN ('course','month','session')),
  unit_price INTEGER NOT NULL,
  sessions INTEGER NOT NULL DEFAULT 0,
  start_day TEXT NOT NULL,
  end_day TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','reserved','transferred','withdrawn','completed')),
  reserve_from TEXT,
  reserve_until TEXT,
  reserve_reason TEXT,
  from_enrollment_id TEXT REFERENCES enrollments(id),
  to_enrollment_id TEXT REFERENCES enrollments(id),
  end_reason TEXT,
  note TEXT NOT NULL DEFAULT '',
  client_key TEXT NOT NULL UNIQUE,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_enroll_class ON enrollments(class_id, status);
CREATE INDEX idx_enroll_student ON enrollments(student_id);

-- Khoảng bảo lưu đã qua (để không lập học phí tháng / không điểm danh trong khoảng đó)
CREATE TABLE enrollment_pauses (
  id TEXT PRIMARY KEY,
  enrollment_id TEXT NOT NULL REFERENCES enrollments(id),
  from_day TEXT NOT NULL,
  until_day TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_pauses_enroll ON enrollment_pauses(enrollment_id);

CREATE TABLE attendance (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES class_sessions(id),
  enrollment_id TEXT NOT NULL REFERENCES enrollments(id),
  student_id TEXT NOT NULL REFERENCES students(id),
  status TEXT NOT NULL CHECK (status IN ('present','late','excused','absent')),
  note TEXT NOT NULL DEFAULT '',
  makeup_of TEXT REFERENCES attendance(id),
  marked_by TEXT,
  marked_at INTEGER NOT NULL,
  UNIQUE (session_id, student_id)
);
CREATE INDEX idx_att_enroll ON attendance(enrollment_id);
CREATE UNIQUE INDEX idx_att_makeup ON attendance(makeup_of) WHERE makeup_of IS NOT NULL;

-- Xếp học bù (BR-14): một buổi vắng có phép được xếp vào đúng một buổi khác
CREATE TABLE makeup_slots (
  id TEXT PRIMARY KEY,
  attendance_id TEXT NOT NULL UNIQUE REFERENCES attendance(id),
  session_id TEXT NOT NULL REFERENCES class_sessions(id),
  enrollment_id TEXT NOT NULL REFERENCES enrollments(id),
  student_id TEXT NOT NULL REFERENCES students(id),
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_makeup_session ON makeup_slots(session_id);

-- Khoản phải thu. net = amount - discount (âm với khoản ghi có)
CREATE TABLE fee_charges (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id),
  enrollment_id TEXT REFERENCES enrollments(id),
  kind TEXT NOT NULL CHECK (kind IN ('course','month','session','adjust','credit')),
  period TEXT,
  sessions INTEGER NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL,
  discount INTEGER NOT NULL DEFAULT 0,
  discount_reason TEXT NOT NULL DEFAULT '',
  net INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  ref_type TEXT,
  ref_id TEXT,
  day TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','void')),
  created_by TEXT,
  created_at INTEGER NOT NULL,
  voided_by TEXT,
  voided_at INTEGER,
  void_reason TEXT
);
CREATE INDEX idx_charges_student ON fee_charges(student_id, status);
CREATE INDEX idx_charges_enroll ON fee_charges(enrollment_id);
CREATE UNIQUE INDEX idx_charges_month ON fee_charges(enrollment_id, period) WHERE kind = 'month' AND status = 'open';
CREATE UNIQUE INDEX idx_charges_ref ON fee_charges(ref_type, ref_id) WHERE ref_id IS NOT NULL AND status = 'open' AND ref_type = 'attendance';

CREATE TABLE fee_payments (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL REFERENCES students(id),
  enrollment_id TEXT REFERENCES enrollments(id),
  kind TEXT NOT NULL CHECK (kind IN ('receipt','refund')),
  day TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('cash','transfer','card')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT NOT NULL DEFAULT '',
  client_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'done' CHECK (status IN ('done','void')),
  created_by TEXT,
  created_at INTEGER NOT NULL,
  voided_by TEXT,
  voided_at INTEGER,
  void_reason TEXT
);
CREATE INDEX idx_payments_student ON fee_payments(student_id);
CREATE INDEX idx_payments_day ON fee_payments(day);

CREATE TABLE cash_entries (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('in','out')),
  category TEXT NOT NULL,
  amount INTEGER NOT NULL,
  method TEXT NOT NULL DEFAULT 'cash' CHECK (method IN ('cash','transfer','card')),
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL,
  deleted_by TEXT,
  deleted_at INTEGER
);
CREATE INDEX idx_cash_entries_day ON cash_entries(day);

CREATE TABLE cash_counts (
  day TEXT PRIMARY KEY,
  counted INTEGER NOT NULL,
  expected INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE payroll_items (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('bonus','penalty','advance','salary')),
  amount INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX idx_payroll_items_day ON payroll_items(day);

CREATE TABLE payroll_periods (
  id TEXT PRIMARY KEY,
  from_day TEXT NOT NULL,
  to_day TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'closed' CHECK (status IN ('closed','reopened')),
  closed_by TEXT,
  closed_at INTEGER NOT NULL,
  reopened_by TEXT,
  reopened_at INTEGER,
  reopen_reason TEXT
);
`,
  },
  {
    // HOLO Tutor (docs/02-dac-ta.md mục 14): lớp nhóm / gia sư 1-1, học thử, phí giới thiệu gia sư, phiếu báo học phí
    name: '0003_tutor',
    sql: `
ALTER TABLE classes ADD COLUMN kind TEXT NOT NULL DEFAULT 'group' CHECK (kind IN ('group','private'));
ALTER TABLE classes ADD COLUMN grade TEXT NOT NULL DEFAULT '';
ALTER TABLE classes ADD COLUMN address TEXT NOT NULL DEFAULT '';
ALTER TABLE classes ADD COLUMN pay_flow TEXT NOT NULL DEFAULT 'center' CHECK (pay_flow IN ('center','direct'));
ALTER TABLE classes ADD COLUMN referral_percent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE students ADD COLUMN grade TEXT NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN address TEXT NOT NULL DEFAULT '';
ALTER TABLE enrollments ADD COLUMN trial INTEGER NOT NULL DEFAULT 0;
ALTER TABLE enrollments ADD COLUMN free_sessions INTEGER NOT NULL DEFAULT 0;

-- Phí giới thiệu gia sư: trung tâm thu % học phí tháng đầu của gia sư nhận lớp (BR-36, BR-37)
CREATE TABLE referral_fees (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id),
  staff_id TEXT NOT NULL REFERENCES staff(id),
  base_amount INTEGER NOT NULL,
  percent INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','void')),
  method TEXT CHECK (method IN ('cash','transfer','payroll')),
  paid_day TEXT,
  pay_key TEXT UNIQUE,
  cash_entry_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL,
  paid_by TEXT,
  paid_at INTEGER,
  voided_by TEXT,
  voided_at INTEGER,
  void_reason TEXT
);
CREATE UNIQUE INDEX idx_referral_class ON referral_fees(class_id, staff_id) WHERE status <> 'void';
CREATE INDEX idx_referral_staff ON referral_fees(staff_id, paid_day);

-- Nhật ký gửi phiếu báo học phí cho phụ huynh (BR-40)
CREATE TABLE fee_notices (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id),
  period TEXT NOT NULL,
  amount INTEGER NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('print','copy')),
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_notices_student ON fee_notices(student_id, period);
`,
  },
];
