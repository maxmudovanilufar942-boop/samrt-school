import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  GraduationCap,
  MessageSquare,
} from 'lucide-react';
import { WEEK_DAYS } from '../data/seedData';
import {
  AttendanceRecord,
  AttendanceStatus,
  Classroom,
  GradeRecord,
  Homework,
  LessonSlot,
  ParentNotification,
  Student,
  SubmissionStatus,
  WeekDay,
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

interface StudentCabinetViewProps {
  student: Student | null;
  allStudents: Student[];
  classrooms: Classroom[];
  grades: GradeRecord[];
  homeworks: Homework[];
  lessons?: LessonSlot[];
  attendanceRecords: AttendanceRecord[];
  notifications: ParentNotification[];
  canSwitchStudent: boolean;
  onSelectStudentId: (studentId: string) => void;
  onMarkNotificationRead: (id: string) => void;
  onOpenChat?: () => void;
}

function getTodayWeekDay(): WeekDay {
  const dayIndex = new Date().getDay();
  const map: Record<number, WeekDay> = {
    1: 'Du',
    2: 'Se',
    3: 'Ch',
    4: 'Pa',
    5: 'Ju',
    6: 'Sha',
    0: 'Du',
  };
  return map[dayIndex] ?? 'Du';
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

export function StudentCabinetView({
  student,
  allStudents,
  classrooms,
  grades,
  homeworks,
  lessons = [],
  attendanceRecords,
  notifications,
  canSwitchStudent,
  onSelectStudentId,
  onMarkNotificationRead,
  onOpenChat,
}: StudentCabinetViewProps) {
  const todayKey = getTodayWeekDay();
  const [previewDay, setPreviewDay] = useState<WeekDay>(todayKey);
  const currentStudent = student ?? allStudents[0] ?? null;

  const classroom = useMemo(
    () => classrooms.find((c) => c.id === currentStudent?.classroomId),
    [classrooms, currentStudent]
  );

  const activeScale = classroom?.gradingScale ?? 'bsb-chsb';

  const myGrades = useMemo(() => {
    if (!currentStudent) return [];
    return grades
      .filter((g) => g.studentId === currentStudent.id)
      .sort(compareGradesRealOrder);
  }, [grades, currentStudent]);

  const myHomeworks = useMemo(() => {
    if (!currentStudent) return [];
    return getEffectiveHomeworksForStudent(currentStudent, homeworks);
  }, [currentStudent, homeworks]);

  const myAttendance = useMemo(() => {
    if (!currentStudent) return [];
    return attendanceRecords
      .filter((a) => a.studentId === currentStudent.id)
      .sort((a, b) => b.lessonDate.localeCompare(a.lessonDate));
  }, [attendanceRecords, currentStudent]);

  const myNotifications = useMemo(() => {
    if (!currentStudent) return [];
    return notifications.filter((n) => n.studentId === currentStudent.id);
  }, [notifications, currentStudent]);

  const performance = useMemo(() => {
    if (!currentStudent) return null;
    return computeStudentPerformance(currentStudent, myGrades, myHomeworks, activeScale);
  }, [currentStudent, myGrades, myHomeworks, activeScale]);

  const subjectAverages = useMemo(() => {
    const subjectSet = new Set<string>();
    for (const g of myGrades) subjectSet.add(g.subject);
    return Array.from(subjectSet).map((subject) => {
      const bsb = computeBsbChsbBreakdown(myGrades, myHomeworks, currentStudent?.id, subject);
      const annual = currentStudent
        ? computeSubjectAnnualSummary(myGrades, myHomeworks, currentStudent.id, subject)
        : null;
      const count = myGrades.filter(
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
  }, [myGrades, myHomeworks, currentStudent, activeScale]);

  const attendancePct = useMemo(() => {
    if (myAttendance.length === 0) return 100;
    const attended = myAttendance.filter(
      (a) => a.status === 'keldi' || a.status === 'kechikdi'
    ).length;
    return Math.round((attended / myAttendance.length) * 100);
  }, [myAttendance]);

  const previewDayLabel = WEEK_DAYS.find((d) => d.key === previewDay)?.label ?? 'Dushanba';

  const dayLessons = useMemo(() => {
    if (!currentStudent) return [];
    return lessons
      .filter((l) => l.classroomId === currentStudent.classroomId && l.day === previewDay)
      .sort((a, b) => a.period - b.period);
  }, [lessons, currentStudent, previewDay]);

  if (!currentStudent) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        O‘quvchi profili topilmadi.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            O‘quvchi shaxsiy kabineti — {currentStudent.fullName}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {classroom?.name ?? ''} ({classroom?.roomNumber ?? ''}) · Kod:{' '}
            <span className="font-mono tabular-nums">{currentStudent.studentCode}</span> · Tug‘ilgan
            yil: <span className="font-mono tabular-nums">{currentStudent.birthYear}</span> · Sinf
            rahbari: {classroom?.curator ?? '—'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Sinfdoshlardan so‘rash
            </button>
          )}
          {canSwitchStudent && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
                O‘quvchini tanlash:
              </label>
              <select
                value={currentStudent.id}
                onChange={(e) => onSelectStudentId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {allStudents
                  .filter((s) => s.status !== 'archived')
                  .map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.studentCode})
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Umumiy o‘zlashtirish</span>
            <Award className="h-4 w-4 text-blue-700" />
          </div>
          {performance && (
            <>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {performance.formattedScore}
              </div>
              <p className={`mt-1 text-xs font-semibold ${ACADEMIC_LEVEL_META[performance.level].textColor}`}>
                {ACADEMIC_LEVEL_META[performance.level].label} ({performance.percent}%)
              </p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Davomat ko‘rsatkichi</span>
            <CalendarCheck className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {attendancePct}%
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {myAttendance.length} ta qayd etilgan dars kuni
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Fanlar bo‘yicha baholar</span>
            <GraduationCap className="h-4 w-4 text-blue-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {myGrades.length}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {subjectAverages.length} ta fan kesimida
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Uy vazifalari</span>
            <BookOpen className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {myHomeworks.filter((h) => h.submissions[currentStudent.id]?.status === 'topshirdi').length}
            /{myHomeworks.length}
          </div>
          <p className="mt-1 text-xs text-slate-500">Topshirilgan vazifalar</p>
        </div>
      </div>

      {/* Today's lessons with topic, textbook page, and homework */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {previewDay === todayKey
                ? `Bugungi darslar (${previewDayLabel})`
                : `${previewDayLabel} darslari`}
            </h2>
            <p className="text-xs text-slate-500">
              Har bir darsning mavzusi, kitob beti va shu kunlik uyga vazifasi
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {WEEK_DAYS.map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => setPreviewDay(d.key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  previewDay === d.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {d.short}
              </button>
            ))}
          </div>
        </div>

        {dayLessons.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500">
            {previewDayLabel} kuni uchun dars jadvali kiritilmagan.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {dayLessons.map((lesson) => {
              const matchedHw = myHomeworks.find(
                (hw) => hw.subject.trim().toLowerCase() === lesson.subject.trim().toLowerCase()
              );
              const effectiveHomework =
                lesson.dailyHomework?.trim() ||
                (matchedHw ? `${matchedHw.title} (muddat: ${matchedHw.dueDate})` : '');
              return (
                <div key={lesson.id} className="px-5 py-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-500 whitespace-nowrap">
                        {lesson.period}-para
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{lesson.subject}</div>
                        <div className="text-xs text-slate-500">
                          {lesson.teacher} · {lesson.room}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap shrink-0">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {lesson.startTime}–{lesson.endTime}
                    </div>
                  </div>
                  {(lesson.topic?.trim() || lesson.textbookPage?.trim() || effectiveHomework) && (
                    <div className="ml-12 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs space-y-1">
                      {lesson.topic?.trim() && (
                        <p className="text-slate-800">
                          <span className="font-semibold text-slate-600">Mavzu: </span>
                          {lesson.topic}
                        </p>
                      )}
                      {lesson.textbookPage?.trim() && (
                        <p className="text-slate-700">
                          <span className="font-semibold text-slate-600">Kitob beti: </span>
                          <span className="font-mono tabular-nums text-slate-900">
                            {lesson.textbookPage}
                          </span>
                        </p>
                      )}
                      {effectiveHomework && (
                        <p className="text-blue-900">
                          <span className="font-semibold text-blue-700">Uyga vazifa: </span>
                          {effectiveHomework}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* eMaktab Subject Averages & 4-Quarter Tabel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            O‘zbekiston eMaktab tabeli — Fanlar bo‘yicha choraklik va BSB/CHSB natijalarim
          </h2>
          <span className="text-xs text-slate-500">
            Kunlik FB (10%) + BSB (50%) + CHSB (40%) = 100 ball (86+→5, 66–85→4, 30–65→3)
          </span>
        </div>
        {subjectAverages.length === 0 ? (
          <p className="text-xs text-slate-500">Hozircha fanlardan baholar qo‘yilmagan.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                  <th className="px-3 py-2.5">Fan</th>
                  <th className="px-3 py-2.5 text-right">FB (/10)</th>
                  <th className="px-3 py-2.5 text-right">BSB (/50)</th>
                  <th className="px-3 py-2.5 text-right">CHSB (/40)</th>
                  <th className="px-3 py-2.5 text-center">1-ch</th>
                  <th className="px-3 py-2.5 text-center">2-ch</th>
                  <th className="px-3 py-2.5 text-center">3-ch</th>
                  <th className="px-3 py-2.5 text-center">4-ch</th>
                  <th className="px-3 py-2.5 text-center">Yillik</th>
                  <th className="px-3 py-2.5 text-right">Umumiy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjectAverages.map((sub) => (
                  <tr key={sub.subject} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                      {sub.subject}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {sub.bsb.fbScore !== null ? sub.bsb.fbScore : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {sub.bsb.bsbScore !== null ? sub.bsb.bsbScore : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {sub.bsb.chsbScore !== null ? sub.bsb.chsbScore : '—'}
                    </td>
                    {([1, 2, 3, 4] as const).map((qNum) => {
                      const qData = sub.annual?.quarters[qNum];
                      const has = Boolean(qData && qData.hasAnyRecord && qData.breakdown.possibleBall > 0);
                      return (
                        <td key={qNum} className="px-3 py-2.5 text-center font-mono tabular-nums">
                          {has && qData ? (
                            <span
                              title={`${qData.breakdown.percent}%`}
                              className={`inline-flex min-w-[1.75rem] items-center justify-center rounded border px-1.5 py-0.5 text-[11px] font-bold ${getEmaktabGrade5Colors(
                                qData.breakdown.grade5
                              )}`}
                            >
                              {qData.breakdown.grade5}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                      {sub.annual?.annualGrade5 ? (
                        <span
                          className={`inline-flex min-w-[1.75rem] items-center justify-center rounded border px-1.5 py-0.5 text-[11px] font-bold ${getEmaktabGrade5Colors(
                            sub.annual.annualGrade5
                          )}`}
                        >
                          {sub.annual.annualGrade5}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {sub.formatted}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Grades Table */}
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Baholar jurnali</h2>
            <p className="text-xs text-slate-500">Kunlik (1–10 ball), BSB va CHSB natijalari</p>
          </div>
          {myGrades.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              Baholar hali kiritilmagan.
            </div>
          ) : (
            <div className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto">
              {myGrades.map((g) => {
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
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Attendance & Homework */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Davomat tarixi</h2>
              <p className="text-xs text-slate-500">Dars sanalari bo‘yicha qatnashuv</p>
            </div>
            {myAttendance.length === 0 ? (
              <div className="px-5 py-6 text-center text-xs text-slate-500">
                Davomat qaydlari topilmadi.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {myAttendance.map((att) => {
                  const meta = ATTENDANCE_META[att.status];
                  const Icon = meta.Icon;
                  return (
                    <div
                      key={att.id}
                      className="flex items-center justify-between px-5 py-2.5 text-xs"
                    >
                      <span className="font-mono tabular-nums text-slate-600">
                        {att.lessonDate}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${meta.color}`}>
                        <Icon className="h-3.5 w-3.5" />
                        {meta.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Uy vazifalari</h2>
              <Bell className="h-4 w-4 text-slate-400" />
            </div>
            {myHomeworks.length === 0 ? (
              <div className="px-5 py-6 text-center text-xs text-slate-500">
                Faol uy vazifalari yo‘q.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {myHomeworks.map((hw) => {
                  const sub = hw.submissions[currentStudent.id] ?? { status: 'kutilmoqda' as const };
                  return (
                    <div key={hw.id} className="flex items-start justify-between gap-4 px-5 py-3">
                      <div>
                        <div className="text-xs font-semibold text-blue-700">{hw.subject}</div>
                        <div className="text-sm font-medium text-slate-900">{hw.title}</div>
                        <div className="text-xs text-slate-500">
                          Muddat: <span className="font-mono tabular-nums">{hw.dueDate}</span>
                        </div>
                      </div>
                      <div className="text-right text-xs">
                        <div className="font-semibold text-slate-800">
                          {SUBMISSION_LABELS[sub.status]}
                        </div>
                        {typeof sub.score === 'number' && (
                          <div className="font-mono tabular-nums text-slate-600">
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

      {/* Personal Notifications */}
      {myNotifications.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">So‘nggi xabarnomalar</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {myNotifications.slice(0, 5).map((n) => (
              <div
                key={n.id}
                className={`flex items-center justify-between gap-4 px-5 py-3 text-xs ${
                  n.read ? 'bg-white' : 'bg-blue-50/35'
                }`}
              >
                <div>
                  <span className="font-semibold text-slate-900">{n.title}</span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="font-mono text-slate-500">{n.createdAt}</span>
                  <p className="mt-0.5 text-slate-600">{n.message}</p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => onMarkNotificationRead(n.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Check className="h-3 w-3" />
                    O‘qilgan
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
