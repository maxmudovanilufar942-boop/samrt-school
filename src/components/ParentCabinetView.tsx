import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileCheck2,
  Phone,
  UserCheck,
} from 'lucide-react';
import {
  AttendanceStatus,
  Classroom,
  GradeRecord,
  Homework,
  ParentNotification,
  Student,
  SubmissionStatus,
} from '../types';
import {
  ACADEMIC_LEVEL_META,
  ASSESSMENT_TYPE_LABELS,
  compareGradesRealOrder,
  computeBsbChsbBreakdown,
  computeStudentPerformance,
  computeSubjectAnnualSummary,
  formatScoreInScale,
  getEffectiveHomeworksForStudent,
  getEmaktabGrade5Colors,
  normalizeAssessmentType,
} from '../utils/grading';

interface ParentCabinetViewProps {
  classrooms: Classroom[];
  students: Student[];
  grades: GradeRecord[];
  homeworks: Homework[];
  notifications: ParentNotification[];
  selectedStudentId: string;
  canSwitchStudent?: boolean;
  onSelectStudentId: (studentId: string) => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllRead: (studentId?: string) => void;
}

const ATTENDANCE_META: Record<
  AttendanceStatus,
  { label: string; color: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  keldi: { label: 'Keldi', color: 'text-emerald-700', Icon: CheckCircle2 },
  kechikdi: { label: 'Kechikdi', color: 'text-amber-700', Icon: Clock },
  sababli: { label: 'Sababli', color: 'text-blue-700', Icon: FileCheck2 },
  kelmadi: { label: 'Kelmadi', color: 'text-red-700', Icon: AlertCircle },
};

const SUBMISSION_LABELS: Record<SubmissionStatus, string> = {
  topshirdi: 'Topshirildi',
  tekshirilmoqda: 'Tekshirilmoqda',
  kutilmoqda: 'Kutilmoqda',
  topshirmadi: 'Topshirilmadi',
};

export function ParentCabinetView({
  classrooms,
  students,
  grades,
  homeworks,
  notifications,
  selectedStudentId,
  canSwitchStudent = false,
  onSelectStudentId,
  onMarkNotificationRead,
  onMarkAllRead,
}: ParentCabinetViewProps) {
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'baho' | 'davomat'>('all');
  const [notifScope, setNotifScope] = useState<'child' | 'all'>('child');
  const effectiveNotifScope = canSwitchStudent ? notifScope : 'child';

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? students[0] ?? null,
    [students, selectedStudentId]
  );

  const classroomMap = useMemo(() => {
    const map = new Map<string, Classroom>();
    for (const c of classrooms) map.set(c.id, c);
    return map;
  }, [classrooms]);

  const unreadCountByStudent = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of notifications) {
      if (!n.read) {
        map.set(n.studentId, (map.get(n.studentId) ?? 0) + 1);
      }
    }
    return map;
  }, [notifications]);

  const totalUnreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const childGrades = useMemo(() => {
    if (!selectedStudent) return [];
    return grades
      .filter((g) => g.studentId === selectedStudent.id)
      .sort(compareGradesRealOrder);
  }, [grades, selectedStudent]);

  const childHomeworks = useMemo(() => {
    if (!selectedStudent) return [];
    return getEffectiveHomeworksForStudent(selectedStudent, homeworks);
  }, [selectedStudent, homeworks]);

  const studentClassroom = selectedStudent
    ? classroomMap.get(selectedStudent.classroomId)
    : undefined;

  const activeScale = studentClassroom?.gradingScale ?? 'bsb-chsb';

  const performance = useMemo(() => {
    if (!selectedStudent) return null;
    return computeStudentPerformance(selectedStudent, childGrades, childHomeworks, activeScale);
  }, [selectedStudent, childGrades, childHomeworks, activeScale]);

  const subjectAverages = useMemo(() => {
    const subjectSet = new Set<string>();
    for (const g of childGrades) subjectSet.add(g.subject);
    return Array.from(subjectSet).map((subject) => {
      const bsb = computeBsbChsbBreakdown(childGrades, childHomeworks, selectedStudent?.id, subject);
      const annual = selectedStudent
        ? computeSubjectAnnualSummary(childGrades, childHomeworks, selectedStudent.id, subject)
        : null;
      const count = childGrades.filter(
        (g) => g.subject.trim().toLowerCase() === subject.trim().toLowerCase() && g.maxScore > 0
      ).length;
      return {
        subject,
        avgPct: bsb.percent,
        count,
        bsb,
        annual,
        formatted: formatScoreInScale(bsb.percent, activeScale),
      };
    });
  }, [childGrades, childHomeworks, selectedStudent, activeScale]);

  const scopedNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (effectiveNotifScope === 'child' && selectedStudent && n.studentId !== selectedStudent.id) {
        return false;
      }
      if (notifFilter === 'unread' && n.read) return false;
      if (notifFilter === 'baho' && n.type !== 'baho') return false;
      if (notifFilter === 'davomat' && n.type !== 'davomat') return false;
      return true;
    });
  }, [notifications, effectiveNotifScope, selectedStudent, notifFilter]);

  const scopedUnreadCount = useMemo(() => {
    return notifications.filter(
      (n) =>
        !n.read &&
        (effectiveNotifScope === 'all' || !selectedStudent || n.studentId === selectedStudent.id)
    ).length;
  }, [notifications, effectiveNotifScope, selectedStudent]);

  if (!selectedStudent) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Ota-ona kabinetini ko‘rish uchun avval o‘quvchi qo‘shing.
      </div>
    );
  }

  const attMeta = ATTENDANCE_META[selectedStudent.attendance];
  const AttIcon = attMeta.Icon;

  return (
    <div className="space-y-6">
      {/* Header & Student Selector */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Ota-ona kabineti — Farzand nazorati va bildirishnomalar
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Davomat o‘zgarganda yoki yangi baho kiritilganda bu yerda avtomatik xabar ko‘rsatiladi
          </p>
        </div>

        {canSwitchStudent && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Farzandni tanlash:
            </label>
            <select
              value={selectedStudent.id}
              onChange={(e) => onSelectStudentId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {students.map((st) => {
                const cls = classroomMap.get(st.classroomId);
                const unread = unreadCountByStudent.get(st.id) ?? 0;
                return (
                  <option key={st.id} value={st.id}>
                    {st.fullName} · {cls?.name ?? ''}
                    {unread > 0 ? ` (${unread} yangi)` : ''}
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Selected Student Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>O‘quvchi va sinf</span>
            <UserCheck className="h-4 w-4 text-blue-700" />
          </div>
          <div className="mt-2.5 text-base font-semibold text-slate-900">
            {selectedStudent.fullName}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {studentClassroom?.name ?? 'Sinf'} ({studentClassroom?.roomNumber ?? ''}) · Rahbar:{' '}
            {studentClassroom?.curator ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Bugungi davomat</span>
            <AttIcon className={`h-4 w-4 ${attMeta.color}`} />
          </div>
          <div className={`mt-2.5 text-xl font-semibold ${attMeta.color}`}>{attMeta.label}</div>
          <p className="mt-1 flex items-center gap-1.5 font-mono text-xs tabular-nums text-slate-500">
            <Phone className="h-3 w-3" />
            {selectedStudent.parentPhone}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>O‘zlashtirish darajasi</span>
            <Award className="h-4 w-4 text-emerald-700" />
          </div>
          {performance && (
            <>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="font-mono text-xl font-semibold tabular-nums text-slate-900">
                  {performance.formattedScore}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  ({performance.percent}%)
                </span>
              </div>
              <p
                className={`mt-1 text-xs font-semibold ${ACADEMIC_LEVEL_META[performance.level].textColor}`}
              >
                {ACADEMIC_LEVEL_META[performance.level].label}
              </p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Yangi xabarlar</span>
            <Bell className="h-4 w-4 text-blue-700" />
          </div>
          <div className="mt-2.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {unreadCountByStudent.get(selectedStudent.id) ?? 0}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Tizim bo‘yicha jami o‘qilmagan: {totalUnreadCount} ta
          </p>
        </div>
      </div>

      {/* Notifications Center */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Bildirishnomalar lentalari
            </h2>
            <p className="text-xs text-slate-500">
              O‘qilmagan xabarlar: <span className="font-mono font-semibold tabular-nums text-slate-900">{scopedUnreadCount}</span> ta
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canSwitchStudent && (
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setNotifScope('child')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    effectiveNotifScope === 'child'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tanlangan o‘quvchi
                </button>
                <button
                  type="button"
                  onClick={() => setNotifScope('all')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    effectiveNotifScope === 'all'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Barcha o‘quvchilar ({totalUnreadCount})
                </button>
              </div>
            )}

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ['all', 'Barchasi'],
                  ['unread', 'O‘qilmagan'],
                  ['baho', 'Baholar'],
                  ['davomat', 'Davomat'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setNotifFilter(key)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    notifFilter === key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={scopedUnreadCount === 0}
              onClick={() =>
                onMarkAllRead(effectiveNotifScope === 'child' ? selectedStudent.id : undefined)
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Barchasini o‘qilgan deb belgilash
            </button>
          </div>
        </div>

        {scopedNotifications.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            Tanlangan filtr bo‘yicha bildirishnomalar topilmadi.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {scopedNotifications.map((item) => {
              const isGrade = item.type === 'baho';
              return (
                <div
                  key={item.id}
                  className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between ${
                    item.read ? 'bg-white' : 'bg-blue-50/35'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                        isGrade
                          ? 'border-blue-200 bg-blue-50 text-blue-700'
                          : 'border-amber-200 bg-amber-50 text-amber-700'
                      }`}
                    >
                      {isGrade ? <Award className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {!item.read && (
                          <span
                            className="h-2 w-2 rounded-full bg-blue-700"
                            aria-label="O‘qilmagan"
                          />
                        )}
                        <span className="font-semibold text-slate-900">{item.title}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">
                          {item.studentName} ({item.classroomName})
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          {item.createdAt}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700">{item.message}</p>
                    </div>
                  </div>

                  {!item.read ? (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead(item.id)}
                      className="inline-flex shrink-0 items-center gap-1 self-start rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Check className="h-3 w-3" />
                      O‘qilgan
                    </button>
                  ) : (
                    <span className="shrink-0 self-start text-[11px] text-slate-400 whitespace-nowrap">
                      O‘qilgan
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Child Academic Results & Homework */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 p-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Fanlar bo‘yicha o‘rtacha va so‘nggi baholar
              </h2>
              <p className="text-xs text-slate-500">{selectedStudent.fullName} natijalari</p>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {childGrades.length} ta baho
            </span>
          </div>

          {subjectAverages.length > 0 && (
            <div className="grid grid-cols-1 gap-3 border-b border-slate-100 p-5 sm:grid-cols-2">
              {subjectAverages.map((sub) => (
                <div key={sub.subject} className="rounded-lg border border-slate-200 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-700">{sub.subject}</span>
                    {sub.annual?.annualGrade5 ? (
                      <span
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold ${getEmaktabGrade5Colors(
                          sub.annual.annualGrade5
                        )}`}
                      >
                        Yillik: {sub.annual.annualGrade5}
                      </span>
                    ) : (
                      <span className={`font-mono text-xs font-semibold ${ACADEMIC_LEVEL_META[sub.bsb.level].textColor}`}>
                        {sub.bsb.grade5}-baho
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                    {sub.formatted}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-slate-500">
                    <span>FB: {sub.bsb.fbScore !== null ? `${sub.bsb.fbScore}/10` : '—'}</span>
                    <span>BSB: {sub.bsb.bsbScore !== null ? `${sub.bsb.bsbScore}/50` : '—'}</span>
                    <span>CHSB: {sub.bsb.chsbScore !== null ? `${sub.bsb.chsbScore}/40` : '—'}</span>
                  </div>
                  <div className="flex items-center gap-2 border-t border-slate-100 pt-1.5 font-mono text-[10px] tabular-nums text-slate-500">
                    {([1, 2, 3, 4] as const).map((qNum) => {
                      const qData = sub.annual?.quarters[qNum];
                      const has = Boolean(qData && qData.hasAnyRecord && qData.breakdown.possibleBall > 0);
                      return (
                        <span key={qNum}>
                          {qNum}-ch:{' '}
                          <strong className="text-slate-800">
                            {has && qData ? qData.breakdown.grade5 : '—'}
                          </strong>
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {childGrades.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              Hozircha baholar kiritilmagan.
            </div>
          ) : (
            <div className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto">
              {childGrades.map((g) => {
                const pct = g.maxScore > 0 ? Math.round((g.score / g.maxScore) * 100) : 0;
                const normType = normalizeAssessmentType(g.assessmentType);
                const typeLabel =
                  normType === 'bsb' && g.bsbNumber
                    ? `${g.bsbNumber}-BSB`
                    : ASSESSMENT_TYPE_LABELS[normType];
                return (
                  <div key={g.id} className="flex items-start justify-between gap-4 px-5 py-3">
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        {g.subject}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          · {typeLabel}
                          {g.quarter ? ` · ${g.quarter}-chorak` : ''}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono tabular-nums">{g.date}</span>
                        {g.comment ? ` · ${g.comment}` : ''}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-slate-900">
                        {g.score} / {g.maxScore}
                      </div>
                      <div className="text-[11px] text-slate-500">{pct}%</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 p-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Uy vazifalari holati</h2>
              <p className="text-xs text-slate-500">Topshiriqlar muddati va natijalar</p>
            </div>
            <BookOpen className="h-4 w-4 text-slate-500" />
          </div>

          {childHomeworks.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              Hozircha uy vazifalari biriktirilmagan.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {childHomeworks.map((hw) => {
                const sub = hw.submissions[selectedStudent.id] ?? { status: 'kutilmoqda' as const };
                return (
                  <div key={hw.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                    <div>
                      <div className="text-xs font-semibold text-blue-700">{hw.subject}</div>
                      <div className="mt-0.5 text-sm font-medium text-slate-900">{hw.title}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Muddat: <span className="font-mono tabular-nums">{hw.dueDate}</span>
                        {sub.feedback ? ` · ${sub.feedback}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-semibold ${
                          sub.status === 'topshirdi'
                            ? 'text-emerald-700'
                            : sub.status === 'tekshirilmoqda'
                              ? 'text-blue-700'
                              : sub.status === 'topshirmadi'
                                ? 'text-red-700'
                                : 'text-amber-700'
                        }`}
                      >
                        {SUBMISSION_LABELS[sub.status]}
                      </div>
                      {typeof sub.score === 'number' && (
                        <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                          {sub.score} / {hw.maxScore}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
