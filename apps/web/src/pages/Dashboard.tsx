// SPDX-License-Identifier: GPL-3.0-or-later
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { CalendarDays, ReceiptText, Users } from 'lucide-react';
import { ROLE_LABELS, type ShopDto } from '@tutor/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { useApp } from '../lib/store.ts';
import { Card, PageHeader } from '../components/ui.tsx';
import { ReportSection } from './Reports.tsx';
import { OnboardingChecklist } from '../onboarding/index.ts';

export default function Dashboard() {
  const me = useApp((s) => s.me)!;
  const can = useApp((s) => s.can);
  // Người xem được báo cáo: Tổng quan gồm luôn báo cáo (lối tắt thu gọn); người khác thấy hướng dẫn dùng
  const report = can('report.view');
  const shop = useQuery({ queryKey: ['shop'], queryFn: () => api.get<ShopDto>('/shop') });
  const links = [
    can('class.view') && { to: '/schedule', icon: <CalendarDays size={22} />, title: t('Lịch học'), text: t('Buổi học trong tuần, điểm danh, ghi nội dung bài') },
    can('student.view') && { to: '/students', icon: <Users size={22} />, title: t('Học sinh'), text: t('Hồ sơ, phụ huynh, ghi danh, kết quả') },
    can('fee.view') && { to: '/fees', icon: <ReceiptText size={22} />, title: t('Học phí'), text: t('Thu học phí, công nợ, phiếu thu') },
  ].filter(Boolean) as { to: string; icon: React.ReactNode; title: string; text: string }[];
  return (
    <div className="space-y-4">
      <PageHeader title={shop.data?.name ?? 'HOLO Tutor'} subtitle={`${me.fullName} · ${t(ROLE_LABELS[me.role])}`} />
      <OnboardingChecklist />
      <div className="grid gap-3 sm:grid-cols-3 print:hidden">
        {links.map((l) => (
          <Link
            key={l.to}
            to={l.to}
            className={
              report
                ? 'flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-brand-300 hover:shadow-sm'
                : 'rounded-xl border border-slate-200 bg-white p-4 hover:border-brand-300 hover:shadow-sm'
            }
          >
            <div className="text-brand-600">{l.icon}</div>
            <div className={report ? 'font-semibold' : 'mt-2 font-semibold'}>{l.title}</div>
            {!report && <div className="text-sm text-slate-500">{l.text}</div>}
          </Link>
        ))}
      </div>
      {report ? (
        <ReportSection />
      ) : (
        <Card title={t('Cách dùng HOLO Tutor')}>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
            <li>{t('Mở Lịch học để xem các buổi trong tuần.')}</li>
            <li>{t('Đến giờ học: bấm vào buổi, điểm danh từng học sinh, ghi nội dung bài và bài tập.')}</li>
            <li>{t('Học sinh vắng có phép được giáo vụ xếp học bù vào buổi khác cùng khóa.')}</li>
          </ol>
        </Card>
      )}
    </div>
  );
}
