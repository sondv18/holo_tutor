// SPDX-License-Identifier: GPL-3.0-or-later
// Nhân sự: một danh sách chung cho giáo viên (có đơn giá dạy, BR-27) và tài khoản đăng nhập (quản lý, giáo vụ, thu ngân, giáo viên).
// Một người có thể là giáo viên, có tài khoản, hoặc cả hai (giáo viên xem lịch dạy, điểm danh, xem tiền công của mình).
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ROLE_LABELS, type BranchDto, type PayKind, type StaffDto, type StaffSalaryDto, type UserDto } from '@tutor/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtAgo, fmtVnd, todayIso } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { Badge, Button, Card, Field, Input, Loading, Modal, PageHeader, Select } from '../components/ui.tsx';

type Person = { staff: StaffDto | null; user: UserDto | null };
type Role = 'manager' | 'academic' | 'cashier' | 'teacher';

export default function Staff() {
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => api.get<StaffDto[]>('/staff') });
  // Danh sách tài khoản chỉ người có users.manage (chủ trung tâm) đọc được; quản lý vẫn sửa hồ sơ nhân sự
  const canUsers = useApp((x) => x.can)('users.manage');
  const users = useQuery({ queryKey: ['users'], queryFn: () => api.get<UserDto[]>('/users'), enabled: canUsers });
  const canPay = useApp((x) => x.can)('payroll.manage');
  const salaries = useQuery({ queryKey: ['staff-salary', 'all'], queryFn: () => api.get<Record<string, number>>('/staff-salaries'), enabled: canPay });
  const [edit, setEdit] = useState<Person | 'new' | null>(null);
  if (!staff.data || (canUsers && !users.data)) return <Loading />;

  const userList = canUsers ? (users.data ?? []) : [];
  const byId = new Map(userList.map((u) => [u.id, u]));
  const linked = new Set(staff.data.map((s) => s.userId).filter(Boolean));
  const people: Person[] = [
    ...staff.data.map((s) => ({ staff: s, user: s.userId ? (byId.get(s.userId) ?? null) : null })),
    ...userList.filter((u) => !linked.has(u.id)).map((u) => ({ staff: null, user: u })),
  ];
  // Người đang làm lên trước
  const working = (p: Person) => (p.staff ? p.staff.active : !!p.user?.active);
  people.sort((a, b) => Number(working(b)) - Number(working(a)));

  return (
    <div>
      <PageHeader title={t('Giáo viên & gia sư')} actions={<Button data-tour="staff-add" onClick={() => setEdit('new')}>{t('+ Thêm nhân sự')}</Button>} />
      <Card tour="staff-list">
        <p className="mb-3 text-sm text-slate-500">
          {t(
            'Giáo viên có đơn giá dạy theo buổi hoặc theo giờ để tính tiền công. Quản lý, giáo vụ, thu ngân cũng khai ở đây để lưu số điện thoại, lương cứng. Tài khoản đăng nhập không bắt buộc: chỉ tạo khi người đó cần dùng phần mềm. Người nghỉ việc thì bỏ chọn Đang làm, lịch sử vẫn giữ.',
          )}
        </p>
        <div className="divide-y divide-slate-100">
          <div className="hidden items-center gap-3 pb-1.5 text-xs font-medium text-slate-400 sm:flex">
            <span className="flex-1">{t('Tên')}</span>
            <span className="w-32">{t('Số điện thoại')}</span>
            {canPay && <span className="w-32 text-right">{t('Lương cứng/tháng')}</span>}
            <span className="w-44" />
            <span className="w-28" />
          </div>
          {people.map((p) => {
            const name = p.staff?.name ?? p.user!.fullName;
            return (
              <button key={p.staff?.id ?? p.user!.id} className="flex w-full flex-wrap items-center gap-3 py-2 text-left hover:bg-slate-50" onClick={() => setEdit(p)}>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {name} {!working(p) && <Badge>{t('Nghỉ việc')}</Badge>}
                  </div>
                  <div className="text-xs text-slate-500">{p.user ? `@${p.user.username}` : p.staff?.userId ? t('Có tài khoản đăng nhập') : t('Không có tài khoản đăng nhập')}</div>
                </div>
                <span className="w-32 text-sm text-slate-600 tabular">{p.staff?.phone || <span className="text-slate-300">—</span>}</span>
                {canPay && (
                  <span className="w-32 text-right text-sm tabular" title={t('Lương cứng mỗi tháng')}>
                    {p.staff && salaries.data?.[p.staff.id] ? <b className="font-semibold">{fmtVnd(salaries.data[p.staff.id]!)}</b> : <span className="text-slate-300">—</span>}
                  </span>
                )}
                <span className="flex w-44 flex-wrap justify-end gap-1">
                  {p.staff?.isTeacher && <Badge color="slate">{t('Giáo viên')}</Badge>}
                  {p.user && p.user.role !== 'teacher' && <Badge color="brand">{t(ROLE_LABELS[p.user.role])}</Badge>}
                  {p.user && p.user.role !== 'owner' && !p.user.active && working(p) && <Badge>{t('Đã khóa đăng nhập')}</Badge>}
                </span>
                <span className="w-28 text-right text-xs text-slate-500">{p.user ? (p.user.lastLoginAt ? fmtAgo(p.user.lastLoginAt) : t('chưa đăng nhập')) : ''}</span>
              </button>
            );
          })}
          {people.length === 0 && <p className="py-2 text-sm text-slate-500">{t('Chưa có nhân sự nào.')}</p>}
        </div>
      </Card>
      {edit && <PersonDialog p={edit === 'new' ? { staff: null, user: null } : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function PersonDialog({ p, onClose }: { p: Person; onClose: () => void }) {
  const qc = useQueryClient();
  const { staff: s, user: u } = p;
  const owner = u?.role === 'owner';
  const [name, setName] = useState(s?.name ?? u?.fullName ?? '');
  const [phone, setPhone] = useState(s?.phone ?? '');
  const [isTeacher, setIsTeacher] = useState(s ? s.isTeacher : !u);
  const [payKind, setPayKind] = useState<PayKind>(s?.payKind ?? 'session');
  const [payRate, setPayRate] = useState(s?.payRate ?? 0);
  const [branchId, setBranchId] = useState(u?.branchId ?? '');
  const branches = useQuery({ queryKey: ['branches'], queryFn: () => api.get<BranchDto[]>('/branches') });
  const [working, setWorking] = useState(s?.active ?? true);
  const [hasLogin, setHasLogin] = useState(!!u);
  const [username, setUsername] = useState(u?.username ?? '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(u && u.role !== 'owner' ? u.role : 'teacher');
  const [canLogin, setCanLogin] = useState(u?.active ?? true);
  const [busy, setBusy] = useState(false);
  // Tài khoản đăng nhập: chỉ người có users.manage tạo / sửa (quản lý chỉ sửa hồ sơ, giữ nguyên tài khoản đang gắn)
  const canUsers = useApp((x) => x.can)('users.manage');
  // Lương cứng mỗi tháng: chỉ người quản lý tiền công xem và sửa; đổi mức thì chọn ngày áp dụng
  const canPay = useApp((x) => x.can)('payroll.manage') && !owner;
  const salary = useQuery({ queryKey: ['staff-salary', s?.id], queryFn: () => api.get<StaffSalaryDto>(`/staff/${s!.id}/salary`), enabled: !!s && canPay });
  const [pay, setPay] = useState<number | null>(s ? null : 0);
  const [payFrom, setPayFrom] = useState(todayIso());
  useEffect(() => {
    if (salary.data) setPay(salary.data.amount);
  }, [salary.data]);
  const payChanged = pay !== null && pay !== (salary.data?.amount ?? 0);

  const save = async () => {
    setBusy(true);
    try {
      // Tài khoản trước (dễ lỗi nhất: trùng tên đăng nhập, mật khẩu ngắn), rồi mới tới hồ sơ gắn với tài khoản đó
      let userId = u?.id ?? s?.userId ?? null;
      if (canUsers && hasLogin) {
        const body = { username, fullName: name, role, branchId: branchId || null, password: password || undefined, active: working ? canLogin : false };
        const r = u ? await api.put<UserDto>(`/users/${u.id}`, body) : await api.post<UserDto>('/users', body);
        userId = r.id;
      }
      // Mọi nhân sự đều có hồ sơ (SĐT, lương cứng, tiền công); giáo viên có thêm đơn giá dạy
      if (!owner || isTeacher || s) {
        const body = { name, phone, userId, sort: s?.sort ?? 0, active: working, isTeacher, payKind, payRate };
        const r = s ? await api.put<StaffDto>(`/staff/${s.id}`, body) : await api.post<StaffDto>('/staff', body);
        if (canPay && working && payChanged) await api.put(`/staff/${r.id}/salary`, { amount: pay, from: payFrom });
      }
      for (const k of ['staff', 'users', 'staff-salary', 'payroll']) void qc.invalidateQueries({ queryKey: [k] });
      toast(t('Đã lưu'));
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
      // Có thể tài khoản đã tạo xong mà hồ sơ lỗi: tải lại để danh sách đúng
      void qc.invalidateQueries({ queryKey: ['users'] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={s || u ? t('Sửa nhân sự') : t('Thêm nhân sự')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Hủy')}
          </Button>
          <Button onClick={save} loading={busy}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div>
        <div className="space-y-3">
          <Field label={t('Tên')}>
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
          {(!owner || isTeacher || s) && (
            <Field label={t('Số điện thoại')}>
              <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
          )}
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={isTeacher} onChange={(e) => setIsTeacher(e.target.checked)} /> {t('Là giáo viên (xếp vào lớp, tính tiền dạy)')}
            </label>
            {!owner && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={working} onChange={(e) => setWorking(e.target.checked)} /> {t('Đang làm ở trung tâm')}
              </label>
            )}
          </div>

          {isTeacher && canPay && (
            <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 p-3">
              <Field label={t('Tính tiền dạy')}>
                <Select value={payKind} onChange={(e) => setPayKind(e.target.value as PayKind)}>
                  <option value="session">{t('Theo buổi')}</option>
                  <option value="hour">{t('Theo giờ')}</option>
                </Select>
              </Field>
              <Field label={payKind === 'session' ? t('Đơn giá mỗi buổi (đồng)') : t('Đơn giá mỗi giờ (đồng)')} className="min-w-40 flex-1">
                <Input type="number" min={0} step={10000} value={payRate || ''} onChange={(e) => setPayRate(Math.max(0, Number(e.target.value) || 0))} />
              </Field>
              <p className="w-full text-xs text-slate-500">{t('Tiền dạy chốt khi điểm danh xong buổi; đổi đơn giá chỉ áp dụng cho buổi dạy sau đó. Lớp có đơn giá riêng thì dùng đơn giá của lớp.')}</p>
            </div>
          )}

          {canPay && working && pay !== null && (
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-end gap-3">
                <Field label={t('Lương cứng mỗi tháng (đồng)')} className="min-w-40 flex-1">
                  <Input type="number" min={0} step={100000} value={pay || ''} placeholder={t('Không có')} onChange={(e) => setPay(Math.max(0, Number(e.target.value) || 0))} />
                </Field>
                {payChanged && (
                  <Field label={t('Áp dụng từ ngày')}>
                    <Input type="date" value={payFrom} onChange={(e) => setPayFrom(e.target.value)} className="w-40!" />
                  </Field>
                )}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {t('Bảng tiền công chia theo ngày: trọn tháng nhận đủ, kỳ ngắn hơn nhận theo số ngày. Đổi mức chỉ tính từ ngày áp dụng, kỳ trước giữ nguyên.')}
              </p>
              {salary.data && salary.data.history.length > 0 && (
                <details className="mt-1.5 text-xs text-slate-500">
                  <summary className="cursor-pointer">{t('Lịch sử lương cứng')}</summary>
                  <ul className="mt-1 space-y-0.5">
                    {salary.data.history.map((h) => (
                      <li key={h.from}>
                        {t('Từ {day}: {amount}', { day: h.from, amount: h.amount ? fmtVnd(h.amount) : t('không có') })}
                        {h.by && <span className="text-slate-400"> · {h.by}</span>}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}

          {canUsers && (
            <div className="rounded-lg border border-slate-200 p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={hasLogin} disabled={!!u} onChange={(e) => setHasLogin(e.target.checked)} /> {t('Có tài khoản đăng nhập')}
              </label>
              {hasLogin && (
                <div className="mt-3 space-y-3">
                  <Field label={t('Tên đăng nhập')}>
                    <Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
                  </Field>
                  <Field label={u ? t('Mật khẩu mới (để trống nếu không đổi)') : t('Mật khẩu (tối thiểu 8 ký tự)')}>
                    <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
                  </Field>
                  {!owner && (
                    <>
                      <Field label={t('Vai trò')}>
                        <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                          <option value="manager">{t('Quản lý (lớp, học sinh, học phí, hoàn phí, báo cáo)')}</option>
                          <option value="academic">{t('Giáo vụ / tư vấn (học sinh, ghi danh, lịch, điểm danh, thu học phí)')}</option>
                          <option value="cashier">{t('Kế toán / thu ngân (thu học phí, công nợ, thu chi)')}</option>
                          <option value="teacher">{t('Giáo viên (lịch dạy, điểm danh, tiền công của mình)')}</option>
                        </Select>
                      </Field>
                      {(branches.data?.length ?? 0) > 1 && (
                        <Field label={t('Chi nhánh')} hint={t('Gắn chi nhánh thì chỉ thấy lớp, học sinh của chi nhánh đó')}>
                          <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                            <option value="">{t('Mọi chi nhánh')}</option>
                            {branches.data!.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </Select>
                        </Field>
                      )}
                      {working && (
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={canLogin} onChange={(e) => setCanLogin(e.target.checked)} /> {t('Cho phép đăng nhập')}
                        </label>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
