import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowRight,
  ArrowRightLeft,
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  History,
  Lock,
  MinusCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import {
  AcademicLevel,
  AttendanceStatus,
  Classroom,
  GradeRecord,
  Homework,
  Student,
  StudentTransferRecord,
  UserRole,
} from '../types';
import {
  ACADEMIC_LEVEL_META,
  ASSESSMENT_TYPE_LABELS,
  computeStudentPerformance,
  getEffectiveHomeworksForStudent,
} from '../utils/grading';

interface StudentsViewProps {
  classroom: Classroom;
  allClassrooms: Classroom[];
  students: Student[];
  allStudents: Student[];
  homeworks: Homework[];
  allHomeworks: Homework[];
  grades: GradeRecord[];
  allGrades: GradeRecord[];
  transfers: StudentTransferRecord[];
  onAddStudent: (data: Omit<Student, 'id'>) => void;
  onUpdateStudent: (id: string, patch: Partial<Omit<Student, 'id'>>) => void;
  onArchiveStudent: (id: string) => void;
  onRestoreStudent: (id: string) => void;
  onSetAttendance: (id: string, status: AttendanceStatus) => void;
  onTransferStudent: (params: {
    studentId: string;
    targetClassroomId: string;
    preserveHistory: boolean;
    reason: string;
    transferredAt: string;
    snapshot: StudentTransferRecord['snapshot'];
  }) => void;
  onDeleteStudent: (id: string) => void;
  userRole?: UserRole;
  activeTeacherName?: string;
  openAddNonce?: number;
}

const LEVEL_ICONS: Record<AcademicLevel, React.ComponentType<{ className?: string }>> = {
  alochi: Award,
  yaxshi: CheckCircle2,
  qoniqarli: MinusCircle,
  'yordam-kerak': AlertTriangle,
};

const ATTENDANCE_LABELS: Record<
  AttendanceStatus,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  keldi: {
    label: 'Keldi',
    colorClass: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  kechikdi: {
    label: 'Kechikdi',
    colorClass: 'text-amber-700',
    Icon: Clock,
  },
  sababli: {
    label: 'Sababli',
    colorClass: 'text-blue-700',
    Icon: FileCheck2,
  },
  kelmadi: {
    label: 'Kelmadi',
    colorClass: 'text-red-700',
    Icon: AlertCircle,
  },
};

export function StudentsView({
  classroom,
  allClassrooms,
  students,
  allStudents,
  homeworks,
  allHomeworks,
  grades,
  allGrades,
  transfers,
  onAddStudent,
  onUpdateStudent,
  onArchiveStudent,
  onRestoreStudent,
  onSetAttendance,
  onTransferStudent,
  onDeleteStudent,
  userRole = 'admin',
  activeTeacherName = '',
  openAddNonce = 0,
}: StudentsViewProps) {
  const [scopeMode, setScopeMode] = useState<'class' | 'all'>('class');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [attendanceFilter, setAttendanceFilter] = useState<'all' | AttendanceStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  // Add/Edit form fields
  const [targetClassroomId, setTargetClassroomId] = useState(classroom.id);
  const [fullName, setFullName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [birthYear, setBirthYear] = useState(2011);
  const [parentPhone, setParentPhone] = useState('');
  const [averageGrade, setAverageGrade] = useState(4.5);
  const [seatRow, setSeatRow] = useState(1);
  const [seatCol, setSeatCol] = useState(1);
  const [notes, setNotes] = useState('');
  const [editPreserveHistory, setEditPreserveHistory] = useState(true);
  const [editTransferReason, setEditTransferReason] = useState('');

  // Transfer modal state
  const [transferModalStudent, setTransferModalStudent] = useState<Student | null>(null);
  const [transferDestId, setTransferDestId] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0, 10));
  const [transferReason, setTransferReason] = useState('');
  const [preserveHistory, setPreserveHistory] = useState(true);

  // Attach from another classroom modal state
  const [attachModalOpen, setAttachModalOpen] = useState(false);
  const [attachSearch, setAttachSearch] = useState('');
  const [attachSelectedIds, setAttachSelectedIds] = useState<string[]>([]);
  const [attachPreserveHistory, setAttachPreserveHistory] = useState(true);
  const [attachReason, setAttachReason] = useState('Sinfga biriktirildi');

  // Student history modal state
  const [historyStudent, setHistoryStudent] = useState<Student | null>(null);

  // Class transfers log modal
  const [classTransfersModalOpen, setClassTransfersModalOpen] = useState(false);

  useEscapeKey(modalOpen, () => setModalOpen(false));
  useEscapeKey(Boolean(transferModalStudent), () => setTransferModalStudent(null));
  useEscapeKey(attachModalOpen, () => setAttachModalOpen(false));
  useEscapeKey(Boolean(historyStudent), () => setHistoryStudent(null));
  useEscapeKey(classTransfersModalOpen, () => setClassTransfersModalOpen(false));

  const classroomMap = useMemo(() => {
    const map = new Map<string, Classroom>();
    for (const c of allClassrooms) map.set(c.id, c);
    return map;
  }, [allClassrooms]);

  const allowedClassrooms = useMemo(() => {
    if (userRole !== 'teacher') return allClassrooms;
    const teacherLower = activeTeacherName.trim().toLowerCase();
    return allClassrooms.filter(
      (cls) =>
        cls.curator.trim().toLowerCase() === teacherLower ||
        (cls.subjectTeachers ?? []).some(
          (st) => st.teacher.trim().toLowerCase() === teacherLower
        )
    );
  }, [allClassrooms, userRole, activeTeacherName]);

  const allowedClassroomIds = useMemo(
    () => new Set(allowedClassrooms.map((c) => c.id)),
    [allowedClassrooms]
  );

  const canManageCurrentClassroom = allowedClassroomIds.has(classroom.id);
  const canAddAnyStudent = allowedClassrooms.length > 0;

  const otherClassrooms = useMemo(
    () => allowedClassrooms.filter((c) => c.id !== classroom.id),
    [allowedClassrooms, classroom.id]
  );

  const otherClassStudents = useMemo(() => {
    const q = attachSearch.trim().toLowerCase();
    return allStudents
      .filter((s) => s.classroomId !== classroom.id && allowedClassroomIds.has(s.classroomId))
      .filter(
        (s) =>
          !q ||
          s.fullName.toLowerCase().includes(q) ||
          s.studentCode.toLowerCase().includes(q) ||
          (classroomMap.get(s.classroomId)?.name.toLowerCase().includes(q) ?? false)
      );
  }, [allStudents, classroom.id, attachSearch, classroomMap, allowedClassroomIds]);

  const classTransfers = useMemo(
    () =>
      transfers.filter(
        (t) => t.fromClassroomId === classroom.id || t.toClassroomId === classroom.id
      ),
    [transfers, classroom.id]
  );

  const sourceStudents = scopeMode === 'all' ? allStudents : students;

  const filteredStudents = useMemo(() => {
    return sourceStudents.filter((s) => {
      const stStatus = s.status ?? 'active';
      const matchesStatus = statusFilter === 'all' || stStatus === statusFilter;
      const matchesFilter = attendanceFilter === 'all' || s.attendance === attendanceFilter;
      const q = searchQuery.trim().toLowerCase();
      const clsName = classroomMap.get(s.classroomId)?.name.toLowerCase() ?? '';
      const matchesSearch =
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        String(s.birthYear).includes(q) ||
        s.parentPhone.toLowerCase().includes(q) ||
        clsName.includes(q);
      return matchesStatus && matchesFilter && matchesSearch;
    });
  }, [sourceStudents, statusFilter, attendanceFilter, searchQuery, classroomMap]);

  const buildSnapshotForStudent = (student: Student): StudentTransferRecord['snapshot'] => {
    const cls = classroomMap.get(student.classroomId) ?? classroom;
    const studentGrades = allGrades.filter(
      (g) => g.studentId === student.id && g.classroomId === student.classroomId
    );
    const effectiveHws = getEffectiveHomeworksForStudent(student, allHomeworks);
    const perf = computeStudentPerformance(
      student,
      studentGrades,
      effectiveHws,
      cls.gradingScale ?? 'bsb-chsb'
    );
    const hwCompleted = effectiveHws.filter(
      (h) => h.submissions[student.id]?.status === 'topshirdi'
    ).length;

    return {
      percent: perf.percent,
      formattedScore: perf.formattedScore,
      levelLabel: ACADEMIC_LEVEL_META[perf.level].label,
      gradesCount: studentGrades.length,
      homeworksCompleted: hwCompleted,
      attendance: student.attendance,
    };
  };

  const openAddModal = () => {
    if (!canAddAnyStudent) return;
    setEditingStudent(null);
    setTargetClassroomId(
      canManageCurrentClassroom ? classroom.id : allowedClassrooms[0]?.id ?? classroom.id
    );
    setFullName('');
    setStudentCode(`O-${Math.floor(100 + Math.random() * 900)}`);
    setBirthYear(2011);
    setParentPhone('+998 90 ');
    setAverageGrade(4.5);
    setSeatRow(1);
    setSeatCol(1);
    setNotes('');
    setEditPreserveHistory(true);
    setEditTransferReason('');
    setModalOpen(true);
  };

  useEffect(() => {
    if (openAddNonce > 0 && canAddAnyStudent) {
      setEditingStudent(null);
      setTargetClassroomId(
        allowedClassroomIds.has(classroom.id)
          ? classroom.id
          : allowedClassrooms[0]?.id ?? classroom.id
      );
      setFullName('');
      setStudentCode(`O-${Math.floor(100 + Math.random() * 900)}`);
      setBirthYear(2011);
      setParentPhone('+998 90 ');
      setAverageGrade(4.5);
      setSeatRow(1);
      setSeatCol(1);
      setNotes('');
      setEditPreserveHistory(true);
      setEditTransferReason('');
      setModalOpen(true);
    }
  }, [openAddNonce, canAddAnyStudent, allowedClassroomIds, allowedClassrooms, classroom.id]);

  const openEditModal = (student: Student) => {
    setEditingStudent(student);
    setTargetClassroomId(student.classroomId);
    setFullName(student.fullName);
    setStudentCode(student.studentCode);
    setBirthYear(student.birthYear ?? 2011);
    setParentPhone(student.parentPhone);
    setAverageGrade(student.averageGrade);
    setSeatRow(student.seatRow);
    setSeatCol(student.seatCol);
    setNotes(student.notes);
    setEditPreserveHistory(true);
    setEditTransferReason('');
    setModalOpen(true);
  };

  const openTransferModal = (student: Student) => {
    setTransferModalStudent(student);
    setTransferDestId(otherClassrooms[0]?.id ?? '');
    setTransferDate(new Date().toISOString().slice(0, 10));
    setTransferReason('');
    setPreserveHistory(true);
  };

  const openAttachModal = () => {
    setAttachSearch('');
    setAttachSelectedIds([]);
    setAttachPreserveHistory(true);
    setAttachReason('Yangi sinfga biriktirildi');
    setAttachModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    if (!allowedClassroomIds.has(targetClassroomId)) return;

    const basePayload = {
      classroomId: editingStudent ? editingStudent.classroomId : targetClassroomId,
      fullName: fullName.trim(),
      studentCode: studentCode.trim() || 'O-001',
      birthYear: Math.max(2000, Math.min(2022, Number(birthYear) || 2011)),
      status: editingStudent?.status ?? ('active' as const),
      parentPhone: parentPhone.trim() || 'Kiritilmagan',
      attendance: editingStudent?.attendance ?? ('keldi' as AttendanceStatus),
      averageGrade: Math.max(1, Math.min(5, Number(averageGrade) || 4)),
      seatRow: Math.max(1, Math.min(6, Number(seatRow) || 1)),
      seatCol: Math.max(1, Math.min(4, Number(seatCol) || 1)),
      notes: notes.trim(),
    };

    if (editingStudent) {
      onUpdateStudent(editingStudent.id, basePayload);
      if (targetClassroomId !== editingStudent.classroomId) {
        onTransferStudent({
          studentId: editingStudent.id,
          targetClassroomId,
          preserveHistory: editPreserveHistory,
          reason: editTransferReason.trim() || 'Tahrirlash orqali sinfga o‘tkazildi',
          transferredAt: new Date().toISOString().slice(0, 10),
          snapshot: buildSnapshotForStudent(editingStudent),
        });
      }
    } else {
      onAddStudent(basePayload);
    }
    setModalOpen(false);
  };

  const handleConfirmTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferModalStudent || !transferDestId) return;
    onTransferStudent({
      studentId: transferModalStudent.id,
      targetClassroomId: transferDestId,
      preserveHistory,
      reason: transferReason.trim() || 'Sinf o‘zgartirildi',
      transferredAt: transferDate,
      snapshot: buildSnapshotForStudent(transferModalStudent),
    });
    setTransferModalStudent(null);
  };

  const handleConfirmAttachExisting = (e: React.FormEvent) => {
    e.preventDefault();
    if (attachSelectedIds.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    for (const id of attachSelectedIds) {
      const st = allStudents.find((s) => s.id === id);
      if (!st || st.classroomId === classroom.id) continue;
      onTransferStudent({
        studentId: st.id,
        targetClassroomId: classroom.id,
        preserveHistory: attachPreserveHistory,
        reason: attachReason.trim() || 'Sinfga biriktirildi',
        transferredAt: today,
        snapshot: buildSnapshotForStudent(st),
      });
    }
    setAttachModalOpen(false);
  };

  const getStudentHwStats = (student: Student) => {
    const effectiveHws = getEffectiveHomeworksForStudent(student, allHomeworks);
    if (effectiveHws.length === 0) return { done: 0, total: 0 };
    const done = effectiveHws.filter((h) => h.submissions[student.id]?.status === 'topshirdi').length;
    return { done, total: effectiveHws.length };
  };

  const handleExportCsv = () => {
    const headers = ['Kod', 'Sinf', 'Oquvchi F.I.O.', 'Parta', 'Telefon', 'Baho', 'Daraja', 'Davomat'];
    const rows = filteredStudents.map((st) => {
      const stCls = classroomMap.get(st.classroomId) ?? classroom;
      const stGrades = allGrades.filter(
        (g) => g.studentId === st.id && g.classroomId === st.classroomId
      );
      const effHws = getEffectiveHomeworksForStudent(st, allHomeworks);
      const perf = computeStudentPerformance(
        st,
        stGrades,
        effHws,
        stCls.gradingScale ?? 'bsb-chsb'
      );
      return [
        st.studentCode,
        stCls.name,
        st.fullName,
        `${st.seatRow}-qator ${st.seatCol}-ustun`,
        st.parentPhone,
        perf.formattedScore,
        ACADEMIC_LEVEL_META[perf.level].label,
        ATTENDANCE_LABELS[st.attendance].label,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      scopeMode === 'all'
        ? 'barcha-oquvchilar-jadvali.csv'
        : `${classroom.name.toLowerCase().replace(/\s+/g, '-')}-oquvchilar.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {scopeMode === 'all'
              ? 'Barcha sinflar — O‘quvchilar jadvali'
              : `${classroom.name} — O‘quvchilar jadvali va davomat`}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Jami {sourceStudents.length} nafar o‘quvchi · Parta joylashuvi, sinflararo o‘tkazish va
            tarix nazorati
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredStudents.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            CSV yuklash
          </button>

          <button
            type="button"
            onClick={() => setClassTransfersModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <History className="h-3.5 w-3.5" />
            Ko‘chishlar tarixi ({classTransfers.length})
          </button>

          {otherClassrooms.length > 0 && canManageCurrentClassroom && (
            <button
              type="button"
              onClick={openAttachModal}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Boshqa sinfdan biriktirish
            </button>
          )}

          {canAddAnyStudent && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-4 w-4" />
              O‘quvchi qo‘shish
            </button>
          )}
        </div>
      </div>

      {userRole === 'teacher' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-xs">
          <div className="flex items-center gap-2.5">
            {canManageCurrentClassroom ? (
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <Lock className="h-4 w-4 shrink-0 text-amber-700" />
            )}
            <span className="text-slate-700">
              {canManageCurrentClassroom ? (
                <>
                  <span className="font-semibold text-slate-900">{activeTeacherName}</span> —{' '}
                  {classroom.name} sinfiga o‘quvchi qo‘shish va ro‘yxatni boshqarish huquqi faol.
                </>
              ) : (
                <span className="text-amber-700">
                  Sizda {classroom.name} sinfi o‘quvchilarini o‘zgartirish ruxsati yo‘q (faqat
                  o‘zingizga biriktirilgan sinflarga qo‘sha olasiz).
                </span>
              )}
            </span>
          </div>
          {allowedClassrooms.length > 0 && (
            <span className="text-slate-500">
              Ruxsat berilgan sinflar:{' '}
              <strong className="font-medium text-slate-800">
                {allowedClassrooms.map((c) => c.name).join(', ')}
              </strong>
            </span>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setScopeMode('class')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                scopeMode === 'class'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {classroom.name} ({students.length})
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                scopeMode === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Barcha sinflar ({allStudents.length})
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(
              [
                ['active', 'Faol'],
                ['archived', 'Arxivlangan'],
                ['all', 'Barchasi'],
              ] as const
            ).map(([stKey, stLabel]) => (
              <button
                key={stKey}
                type="button"
                onClick={() => setStatusFilter(stKey)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === stKey
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {stLabel}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ism, kod, yil yoki sinf..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {(
            [
              { id: 'all', label: 'Barchasi' },
              { id: 'keldi', label: 'Keldi' },
              { id: 'kechikdi', label: 'Kechikdi' },
              { id: 'sababli', label: 'Sababli' },
              { id: 'kelmadi', label: 'Kelmadi' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setAttendanceFilter(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                attendanceFilter === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filteredStudents.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              {students.length === 0
                ? 'Bu sinfda hali o‘quvchilar ro‘yxati bo‘sh.'
                : 'Qidiruv natijasi bo‘yicha o‘quvchi topilmadi.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Yangi o‘quvchi qo‘shish yoki boshqa sinfdan biriktirish uchun yuqoridagi tugmalardan
              foydalaning.
            </p>
            {students.length === 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Birinchi o‘quvchini qo‘shish
                </button>
                {otherClassrooms.length > 0 && (
                  <button
                    type="button"
                    onClick={openAttachModal}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    Boshqa sinfdan o‘tkazish
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Kod</th>
                  {scopeMode === 'all' && <th className="px-4 py-3">Sinf</th>}
                  <th className="px-4 py-3">O‘quvchi F.I.O.</th>
                  <th className="px-4 py-3">Tug‘ilgan yil</th>
                  <th className="px-4 py-3">Ota-ona telefoni</th>
                  <th className="px-4 py-3 text-right">Baho</th>
                  <th className="px-4 py-3">O‘qish darajasi</th>
                  <th className="px-4 py-3 text-right">Uy vazifa</th>
                  <th className="px-4 py-3">Bugungi davomat</th>
                  <th className="px-4 py-3 text-right">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((student) => {
                  const hwStats = getStudentHwStats(student);
                  const currentAtt = ATTENDANCE_LABELS[student.attendance];
                  const AttIcon = currentAtt.Icon;
                  const studentCls = classroomMap.get(student.classroomId) ?? classroom;
                  const studentGrades = allGrades.filter(
                    (g) => g.studentId === student.id && g.classroomId === student.classroomId
                  );
                  const effectiveHws = getEffectiveHomeworksForStudent(student, allHomeworks);
                  const perf = computeStudentPerformance(
                    student,
                    studentGrades,
                    effectiveHws,
                    studentCls.gradingScale ?? 'bsb-chsb'
                  );
                  const levelMeta = ACADEMIC_LEVEL_META[perf.level];
                  const LevelIcon = LEVEL_ICONS[perf.level];
                  const transferCount = transfers.filter((t) => t.studentId === student.id).length;
                  const isArchived = student.status === 'archived';
                  const canManageRow = allowedClassroomIds.has(student.classroomId);

                  return (
                    <tr key={student.id} className={`hover:bg-slate-50/80 ${isArchived ? 'bg-slate-50/50' : ''}`}>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500">
                        {student.studentCode}
                      </td>
                      {scopeMode === 'all' && (
                        <td className="px-4 py-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                          {studentCls.name}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {student.fullName}
                          {isArchived && (
                            <span className="ml-1.5 text-xs font-normal text-amber-700">
                              (Arxivlangan)
                            </span>
                          )}
                        </div>
                        <div className="max-w-xs truncate text-xs text-slate-500">
                          {transferCount > 0 && (
                            <span className="text-blue-700">
                              {transferCount} marta ko‘chirilgan
                              {student.notes ? ' · ' : ''}
                            </span>
                          )}
                          {student.notes}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">
                        {student.birthYear ?? 2011} · {student.seatRow}-q/{student.seatCol}-u
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">
                        {student.parentPhone}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-medium tabular-nums text-slate-900 whitespace-nowrap">
                        {perf.formattedScore}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${levelMeta.textColor} whitespace-nowrap`}
                        >
                          <LevelIcon className="h-3.5 w-3.5" />
                          {levelMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                        {hwStats.done}/{hwStats.total}
                      </td>
                      <td className="px-4 py-3">
                        {isArchived ? (
                          <span className="text-xs text-slate-400">Tarixiy arxiv</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-medium ${currentAtt.colorClass} whitespace-nowrap`}
                            >
                              <AttIcon className="h-3.5 w-3.5" />
                              {currentAtt.label}
                            </span>
                            {canManageRow && (
                              <div className="ml-1 flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-0.5">
                                {(['keldi', 'kechikdi', 'sababli', 'kelmadi'] as AttendanceStatus[]).map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => onSetAttendance(student.id, st)}
                                    title={ATTENDANCE_LABELS[st].label}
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
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setHistoryStudent(student)}
                            title="O‘quvchi tarixi"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label="O‘quvchi tarixi"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                          {canManageRow && !isArchived && otherClassrooms.length > 0 && (
                            <button
                              type="button"
                              onClick={() => openTransferModal(student)}
                              title="Boshqa sinfga o‘tkazish"
                              className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                              aria-label="Boshqa sinfga o‘tkazish"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canManageRow && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(student)}
                                title="Tahrirlash"
                                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                aria-label="Tahrirlash"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              {isArchived ? (
                                <button
                                  type="button"
                                  onClick={() => onRestoreStudent(student.id)}
                                  title="Faol ro‘yxatga tiklash"
                                  className="rounded-md p-1.5 text-emerald-700 hover:bg-emerald-50"
                                  aria-label="Tiklash"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onArchiveStudent(student.id)}
                                  title="Arxivlash (tarixiy hisobotlarda saqlanadi)"
                                  className="rounded-md p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                                  aria-label="Arxivlash"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteStudent(student.id)}
                                title="Butunlay o‘chirish"
                                className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                                aria-label="O‘chirish"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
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

      {/* Add / Edit Student Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingStudent ? 'O‘quvchini tahrirlash' : 'Yangi o‘quvchi qo‘shish'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Biriktirilgan sinf xonasi
                </label>
                <select
                  value={targetClassroomId}
                  onChange={(e) => setTargetClassroomId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  {allowedClassrooms.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({cls.roomNumber})
                    </option>
                  ))}
                </select>
              </div>

              {editingStudent && targetClassroomId !== editingStudent.classroomId && (
                <div className="space-y-2.5 rounded-lg border border-blue-200 bg-blue-50/50 p-3.5 text-xs">
                  <p className="font-medium text-blue-900">
                    Sinf o‘zgarishi aniqlandi: {classroomMap.get(editingStudent.classroomId)?.name}{' '}
                    → {classroomMap.get(targetClassroomId)?.name}
                  </p>
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editPreserveHistory}
                      onChange={(e) => setEditPreserveHistory(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                    />
                    Oldingi sinfdagi baho va uy vazifasi tarixini saqlab o‘tkazish
                  </label>
                  <input
                    type="text"
                    value={editTransferReason}
                    onChange={(e) => setEditTransferReason(e.target.value)}
                    placeholder="O‘tkazish sababi (ixtiyoriy)..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    To‘liq ism-sharifi
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Masalan: Azizbek Tursunov"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    O‘quvchi kodi
                  </label>
                  <input
                    type="text"
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Tug‘ilgan yil
                  </label>
                  <input
                    type="number"
                    min={2000}
                    max={2022}
                    required
                    value={birthYear}
                    onChange={(e) => setBirthYear(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Ota-ona telefoni
                  </label>
                  <input
                    type="text"
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    placeholder="+998 90 000 00 00"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Boshlang‘ich baho (1–5)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={averageGrade}
                    onChange={(e) => setAverageGrade(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Parta qatori (1–6)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={seatRow}
                    onChange={(e) => setSeatRow(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Parta ustuni (1–4)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={seatCol}
                    onChange={(e) => setSeatCol(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Qo‘shimcha izoh
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Olimpiada, to‘garak yoki eslatmalar..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Single Student Modal */}
      {transferModalStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  O‘quvchini boshqa sinfga o‘tkazish
                </h2>
                <p className="text-xs text-slate-500">
                  {transferModalStudent.fullName} ({transferModalStudent.studentCode}) · Hozirgi sinf:{' '}
                  {classroom.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTransferModalStudent(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmTransfer} className="space-y-4 p-6">
              {(() => {
                const snap = buildSnapshotForStudent(transferModalStudent);
                return (
                  <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                    <div>
                      <span className="text-slate-500">Joriy ko‘rsatkich</span>
                      <p className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                        {snap.formattedScore}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">O‘qish darajasi</span>
                      <p className="mt-0.5 font-medium text-slate-900">{snap.levelLabel}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Qaydlar soni</span>
                      <p className="mt-0.5 font-mono tabular-nums text-slate-900">
                        {snap.gradesCount} baho · {snap.homeworksCompleted} vazifa
                      </p>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Qaysi sinfga o‘tkaziladi
                  </label>
                  <select
                    required
                    value={transferDestId}
                    onChange={(e) => setTransferDestId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    {otherClassrooms.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({cls.roomNumber})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    O‘tkazish sanasi
                  </label>
                  <input
                    type="date"
                    required
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  O‘tkazish sababi
                </label>
                <input
                  type="text"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  placeholder="Masalan: Yo‘nalish o‘zgarishi yoki ota-ona arizasi"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <label className="flex items-start gap-2.5 text-xs text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preserveHistory}
                    onChange={(e) => setPreserveHistory(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span>
                    <span className="font-semibold block">
                      Oldingi sinfdagi tarixni saqlash
                    </span>
                    <span className="mt-0.5 block text-slate-600">
                      {preserveHistory
                        ? 'O‘quvchining barcha oldingi baholari, uy vazifasi natijalari va ko‘chish qaydi yangi sinfda ham saqlanadi hamda o‘qish darajasida hisobga olinadi.'
                        : 'Ko‘chish qaydi arxivda saqlanadi, biroq yangi sinfda baholar jurnali va uy vazifasi ko‘rsatkichlari noldan boshlanadi.'}
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setTransferModalStudent(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  Sinfga o‘tkazish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attach Existing Students From Other Classrooms Modal */}
      {attachModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {classroom.name} ga boshqa sinfdan o‘quvchi biriktirish
                </h2>
                <p className="text-xs text-slate-500">
                  Tanlangan o‘quvchilar ushbu sinf ro‘yxatiga o‘tkaziladi
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAttachModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmAttachExisting}
              className="flex flex-1 flex-col space-y-4 overflow-hidden p-6"
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={attachSearch}
                  onChange={(e) => setAttachSearch(e.target.value)}
                  placeholder="O‘quvchi ismi, kodi yoki sinfi..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
                {otherClassStudents.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-500">
                    Boshqa sinflarda mos o‘quvchilar topilmadi.
                  </div>
                ) : (
                  otherClassStudents.map((st) => {
                    const checked = attachSelectedIds.includes(st.id);
                    const fromCls = classroomMap.get(st.classroomId);
                    return (
                      <label
                        key={st.id}
                        className="flex items-center justify-between px-4 py-2.5 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setAttachSelectedIds((prev) =>
                                prev.includes(st.id)
                                  ? prev.filter((id) => id !== st.id)
                                  : [...prev, st.id]
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-700"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">{st.fullName}</p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {st.studentCode} · Hozir: {fromCls?.name ?? st.classroomId}
                            </p>
                          </div>
                        </div>
                        {checked && <UserCheck className="h-4 w-4 text-blue-700 shrink-0" />}
                      </label>
                    );
                  })
                )}
              </div>

              <div className="space-y-2.5 border-t border-slate-200 pt-3">
                <input
                  type="text"
                  value={attachReason}
                  onChange={(e) => setAttachReason(e.target.value)}
                  placeholder="Biriktirish sababi..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attachPreserveHistory}
                    onChange={(e) => setAttachPreserveHistory(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                  />
                  Oldingi sinfdagi baholar va uy vazifasi tarixini saqlab qolish
                </label>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  Tanlandi: {attachSelectedIds.length} nafar
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAttachModalOpen(false)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Bekor qilish
                  </button>
                  <button
                    type="submit"
                    disabled={attachSelectedIds.length === 0}
                    className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-40"
                  >
                    Biriktirish
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Individual Student History Modal */}
      {historyStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {historyStudent.fullName} — O‘quvchi tarixi
                </h2>
                <p className="text-xs text-slate-500">
                  Kod: <span className="font-mono">{historyStudent.studentCode}</span> · Joriy sinf:{' '}
                  {classroomMap.get(historyStudent.classroomId)?.name ?? classroom.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryStudent(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {(() => {
                const studentTransfers = transfers.filter((t) => t.studentId === historyStudent.id);
                const studentAllGrades = allGrades.filter((g) => g.studentId === historyStudent.id);
                const studentAllHomeworks = allHomeworks.filter((hw) =>
                  Boolean(hw.submissions[historyStudent.id])
                );

                return (
                  <>
                    <section className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-slate-700">
                        Sinflararo o‘tish tarixi ({studentTransfers.length})
                      </h3>
                      {studentTransfers.length === 0 ? (
                        <p className="rounded-lg border border-slate-200 bg-slate-50/50 px-4 py-3 text-xs text-slate-500">
                          Ushbu o‘quvchi hali boshqa sinflarga ko‘chirilmagan.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                          {studentTransfers.map((tr) => (
                            <div key={tr.id} className="space-y-1 px-4 py-3 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-medium text-slate-900">
                                  <span>{tr.fromClassroomName}</span>
                                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                                  <span>{tr.toClassroomName}</span>
                                </div>
                                <span className="font-mono tabular-nums text-slate-500">
                                  {tr.transferredAt}
                                </span>
                              </div>
                              <p className="text-slate-600">
                                Sabab: {tr.reason} ·{' '}
                                <span
                                  className={
                                    tr.preserveHistory ? 'text-emerald-700 font-medium' : 'text-slate-500'
                                  }
                                >
                                  {tr.preserveHistory
                                    ? 'Tarix yangi sinfga saqlab o‘tkazilgan'
                                    : 'Yangi sinfdan toza boshlangan'}
                                </span>
                              </p>
                              <p className="font-mono text-[11px] tabular-nums text-slate-500">
                                O‘tishdagi natija: {tr.snapshot.formattedScore} ({tr.snapshot.levelLabel}) ·{' '}
                                {tr.snapshot.gradesCount} baho · {tr.snapshot.homeworksCompleted} vazifa
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-slate-700">
                        Baholar tarixi ({studentAllGrades.length})
                      </h3>
                      {studentAllGrades.length === 0 ? (
                        <p className="rounded-lg border border-slate-200 bg-slate-50/50 px-4 py-3 text-xs text-slate-500">
                          Hozircha baho qaydlari mavjud emas.
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-slate-200">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                                <th className="px-3 py-2">Sana</th>
                                <th className="px-3 py-2">Sinf</th>
                                <th className="px-3 py-2">Fan</th>
                                <th className="px-3 py-2">Turi</th>
                                <th className="px-3 py-2 text-right">Baho</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {studentAllGrades.map((g) => (
                                <tr key={g.id}>
                                  <td className="px-3 py-2 font-mono tabular-nums text-slate-500">
                                    {g.date}
                                  </td>
                                  <td className="px-3 py-2 text-slate-600">
                                    {g.originClassroomName ??
                                      classroomMap.get(g.classroomId)?.name ??
                                      g.classroomId}
                                  </td>
                                  <td className="px-3 py-2 font-medium text-slate-900">
                                    {g.subject}
                                  </td>
                                  <td className="px-3 py-2 text-slate-600">
                                    {ASSESSMENT_TYPE_LABELS[g.assessmentType]}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                                    {g.score}/{g.maxScore}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>

                    <section className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-slate-700">
                        Uy vazifalari tarixi ({studentAllHomeworks.length})
                      </h3>
                      {studentAllHomeworks.length === 0 ? (
                        <p className="rounded-lg border border-slate-200 bg-slate-50/50 px-4 py-3 text-xs text-slate-500">
                          Uy vazifalari bo‘yicha qaydlar topilmadi.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                          {studentAllHomeworks.map((hw) => {
                            const sub = hw.submissions[historyStudent.id];
                            const hwCls = classroomMap.get(hw.classroomId)?.name ?? hw.classroomId;
                            return (
                              <div
                                key={hw.id}
                                className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-900">{hw.title}</p>
                                  <p className="text-slate-500">
                                    {hwCls} · {hw.subject} · Muddat:{' '}
                                    <span className="font-mono tabular-nums">{hw.dueDate}</span>
                                  </p>
                                </div>
                                <div className="shrink-0 text-right font-mono tabular-nums">
                                  <span className="font-medium text-slate-900">
                                    {typeof sub?.score === 'number'
                                      ? `${sub.score}/${hw.maxScore}`
                                      : sub?.status}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </>
                );
              })()}
            </div>

            <div className="flex justify-end border-t border-slate-200 px-6 py-3">
              <button
                type="button"
                onClick={() => setHistoryStudent(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Yopish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Classroom Transfers Log Modal */}
      {classTransfersModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {classroom.name} — O‘quvchilar ko‘chishi tarixi
                </h2>
                <p className="text-xs text-slate-500">
                  Sinfga kelgan va boshqa sinflarga o‘tkazilgan o‘quvchilar qaydlari
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClassTransfersModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {classTransfers.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Ushbu sinf bo‘yicha hali ko‘chishlar tarixi qayd etilmagan.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {classTransfers.map((tr) => {
                    const isIncoming = tr.toClassroomId === classroom.id;
                    return (
                      <div key={tr.id} className="space-y-1 px-4 py-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-medium text-slate-900">
                            {tr.studentName}{' '}
                            <span className="font-mono text-slate-500">({tr.studentCode})</span>
                          </div>
                          <span className="font-mono tabular-nums text-slate-500">
                            {tr.transferredAt}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-slate-600">
                          <span className={isIncoming ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                            {isIncoming ? 'Kelgan' : 'Ketgan'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {tr.fromClassroomName} → {tr.toClassroomName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {tr.preserveHistory ? 'Tarix saqlangan' : 'Tarix saqlanmagan'}
                          </span>
                        </div>
                        <p className="text-slate-500">
                          Sabab: {tr.reason} · Natija: {tr.snapshot.formattedScore} (
                          {tr.snapshot.levelLabel})
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-200 px-6 py-3">
              <button
                type="button"
                onClick={() => setClassTransfersModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Yopish
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
