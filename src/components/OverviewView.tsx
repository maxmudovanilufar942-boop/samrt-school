import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  GraduationCap,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { WEEK_DAYS } from '../data/seedData';
import {
  AcademicLevel,
  ActiveTab,
  AttendanceStatus,
  Classroom,
  GradeRecord,
  Homework,
  LessonSlot,
  Student,
  StudentTransferRecord,
  UserRole,
  WeekDay,
} from '../types';
import {
  ACADEMIC_LEVEL_META,
  computeStudentPerformance,
  getEffectiveHomeworksForStudent,
  GRADING_SCALE_META,
} from '../utils/grading';

interface OverviewViewProps {
  classroom: Classroom;
  allClassrooms: Classroom[];
  students: Student[];
  allStudents: Student[];
  userRole: UserRole;
  lessons: LessonSlot[];
  homeworks: Homework[];
  allHomeworks: Homework[];
  grades: GradeRecord[];
  transfers: StudentTransferRecord[];
  systemSummary: {
    totalClasses: number;
    totalTeachers: number;
    activeStudents: number;
    archivedStudents: number;
    globalAttendancePct: number;
    globalGradeAvgPct: number;
  };
  onNavigate: (tab: ActiveTab) => void;
  onSelectClassroom: (classroomId: string) => void;
  onEditClassroom: () => void;
  onSetAttendance: (id: string, status: AttendanceStatus) => void;
  onAddSubjectTeacher: (classroomId: string, subject: string, teacher: string) => void;
  onRemoveSubjectTeacher: (classroomId: string, assignmentId: string) => void;
  onExportJson: () => void;
  onResetDemo: () => void;
  canAddStudent?: boolean;
  onOpenAddStudent?: () => void;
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

export function OverviewView({
  classroom,
  allClassrooms,
  students,
  allStudents,
  userRole,
  lessons,
  homeworks,
  allHomeworks,
  grades,
  transfers,
  systemSummary,
  onNavigate,
  onSelectClassroom,
  onEditClassroom,
  onSetAttendance,
  onAddSubjectTeacher,
  onRemoveSubjectTeacher,
  onExportJson,
  onResetDemo,
  canAddStudent = false,
  onOpenAddStudent,
}: OverviewViewProps) {
  const [newSubject, setNewSubject] = useState('');
  const [newTeacher, setNewTeacher] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [schoolAbsentFilter, setSchoolAbsentFilter] = useState<'absent_all' | 'kelmadi' | 'sababli' | 'kechikdi'>('absent_all');
  const [schoolClassFilter, setSchoolClassFilter] = useState<string>('all');

  const filteredOverviewStudents = students.filter((s) => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.studentCode.toLowerCase().includes(q) ||
      s.parentPhone.toLowerCase().includes(q)
    );
  });

  const activeScale = classroom.gradingScale ?? 'bsb-chsb';
  const subjectTeachers = classroom.subjectTeachers ?? [];
  const classTransfersCount = transfers.filter(
    (t) => t.fromClassroomId === classroom.id || t.toClassroomId === classroom.id
  ).length;

  const levelCounts: Record<AcademicLevel, number> = {
    alochi: 0,
    yaxshi: 0,
    qoniqarli: 0,
    'yordam-kerak': 0,
  };
  for (const s of students) {
    const perf = computeStudentPerformance(
      s,
      grades.filter((g) => g.studentId === s.id),
      getEffectiveHomeworksForStudent(s, allHomeworks),
      activeScale
    );
    levelCounts[perf.level] += 1;
  }

  const handleQuickAddSubjectTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newTeacher.trim()) return;
    onAddSubjectTeacher(classroom.id, newSubject, newTeacher);
    setNewSubject('');
    setNewTeacher('');
  };

  const presentCount = students.filter((s) => s.attendance === 'keldi').length;
  const lateCount = students.filter((s) => s.attendance === 'kechikdi').length;
  const excusedCount = students.filter((s) => s.attendance === 'sababli').length;
  const attendancePct =
    students.length > 0 ? Math.round(((presentCount + lateCount) / students.length) * 100) : 0;

  const todayKey = getTodayWeekDay();
  const [previewDay, setPreviewDay] = useState<WeekDay>(todayKey);
  const previewDayLabel = WEEK_DAYS.find((d) => d.key === previewDay)?.label ?? 'Dushanba';
  const dayLessons = lessons
    .filter((l) => l.day === previewDay)
    .sort((a, b) => a.period - b.period);

  const totalHomeworkChecks = homeworks.reduce((acc, hw) => acc + students.length, 0);
  const submittedChecks = homeworks.reduce((acc, hw) => {
    return (
      acc +
      students.filter((s) => hw.submissions[s.id]?.status === 'topshirdi').length
    );
  }, 0);
  const homeworkCompletionPct =
    totalHomeworkChecks > 0 ? Math.round((submittedChecks / totalHomeworkChecks) * 100) : 0;

  const schoolActiveStudents = allStudents.filter((s) => s.status !== 'archived');
  const schoolKeldiCount = schoolActiveStudents.filter((s) => s.attendance === 'keldi').length;
  const schoolKechikdiCount = schoolActiveStudents.filter((s) => s.attendance === 'kechikdi').length;
  const schoolSababliCount = schoolActiveStudents.filter((s) => s.attendance === 'sababli').length;
  const schoolKelmadiCount = schoolActiveStudents.filter((s) => s.attendance === 'kelmadi').length;
  const schoolAttendancePct =
    schoolActiveStudents.length > 0
      ? Math.round(((schoolKeldiCount + schoolKechikdiCount) / schoolActiveStudents.length) * 100)
      : 0;

  const classroomById = new Map(allClassrooms.map((c) => [c.id, c]));

  const schoolClassAttendanceRows = allClassrooms.map((cls) => {
    const clsStudents = schoolActiveStudents.filter((s) => s.classroomId === cls.id);
    const keldi = clsStudents.filter((s) => s.attendance === 'keldi').length;
    const kechikdi = clsStudents.filter((s) => s.attendance === 'kechikdi').length;
    const sababli = clsStudents.filter((s) => s.attendance === 'sababli').length;
    const kelmadi = clsStudents.filter((s) => s.attendance === 'kelmadi').length;
    const total = clsStudents.length;
    const pct = total > 0 ? Math.round(((keldi + kechikdi) / total) * 100) : 0;
    return { cls, total, keldi, kechikdi, sababli, kelmadi, pct };
  });

  const schoolFilteredAbsentees = schoolActiveStudents
    .filter((s) => {
      if (schoolClassFilter !== 'all' && s.classroomId !== schoolClassFilter) return false;
      if (schoolAbsentFilter === 'kelmadi') return s.attendance === 'kelmadi';
      if (schoolAbsentFilter === 'sababli') return s.attendance === 'sababli';
      if (schoolAbsentFilter === 'kechikdi') return s.attendance === 'kechikdi';
      return s.attendance === 'kelmadi' || s.attendance === 'sababli';
    })
    .sort((a, b) => {
      const rank = (st: AttendanceStatus) =>
        st === 'kelmadi' ? 0 : st === 'sababli' ? 1 : st === 'kechikdi' ? 2 : 3;
      return rank(a.attendance) - rank(b.attendance);
    });

  return (
    <div className="space-y-6">
      {userRole === 'admin' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-blue-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  Butun maktab davomati va kelmaganlar nazorati
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Barcha {allClassrooms.length} ta sinf va {schoolActiveStudents.length} nafar faol o‘quvchi bo‘yicha jonli davomat holati
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              Davomat jurnalini ochish
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <span className="text-xs font-medium text-slate-500">Maktab davomati</span>
                <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {schoolAttendancePct}%
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {schoolKeldiCount + schoolKechikdiCount}/{schoolActiveStudents.length} nafar darsda
                </p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
                <span className="text-xs font-medium text-emerald-800">Keldi</span>
                <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                  {schoolKeldiCount}
                </div>
                <p className="mt-0.5 text-[11px] text-emerald-700/80">nafar o‘quvchi</p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4">
                <span className="text-xs font-medium text-amber-800">Kechikdi</span>
                <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-amber-700">
                  {schoolKechikdiCount}
                </div>
                <p className="mt-0.5 text-[11px] text-amber-700/80">nafar o‘quvchi</p>
              </div>
              <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-4">
                <span className="text-xs font-medium text-blue-800">Sababli</span>
                <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-blue-700">
                  {schoolSababliCount}
                </div>
                <p className="mt-0.5 text-[11px] text-blue-700/80">nafar o‘quvchi</p>
              </div>
              <div className="col-span-2 rounded-lg border border-red-200 bg-red-50/50 p-4 sm:col-span-1">
                <span className="text-xs font-medium text-red-800">Kelmadi (sababsiz)</span>
                <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-red-700">
                  {schoolKelmadiCount}
                </div>
                <p className="mt-0.5 text-[11px] text-red-700/80">nafar o‘quvchi</p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Sinflar kesimida davomat
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {schoolClassAttendanceRows.map(({ cls, total, keldi, kechikdi, sababli, kelmadi, pct }) => {
                  const isCurrent = cls.id === classroom.id;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => onSelectClassroom(cls.id)}
                      className={`rounded-lg border p-3.5 text-left transition-colors ${
                        isCurrent
                          ? 'border-blue-300 bg-blue-50/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">{cls.name}</span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">
                          {pct}%
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {cls.roomNumber} · {cls.curator}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                        <span className="text-emerald-700 font-medium">
                          Keldi: {keldi + kechikdi}/{total}
                        </span>
                        {kelmadi > 0 && (
                          <span className="font-semibold text-red-700">Kelmadi: {kelmadi}</span>
                        )}
                        {sababli > 0 && (
                          <span className="font-medium text-blue-700">Sababli: {sababli}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200">
              <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Kelmagan va kechikkan o‘quvchilar ro‘yxati ({schoolFilteredAbsentees.length} nafar)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Butun maktab bo‘yicha darsda yo‘q yoki kechikkan o‘quvchilar ro‘yxati
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={schoolClassFilter}
                    onChange={(e) => setSchoolClassFilter(e.target.value)}
                    aria-label="Sinf bo‘yicha filtrlash"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="all">Barcha sinflar</option>
                    {allClassrooms.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-0.5">
                    {(
                      [
                        ['absent_all', `Kelmaganlar (${schoolKelmadiCount + schoolSababliCount})`],
                        ['kelmadi', `Sababsiz (${schoolKelmadiCount})`],
                        ['sababli', `Sababli (${schoolSababliCount})`],
                        ['kechikdi', `Kechikdi (${schoolKechikdiCount})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSchoolAbsentFilter(key)}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          schoolAbsentFilter === key
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {schoolFilteredAbsentees.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-emerald-700 bg-emerald-50/30">
                  Tanlangan mezon bo‘yicha darsga kelmagan o‘quvchilar mavjud emas.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500">
                        <th className="px-4 py-2.5">Sinf</th>
                        <th className="px-4 py-2.5">O‘quvchi F.I.O.</th>
                        <th className="px-4 py-2.5">Ota-ona telefoni</th>
                        <th className="px-4 py-2.5">Holati</th>
                        <th className="px-4 py-2.5 text-right">Tezkor o‘zgartirish</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {schoolFilteredAbsentees.map((st) => {
                        const cls = classroomById.get(st.classroomId);
                        const statusMeta =
                          st.attendance === 'kelmadi'
                            ? { label: 'Kelmadi (sababsiz)', cls: 'text-red-700', Icon: AlertCircle }
                            : st.attendance === 'sababli'
                              ? { label: 'Sababli', cls: 'text-blue-700', Icon: FileCheck2 }
                              : { label: 'Kechikdi', cls: 'text-amber-700', Icon: Clock };
                        const StIcon = statusMeta.Icon;

                        return (
                          <tr key={st.id} className="hover:bg-slate-50/80">
                            <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                              {cls?.name ?? st.classroomId}
                            </td>
                            <td className="px-4 py-2.5 font-medium text-slate-900">
                              {st.fullName}
                              <span className="ml-2 font-mono text-[11px] text-slate-400">
                                {st.studentCode}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                              {st.parentPhone}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1 font-semibold ${statusMeta.cls}`}>
                                <StIcon className="h-3.5 w-3.5" />
                                {statusMeta.label}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-0.5">
                                {(['keldi', 'kechikdi', 'sababli', 'kelmadi'] as AttendanceStatus[]).map(
                                  (statusKey) => (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      onClick={() => onSetAttendance(st.id, statusKey)}
                                      className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                                        st.attendance === statusKey
                                          ? 'bg-white text-slate-900 shadow-sm'
                                          : 'text-slate-500 hover:text-slate-900'
                                      }`}
                                    >
                                      {statusKey === 'keldi'
                                        ? 'Keldi'
                                        : statusKey === 'kechikdi'
                                          ? 'Kechikdi'
                                          : statusKey === 'sababli'
                                            ? 'Sababli'
                                            : 'Kelmadi'}
                                    </button>
                                  )
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* eMaktab Banner Card */}
      <div className="rounded-xl border border-blue-200 bg-gradient-to-r from-blue-700 to-indigo-800 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              <Award className="h-3.5 w-3.5" />
              O‘zbekiston eMaktab Standarti
            </span>
            <h2 className="text-xl font-bold tracking-tight text-white">
              BSB va CHSB Mezonli Baholash & Choraklik Tabel
            </h2>
            <p className="text-xs text-blue-100 max-w-2xl">
              Kunlik FB (1–10 ball · 10%) + BSB (50%) + CHSB (40%) = 100 ball. BSB doimo CHSBdan oldin bajariladi va 4 ta chorak hamda yillik tabel avtomatik shakllanadi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('grades')}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-blue-900 shadow hover:bg-blue-50 whitespace-nowrap shrink-0 transition-colors"
          >
            <GraduationCap className="h-4 w-4 text-blue-700" />
            eMaktab Jurnali va Tabelni Ochish
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{classroom.gradeLevel}</span>
            <span aria-hidden="true">·</span>
            <span>{classroom.roomNumber}</span>
            <span aria-hidden="true">·</span>
            <span>{classroom.shift}</span>
            <span aria-hidden="true">·</span>
            <span>{GRADING_SCALE_META[activeScale].label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{classroom.academicYear}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {classroom.name} boshqaruv markazi
          </h1>
          <p className="text-sm text-slate-600">
            Sinf rahbari: <span className="font-medium text-slate-900">{classroom.curator}</span>
            <span className="mx-2 text-slate-300">|</span>
            Xona sig‘imi:{' '}
            <span className="font-mono tabular-nums text-slate-900">
              {students.length}/{classroom.capacity} o‘rin
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <label htmlFor="overview-classroom-select" className="text-xs font-medium text-slate-500 whitespace-nowrap">
              Sinf:
            </label>
            <select
              id="overview-classroom-select"
              value={classroom.id}
              onChange={(e) => onSelectClassroom(e.target.value)}
              aria-label="Sinfni tanlash"
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 hover:bg-white focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              {allClassrooms.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.roomNumber})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={onEditClassroom}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Pencil className="h-4 w-4" />
            Sinfni tahrirlash
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            JSON eksport
          </button>
        </div>
      </div>

      {/* System-wide Database Totals Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-slate-600">
          <span>
            Maktab jami: <strong className="font-mono text-slate-900">{systemSummary.totalClasses}</strong> sinf
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-mono text-slate-900">{systemSummary.totalTeachers}</strong> o‘qituvchi
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-mono text-slate-900">{systemSummary.activeStudents}</strong> faol o‘quvchi
            {systemSummary.archivedStudents > 0 && (
              <span className="ml-1 text-slate-400">
                ({systemSummary.archivedStudents} arxiv)
              </span>
            )}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Umumiy davomat:{' '}
            <strong className="font-mono text-emerald-700">{systemSummary.globalAttendancePct}%</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Umumiy o‘zlashtirish:{' '}
            <strong className="font-mono text-blue-700">{systemSummary.globalGradeAvgPct}%</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('classes')}
          className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
        >
          Sinflar va o‘qituvchilar
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>O‘quvchilar soni</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {students.length}
            </span>
            <span className="text-xs text-slate-500">nafar o‘quvchi</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Kunlik davomat</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {attendancePct}%
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {presentCount} keldi · {lateCount} kechikdi
              {excusedCount > 0 ? ` · ${excusedCount} sababli` : ''}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Haftalik darslar</span>
            <CalendarDays className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {lessons.length}
            </span>
            <span className="text-xs text-slate-500">soat dars jadvali</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Vazifa bajarilishi</span>
            <BookOpen className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {homeworkCompletionPct}%
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {homeworks.length} ta topshiriq
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {previewDay === todayKey
                    ? `Bugungi darslar (${previewDayLabel})`
                    : `${previewDayLabel} darslari`}
                </h2>
                <p className="text-xs text-slate-500">
                  Jami {dayLessons.length} ta dars · To‘liq kunlik jadval
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
              >
                To‘liq jadval
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {WEEK_DAYS.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setPreviewDay(d.key)}
                  className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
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

          <div className="divide-y divide-slate-100">
            {dayLessons.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm text-slate-600">
                  {previewDayLabel} kuni uchun darslar hali kiritilmagan.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('timetable')}
                  className="mt-3 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  Dars qo‘shish
                </button>
              </div>
            ) : (
              dayLessons.map((lesson) => {
                const matchedHw = homeworks.find(
                  (hw) =>
                    hw.subject.trim().toLowerCase() === lesson.subject.trim().toLowerCase()
                );
                const effectiveHomework =
                  lesson.dailyHomework?.trim() ||
                  (matchedHw ? `${matchedHw.title} (muddat: ${matchedHw.dueDate})` : '');
                const hasDetails = Boolean(
                  lesson.topic?.trim() || lesson.textbookPage?.trim() || effectiveHomework
                );

                return (
                  <div
                    key={lesson.id}
                    className="px-6 py-3.5 hover:bg-slate-50 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-500 whitespace-nowrap">
                          {lesson.period}-para
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">{lesson.subject}</p>
                          <p className="text-xs text-slate-500">
                            {lesson.teacher} · {lesson.room}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap shrink-0">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {lesson.startTime}–{lesson.endTime}
                      </div>
                    </div>

                    {hasDetails ? (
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
                    ) : (
                      <div className="ml-12">
                        <button
                          type="button"
                          onClick={() => onNavigate('timetable')}
                          className="text-[11px] font-medium text-blue-700 hover:text-blue-800"
                        >
                          Mavzu va kitob betini kiritish →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Faol uy vazifalari
              </h2>
              <p className="text-xs text-slate-500">
                Topshirish muddati va o‘quvchilar faolligi
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('homework')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Barchasini ko‘rish
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {homeworks.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm text-slate-600">
                  Hozircha bu sinf uchun uy vazifalari mavjud emas.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('homework')}
                  className="mt-3 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  Birinchi vazifani yaratish
                </button>
              </div>
            ) : (
              homeworks.slice(0, 4).map((hw) => {
                const done = students.filter(
                  (s) => hw.submissions[s.id]?.status === 'topshirdi'
                ).length;
                const total = students.length;
                return (
                  <div
                    key={hw.id}
                    className="flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{hw.title}</p>
                      <p className="text-xs text-slate-500">
                        {hw.subject} · Muddat:{' '}
                        <span className="font-mono tabular-nums">{hw.dueDate}</span>
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                        {done}/{total}
                      </p>
                      <p className="text-xs text-slate-500">topshirdi</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Fanlar va o‘qituvchilar tarkibi
              </h2>
              <p className="text-xs text-slate-500">
                Sinfga biriktirilgan fanlar va mas’ul o‘qituvchilar ({subjectTeachers.length} ta)
                {classTransfersCount > 0 && ` · ${classTransfersCount} ta sinf ko‘chishi tarixi`}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleQuickAddSubjectTeacher}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              required
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Fan nomi..."
              className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              required
              value={newTeacher}
              onChange={(e) => setNewTeacher(e.target.value)}
              placeholder="O‘qituvchi F.I.O."
              className="w-44 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Belgilash
            </button>
          </form>
        </div>

        {subjectTeachers.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-slate-500">
            Hozircha fan va o‘qituvchilar belgilanmagan. Yuqoridagi forma orqali qo‘shing.
          </div>
        ) : (
          <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 lg:grid-cols-3 sm:divide-y-0">
            {subjectTeachers.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between border-b border-slate-100 px-6 py-3 sm:border-r sm:even:border-r-0 lg:even:border-r"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{item.subject}</p>
                  <p className="truncate text-xs text-slate-500">{item.teacher}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveSubjectTeacher(classroom.id, item.id)}
                  className="ml-2 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                  aria-label={`${item.subject} fanini o‘chirish`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {classroom.name} — O‘quvchilar jadvali
              </h2>
              <p className="text-xs text-slate-500">
                Jami {students.length} nafar o‘quvchi · Davomat, parta joyi va o‘zlashtirish
                jadvali
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="O‘quvchini qidirish..."
                className="w-44 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            {canAddStudent && onOpenAddStudent && (
              <button
                type="button"
                onClick={onOpenAddStudent}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" />
                O‘quvchi qo‘shish
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              O‘quvchilarni boshqarish
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {filteredOverviewStudents.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm text-slate-600">
              {students.length === 0
                ? 'Hozircha bu sinfda o‘quvchilar ro‘yxati bo‘sh.'
                : 'Qidiruv bo‘yicha o‘quvchi topilmadi.'}
            </p>
            {students.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="mt-3 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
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
                  <th className="px-4 py-3">O‘quvchi F.I.O.</th>
                  <th className="px-4 py-3">Parta</th>
                  <th className="px-4 py-3">Ota-ona telefoni</th>
                  <th className="px-4 py-3 text-right">Baho</th>
                  <th className="px-4 py-3">O‘qish darajasi</th>
                  <th className="px-4 py-3 text-right">Uy vazifa</th>
                  <th className="px-4 py-3">Bugungi davomat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOverviewStudents.map((student) => {
                  const effectiveHws = getEffectiveHomeworksForStudent(student, allHomeworks);
                  const hwDone = effectiveHws.filter(
                    (h) => h.submissions[student.id]?.status === 'topshirdi'
                  ).length;
                  const studentGrades = grades.filter((g) => g.studentId === student.id);
                  const perf = computeStudentPerformance(
                    student,
                    studentGrades,
                    effectiveHws,
                    activeScale
                  );
                  const levelMeta = ACADEMIC_LEVEL_META[perf.level];
                  const attMeta =
                    student.attendance === 'keldi'
                      ? { label: 'Keldi', color: 'text-emerald-700', Icon: CheckCircle2 }
                      : student.attendance === 'kechikdi'
                        ? { label: 'Kechikdi', color: 'text-amber-700', Icon: Clock }
                        : student.attendance === 'sababli'
                          ? { label: 'Sababli', color: 'text-blue-700', Icon: FileCheck2 }
                          : { label: 'Kelmadi', color: 'text-red-700', Icon: AlertCircle };
                  const AttIcon = attMeta.Icon;

                  return (
                    <tr key={student.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500">
                        {student.studentCode}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {student.fullName}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">
                        {student.seatRow}-qator · {student.seatCol}-ustun
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">
                        {student.parentPhone}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-medium tabular-nums text-slate-900 whitespace-nowrap">
                        {perf.formattedScore}
                      </td>
                      <td className={`px-4 py-3 text-xs font-medium ${levelMeta.textColor} whitespace-nowrap`}>
                        {levelMeta.label}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                        {hwDone}/{effectiveHws.length}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${attMeta.color} whitespace-nowrap`}
                          >
                            <AttIcon className="h-3.5 w-3.5" />
                            {attMeta.label}
                          </span>
                          <div className="ml-1 flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-0.5">
                            {(['keldi', 'kechikdi', 'sababli', 'kelmadi'] as AttendanceStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => onSetAttendance(student.id, st)}
                                className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                                  student.attendance === st
                                    ? 'bg-white text-slate-900 shadow-sm'
                                    : 'text-slate-500 hover:text-slate-900'
                                }`}
                              >
                                {st === 'keldi'
                                  ? 'K'
                                  : st === 'kechikdi'
                                    ? 'Kech'
                                    : st === 'sababli'
                                      ? 'Sab'
                                      : 'Yo‘q'}
                              </button>
                            ))}
                          </div>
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

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                O‘quvchilarning o‘qish darajasi taqsimoti
              </h2>
              <p className="text-xs text-slate-500">
                Baholash tizimi: {GRADING_SCALE_META[activeScale].label} · {grades.length} ta baho
                qaydi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('grades')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
          >
            Baholar jurnaliga o‘tish
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {(['alochi', 'yaxshi', 'qoniqarli', 'yordam-kerak'] as AcademicLevel[]).map((lvl) => {
            const meta = ACADEMIC_LEVEL_META[lvl];
            return (
              <div key={lvl} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
                <p className={`text-xs font-medium ${meta.textColor}`}>{meta.label}</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
                  {levelCounts[lvl]}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">{meta.shortDesc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-4">
        <p className="text-xs text-slate-500">
          Barcha sinf ma’lumotlari brauzeringiz xotirasida avtomatik saqlanadi.
        </p>
        <button
          type="button"
          onClick={onResetDemo}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Namuna ma’lumotlarni tiklash
        </button>
      </div>
    </div>
  );
}
