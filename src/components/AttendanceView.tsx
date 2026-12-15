import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileCheck2,
  Lock,
  MessageSquare,
  Phone,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  Classroom,
  Student,
  UserRole,
} from '../types';

interface AttendanceViewProps {
  classrooms: Classroom[];
  activeClassroomId: string;
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  userRole: UserRole;
  activeUserName: string;
  activeTeacherName: string;
  onRecordAttendance: (params: {
    studentId: string;
    classId: string;
    lessonDate: string;
    status: AttendanceStatus;
    markedBy: string;
  }) => void;
  onOpenAddStudent?: (classroomId: string) => void;
}

const STATUS_META: Record<
  AttendanceStatus,
  { label: string; textColor: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  keldi: { label: 'Keldi', textColor: 'text-emerald-700', Icon: CheckCircle2 },
  kechikdi: { label: 'Kechikdi', textColor: 'text-amber-700', Icon: Clock },
  sababli: { label: 'Sababli', textColor: 'text-blue-700', Icon: FileCheck2 },
  kelmadi: { label: 'Kelmadi', textColor: 'text-red-700', Icon: AlertCircle },
};

export function AttendanceView({
  classrooms,
  activeClassroomId,
  students,
  attendanceRecords,
  userRole,
  activeUserName,
  activeTeacherName,
  onRecordAttendance,
  onOpenAddStudent,
}: AttendanceViewProps) {
  const [selectedClassId, setSelectedClassId] = useState(
    userRole === 'admin' ? 'all' : activeClassroomId
  );
  const [lessonDate, setLessonDate] = useState('2026-12-11');
  const [statusFilter, setStatusFilter] = useState<'all' | 'absent' | 'kelmadi' | 'kechikdi'>('all');
  const [aiCallingStudent, setAiCallingStudent] = useState<Student | null>(null);
  const [callStatus, setCallStatus] = useState<'ringing' | 'connected' | 'unanswered' | 'sms_sent'>('ringing');

  const isAllSchool = userRole === 'admin' && selectedClassId === 'all';

  const selectedClassroom = useMemo(
    () =>
      isAllSchool
        ? null
        : classrooms.find((c) => c.id === selectedClassId) ?? classrooms[0] ?? null,
    [classrooms, selectedClassId, isAllSchool]
  );

  const classroomById = useMemo(
    () => new Map(classrooms.map((c) => [c.id, c])),
    [classrooms]
  );

  const canEditClassroomAttendance = useMemo(() => {
    if (userRole === 'admin') return true;
    if (userRole !== 'teacher' || !selectedClassroom) return false;
    const teacherLower = activeTeacherName.trim().toLowerCase();
    const isCurator = selectedClassroom.curator.trim().toLowerCase() === teacherLower;
    const teachesSubject = (selectedClassroom.subjectTeachers ?? []).some(
      (st) => st.teacher.trim().toLowerCase() === teacherLower
    );
    return isCurator || teachesSubject;
  }, [userRole, selectedClassroom, activeTeacherName]);

  const activeStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          s.status !== 'archived' &&
          (isAllSchool || s.classroomId === selectedClassroom?.id)
      ),
    [students, selectedClassroom, isAllSchool]
  );

  const recordByStudentAndDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendanceRecords) {
      if (r.lessonDate === lessonDate) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [attendanceRecords, lessonDate]);

  const dayStats = useMemo(() => {
    let keldi = 0;
    let kechikdi = 0;
    let sababli = 0;
    let kelmadi = 0;
    let unmarked = 0;
    for (const st of activeStudents) {
      const rec = recordByStudentAndDate.get(st.id);
      if (!rec) {
        unmarked += 1;
      } else if (rec.status === 'keldi') {
        keldi += 1;
      } else if (rec.status === 'kechikdi') {
        kechikdi += 1;
      } else if (rec.status === 'sababli') {
        sababli += 1;
      } else {
        kelmadi += 1;
      }
    }
    const total = activeStudents.length;
    const pct = total > 0 ? Math.round(((keldi + kechikdi) / total) * 100) : 0;
    return { keldi, kechikdi, sababli, kelmadi, unmarked, total, pct };
  }, [activeStudents, recordByStudentAndDate]);

  const absentStudentsForDate = useMemo(
    () =>
      activeStudents.filter((st) => {
        const rec = recordByStudentAndDate.get(st.id);
        const effStatus = rec?.status ?? st.attendance;
        return effStatus === 'kelmadi' || effStatus === 'sababli';
      }),
    [activeStudents, recordByStudentAndDate]
  );

  const filteredTableStudents = useMemo(() => {
    if (statusFilter === 'all') return activeStudents;
    return activeStudents.filter((st) => {
      const rec = recordByStudentAndDate.get(st.id);
      const effStatus = rec?.status;
      if (statusFilter === 'absent') {
        return effStatus === 'kelmadi' || effStatus === 'sababli';
      }
      if (statusFilter === 'kelmadi') {
        return effStatus === 'kelmadi';
      }
      return effStatus === 'kechikdi';
    });
  }, [activeStudents, recordByStudentAndDate, statusFilter]);

  const handleMarkAllPresent = () => {
    if (!canEditClassroomAttendance) return;
    for (const st of activeStudents) {
      onRecordAttendance({
        studentId: st.id,
        classId: st.classroomId,
        lessonDate,
        status: 'keldi',
        markedBy: activeUserName,
      });
    }
  };

  const recentClassRecords = useMemo(() => {
    if (!isAllSchool && !selectedClassroom) return [];
    const studentMap = new Map(students.map((s) => [s.id, s]));
    return attendanceRecords
      .filter((r) => isAllSchool || r.classId === selectedClassroom?.id)
      .sort((a, b) => b.lessonDate.localeCompare(a.lessonDate))
      .slice(0, 24)
      .map((r) => ({
        ...r,
        student: studentMap.get(r.studentId),
      }));
  }, [attendanceRecords, selectedClassroom, students, isAllSchool]);

  if (!isAllSchool && !selectedClassroom) return null;

  const scopeLabel = isAllSchool
    ? 'Butun maktab (Barcha sinflar)'
    : selectedClassroom?.name ?? '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Davomat kiritish va nazorat jurnali
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Har bir o‘quvchi va dars sanasi uchun yagona davomat qaydi saqlanadi (takrorlanish
            bloklangan)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600">Sinf:</label>
            <select
              value={isAllSchool ? 'all' : selectedClassroom?.id ?? activeClassroomId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {userRole === 'admin' && (
                <option value="all">Butun maktab (Barcha sinflar)</option>
              )}
              {classrooms.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.roomNumber})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600">Dars sanasi:</label>
            <input
              type="date"
              value={lessonDate}
              onChange={(e) => setLessonDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {canEditClassroomAttendance && onOpenAddStudent && !isAllSchool && selectedClassroom && (
            <button
              type="button"
              onClick={() => onOpenAddStudent(selectedClassroom.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" />
              O‘quvchi qo‘shish
            </button>
          )}

          {canEditClassroomAttendance && activeStudents.length > 0 && (
            <button
              type="button"
              onClick={handleMarkAllPresent}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Barchasini Keldi belgilash
            </button>
          )}
        </div>
      </div>

      {/* Permission Banner */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-xs">
        <div className="flex items-center gap-2.5">
          {canEditClassroomAttendance ? (
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
          ) : (
            <Lock className="h-4 w-4 shrink-0 text-amber-700" />
          )}
          <span className="text-slate-700">
            {canEditClassroomAttendance ? (
              <>
                <span className="font-semibold text-slate-900">{activeUserName}</span> —{' '}
                {scopeLabel} bo‘yicha{' '}
                <span className="font-mono">{lessonDate}</span> sanasidagi davomatni kiritish
                huquqi faol.
              </>
            ) : (
              <span className="text-amber-700">
                Sizda {scopeLabel} sinfi davomatini tahrirlash ruxsati yo‘q (faqat
                o‘zingiz biriktirilgan sinfda o‘zgartirishingiz mumkin).
              </span>
            )}
          </span>
        </div>
        <span className="font-mono tabular-nums text-slate-500 whitespace-nowrap">
          Faol o‘quvchilar: {dayStats.total} nafar
        </span>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Qatnashish foizi</span>
            <Users className="h-4 w-4 text-blue-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {dayStats.pct}%
          </div>
          <p className="mt-0.5 text-xs text-slate-500">Tanlangan sana bo‘yicha</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Keldi</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {dayStats.keldi}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">nafar o‘quvchi</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Kechikdi</span>
            <Clock className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700">
            {dayStats.kechikdi}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">nafar o‘quvchi</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Sababli</span>
            <FileCheck2 className="h-4 w-4 text-blue-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-blue-700">
            {dayStats.sababli}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">nafar o‘quvchi</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Kelmadi / Belgilanmagan</span>
            <AlertCircle className="h-4 w-4 text-red-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-red-700">
            {dayStats.kelmadi}
            {dayStats.unmarked > 0 && (
              <span className="ml-1.5 text-sm text-slate-400">(+{dayStats.unmarked})</span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">nafar o‘quvchi</p>
        </div>
      </div>

      {/* Absent Students Highlight */}
      {absentStudentsForDate.length > 0 && (
        <section className="rounded-xl border border-red-200 bg-red-50/40 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-red-700" />
              <h2 className="text-sm font-semibold text-red-950">
                Darsga kelmagan o‘quvchilar ({absentStudentsForDate.length} nafar)
              </h2>
            </div>
            <span className="text-xs text-red-700">
              {scopeLabel} · {lessonDate}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {absentStudentsForDate.map((st) => {
              const rec = recordByStudentAndDate.get(st.id);
              const effStatus = rec?.status ?? st.attendance;
              const clsName = classroomById.get(st.classroomId)?.name ?? st.classroomId;
              return (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-red-200/80 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900">
                      {st.fullName}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {clsName} · {st.parentPhone}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-semibold ${
                      effStatus === 'kelmadi' ? 'text-red-700' : 'text-blue-700'
                    }`}
                  >
                    {effStatus === 'kelmadi' ? 'Kelmadi' : 'Sababli'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Attendance Sheet Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {scopeLabel} · {lessonDate} davomat jadvali
              </h2>
              <p className="text-xs text-slate-500">
                Holatni tanlaganingizda mavjud yozuv yangilanadi (dublikat yaratilmaydi)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(
              [
                ['all', `Barchasi (${activeStudents.length})`],
                ['absent', `Kelmaganlar (${dayStats.kelmadi + dayStats.sababli})`],
                ['kelmadi', `Sababsiz (${dayStats.kelmadi})`],
                ['kechikdi', `Kechikdi (${dayStats.kechikdi})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredTableStudents.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-3">
            <p className="text-sm text-slate-500">
              {activeStudents.length === 0
                ? 'Bu sinfda faol o‘quvchilar mavjud emas.'
                : 'Tanlangan filtr bo‘yicha o‘quvchilar topilmadi.'}
            </p>
            {activeStudents.length === 0 && canEditClassroomAttendance && onOpenAddStudent && !isAllSchool && selectedClassroom && (
              <button
                type="button"
                onClick={() => onOpenAddStudent(selectedClassroom.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                <UserPlus className="h-3.5 w-3.5" />
                O‘quvchi qo‘shish
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Kod</th>
                  {isAllSchool && <th className="px-4 py-3">Sinf</th>}
                  <th className="px-4 py-3">O‘quvchi F.I.O.</th>
                  <th className="px-4 py-3">Holati</th>
                  <th className="px-4 py-3">Oxirgi belgilash</th>
                  <th className="px-4 py-3 text-right">Davomat belgilash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTableStudents.map((st) => {
                  const rec = recordByStudentAndDate.get(st.id);
                  const meta = rec ? STATUS_META[rec.status] : null;
                  const StatusIcon = meta?.Icon;
                  const clsName = classroomById.get(st.classroomId)?.name ?? st.classroomId;

                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500">
                        {st.studentCode}
                      </td>
                      {isAllSchool && (
                        <td className="px-4 py-3 text-xs font-semibold text-slate-700 whitespace-nowrap">
                          {clsName}
                        </td>
                      )}
                      <td className="px-4 py-3 font-medium text-slate-900">{st.fullName}</td>
                      <td className="px-4 py-3">
                        {meta && StatusIcon ? (
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textColor} whitespace-nowrap`}
                          >
                            <StatusIcon className="h-3.5 w-3.5" />
                            {meta.label}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Belgilanmagan</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {rec ? (
                          <span className="font-mono tabular-nums">
                            {rec.updatedAt} · {rec.markedBy}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                          {(['keldi', 'kechikdi', 'sababli', 'kelmadi'] as AttendanceStatus[]).map((statusKey) => {
                            const isActive = rec?.status === statusKey;
                            return (
                              <button
                                key={statusKey}
                                type="button"
                                disabled={!canEditClassroomAttendance}
                                onClick={() => {
                                  onRecordAttendance({
                                    studentId: st.id,
                                    classId: st.classroomId,
                                    lessonDate,
                                    status: statusKey,
                                    markedBy: activeUserName,
                                  });
                                  if (statusKey === 'kelmadi') {
                                    setAiCallingStudent(st);
                                    setCallStatus('ringing');
                                  }
                                }}
                                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap ${
                                  isActive
                                    ? 'bg-white text-slate-900 shadow-sm'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {STATUS_META[statusKey].label}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* AI Auto-Call & SMS Modal */}
      {aiCallingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-700 animate-pulse">
                  <Phone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    AI Ota-onaga qo‘ng‘iroq qilmoqda
                  </h3>
                  <p className="text-xs text-slate-500">Sababsiz kelmagan o‘quvchi</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAiCallingStudent(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 rounded-xl bg-slate-50 p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">O‘quvchi:</span>
                <span className="font-semibold text-slate-900">{aiCallingStudent.fullName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Sinf:</span>
                <span className="font-semibold text-slate-900">
                  {classroomById.get(aiCallingStudent.classroomId)?.name ?? aiCallingStudent.classroomId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Ota-ona telefoni:</span>
                <span className="font-mono font-semibold text-blue-700">{aiCallingStudent.parentPhone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Holat:</span>
                <span className="font-semibold text-amber-700">
                  {callStatus === 'ringing' && 'Ovozli qo‘ng‘iroq chalinmoqda...'}
                  {callStatus === 'connected' && 'Ota-ona javob berdi (suhbat yakunlandi)'}
                  {callStatus === 'unanswered' && 'Qo‘ng‘iroq ko‘tarilmadi (SMS yuborilmoqda)'}
                  {callStatus === 'sms_sent' && 'AI SMS va hisobot lichkasiga yuborildi'}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 text-xs text-blue-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                AI Ovozli xabar matni:
              </div>
              <p className="italic text-slate-700">
                "Assalomu alaykum! Maktab ma'muriyatidan AI yordamchisi. Farzandingiz {aiCallingStudent.fullName} bugun darsga sababsiz kelmadi. Iltimos, sababini aniqlang."
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCallStatus('connected')}
                className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Ota-ona javob berdi (Xabardor qilindi)
              </button>
              <button
                type="button"
                onClick={() => {
                  setCallStatus('sms_sent');
                  setTimeout(() => setAiCallingStudent(null), 1500);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2"
              >
                <MessageSquare className="h-4 w-4 text-blue-700" />
                Telefon ko‘tarilmadi → AI SMS va Lichkaga xabar yuborish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Historical Attendance Log */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              So‘nggi davomat yozuvlari tarixi
            </h2>
            <p className="text-xs text-slate-500">
              Arxivlangan o‘quvchilarning avvalgi davomat yozuvlari ham tarixda saqlanadi
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {recentClassRecords.length} ta yozuv
          </span>
        </div>

        {recentClassRecords.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-slate-500">
            Hozircha davomat yozuvlari mavjud emas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                  <th className="px-4 py-2.5">Sana</th>
                  <th className="px-4 py-2.5">O‘quvchi</th>
                  <th className="px-4 py-2.5">Holat</th>
                  <th className="px-4 py-2.5">Belgilagan</th>
                  <th className="px-4 py-2.5 text-right">Yangilangan vaqti</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentClassRecords.map((rec) => {
                  const meta = STATUS_META[rec.status];
                  const isArchived = rec.student?.status === 'archived';
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">
                        {rec.lessonDate}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {rec.student?.fullName ?? rec.studentId}
                        {isArchived && (
                          <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                            (Arxiv)
                          </span>
                        )}
                      </td>
                      <td className={`px-4 py-2.5 font-semibold ${meta.textColor}`}>
                        {meta.label}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{rec.markedBy}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                        {rec.updatedAt}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
