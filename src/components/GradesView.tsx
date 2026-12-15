import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarDays,
  CheckCircle2,
  ListChecks,
  Lock,
  MinusCircle,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import {
  AcademicLevel,
  AssessmentType,
  Classroom,
  GradeRecord,
  GradingScale,
  Homework,
  Student,
  UserRole,
} from '../types';
import {
  ACADEMIC_LEVEL_META,
  ASSESSMENT_TYPE_LABELS,
  ASSESSMENT_TYPE_META,
  compareGradesRealOrder,
  computeBsbChsbBreakdown,
  computeDetailedQuarterBsbChsb,
  computeStudentPerformance,
  computeSubjectAnnualSummary,
  formatScoreInScale,
  getEffectiveHomeworksForStudent,
  getEmaktabGrade5Colors,
  GRADING_SCALE_META,
  normalizeAssessmentType,
  validateBsbChsbSequence,
} from '../utils/grading';

interface GradesViewProps {
  classroom: Classroom;
  allClassrooms?: Classroom[];
  students: Student[];
  grades: GradeRecord[];
  homeworks: Homework[];
  allHomeworks: Homework[];
  userRole: UserRole;
  activeTeacherName: string;
  availableTeachers: string[];
  canSwitchRole?: boolean;
  restrictedStudentId?: string;
  onSelectClassroom?: (classroomId: string) => void;
  onChangeSession: (role: UserRole, teacherName?: string) => void;
  onChangeGradingScale: (scale: GradingScale) => void;
  onAddGrade: (data: Omit<GradeRecord, 'id'>) => void;
  onUpdateGrade: (id: string, patch: Partial<Omit<GradeRecord, 'id'>>) => void;
  onDeleteGrade: (id: string) => void;
}

const LEVEL_ICONS: Record<AcademicLevel, React.ComponentType<{ className?: string }>> = {
  alochi: Award,
  yaxshi: CheckCircle2,
  qoniqarli: MinusCircle,
  'yordam-kerak': AlertTriangle,
};

const FB_SCORE_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export function GradesView({
  classroom,
  allClassrooms,
  students,
  grades,
  allHomeworks,
  userRole,
  activeTeacherName,
  availableTeachers,
  canSwitchRole = false,
  restrictedStudentId,
  onSelectClassroom,
  onChangeSession,
  onChangeGradingScale,
  onAddGrade,
  onUpdateGrade,
  onDeleteGrade,
}: GradesViewProps) {
  const activeScale: GradingScale = classroom.gradingScale ?? 'bsb-chsb';
  const subjectTeachers = classroom.subjectTeachers ?? [];

  const [viewMode, setViewMode] = useState<'gradebook' | 'emaktab' | 'tabel' | 'summary'>(
    userRole === 'student' || userRole === 'parent' ? 'emaktab' : 'gradebook'
  );
  const effectiveViewMode =
    (userRole === 'student' || userRole === 'parent') && viewMode === 'gradebook'
      ? 'emaktab'
      : viewMode;
  const [emaktabSubject, setEmaktabSubject] = useState<string>('');
  const [emaktabQuarter, setEmaktabQuarter] = useState<1 | 2 | 3 | 4>(2);
  const [gradebookDate, setGradebookDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [gradebookType, setGradebookType] = useState<AssessmentType>('fb');
  const [gradebookBsbNumber, setGradebookBsbNumber] = useState<number>(1);
  const [gradebookMaxScore, setGradebookMaxScore] = useState<number>(10);
  const [gradebookDrafts, setGradebookDrafts] = useState<Record<string, string>>({});
  const [gradebookError, setGradebookError] = useState<string>('');
  const [levelFilter, setLevelFilter] = useState<'all' | AcademicLevel>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | AssessmentType>('all');
  const [quarterFilter, setQuarterFilter] = useState<'all' | 1 | 2 | 3 | 4>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Single grade modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGrade, setEditingGrade] = useState<GradeRecord | null>(null);
  const [studentId, setStudentId] = useState('');
  const [subject, setSubject] = useState('');
  const [assessmentType, setAssessmentType] = useState<AssessmentType>('fb');
  const [quarter, setQuarter] = useState<1 | 2 | 3 | 4>(2);
  const [bsbNumber, setBsbNumber] = useState<number>(1);
  const [score, setScore] = useState<number>(8);
  const [maxScore, setMaxScore] = useState<number>(10);
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [comment, setComment] = useState('');
  const [permissionError, setPermissionError] = useState('');

  // Batch grade modal state
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchSubject, setBatchSubject] = useState('');
  const [batchType, setBatchType] = useState<AssessmentType>('fb');
  const [batchQuarter, setBatchQuarter] = useState<1 | 2 | 3 | 4>(2);
  const [batchBsbNumber, setBatchBsbNumber] = useState<number>(1);
  const [batchMaxScore, setBatchMaxScore] = useState<number>(10);
  const [batchDate, setBatchDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [batchScores, setBatchScores] = useState<Record<string, string>>({});
  const [batchComments, setBatchComments] = useState<Record<string, string>>({});
  const [batchError, setBatchError] = useState('');

  useEscapeKey(modalOpen, () => setModalOpen(false));
  useEscapeKey(batchModalOpen, () => setBatchModalOpen(false));

  const subjectOwnerMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of subjectTeachers) {
      map.set(st.subject.trim().toLowerCase(), st.teacher);
    }
    return map;
  }, [subjectTeachers]);

  const teacherOwnedSubjects = useMemo(() => {
    if (userRole === 'admin') {
      return subjectTeachers.map((st) => st.subject);
    }
    if (userRole === 'teacher') {
      const target = activeTeacherName.trim().toLowerCase();
      return subjectTeachers
        .filter((st) => st.teacher.trim().toLowerCase() === target)
        .map((st) => st.subject);
    }
    return [];
  }, [userRole, activeTeacherName, subjectTeachers]);

  const teacherAssignedClassrooms = useMemo(() => {
    if (userRole !== 'teacher' || !allClassrooms) return [];
    const target = activeTeacherName.trim().toLowerCase();
    return allClassrooms
      .map((cls) => ({
        classroom: cls,
        subjects: (cls.subjectTeachers ?? [])
          .filter((st) => st.teacher.trim().toLowerCase() === target)
          .map((st) => st.subject),
      }))
      .filter((entry) => entry.subjects.length > 0);
  }, [userRole, allClassrooms, activeTeacherName]);

  const canManageSubject = (subjectName: string): boolean => {
    if (userRole === 'parent' || userRole === 'student') return false;
    if (userRole === 'admin') return true;
    const owner = subjectOwnerMap.get(subjectName.trim().toLowerCase());
    if (!owner) return false;
    return owner.trim().toLowerCase() === activeTeacherName.trim().toLowerCase();
  };

  const canAddAnyGrade =
    userRole === 'admin' || (userRole === 'teacher' && teacherOwnedSubjects.length > 0);

  const activeStudents = useMemo(
    () =>
      students.filter((s) => {
        if (s.status === 'archived') return false;
        if (restrictedStudentId && s.id !== restrictedStudentId) return false;
        return true;
      }),
    [students, restrictedStudentId]
  );

  const studentPerformances = useMemo(() => {
    return activeStudents.map((student) => {
      const studentGrades = grades.filter((g) => g.studentId === student.id);
      const effectiveHws = getEffectiveHomeworksForStudent(student, allHomeworks);
      const perf = computeStudentPerformance(student, studentGrades, effectiveHws, activeScale);
      return { student, perf };
    });
  }, [activeStudents, grades, allHomeworks, activeScale]);

  const levelCounts = useMemo(() => {
    const counts: Record<AcademicLevel, number> = {
      alochi: 0,
      yaxshi: 0,
      qoniqarli: 0,
      'yordam-kerak': 0,
    };
    for (const item of studentPerformances) {
      counts[item.perf.level] += 1;
    }
    return counts;
  }, [studentPerformances]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentPerformances.filter(({ student, perf }) => {
      const matchesLevel = levelFilter === 'all' || perf.level === levelFilter;
      const matchesQuery =
        !q ||
        student.fullName.toLowerCase().includes(q) ||
        student.studentCode.toLowerCase().includes(q);
      return matchesLevel && matchesQuery;
    });
  }, [studentPerformances, levelFilter, searchQuery]);

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const st of subjectTeachers) set.add(st.subject);
    for (const g of grades) {
      if (restrictedStudentId && g.studentId !== restrictedStudentId) continue;
      set.add(g.subject);
    }
    return Array.from(set);
  }, [subjectTeachers, grades, restrictedStudentId]);

  const activeEmaktabSubject = useMemo(() => {
    if (emaktabSubject && subjects.includes(emaktabSubject)) {
      return emaktabSubject;
    }
    if (userRole === 'teacher' && teacherOwnedSubjects.length > 0) {
      return teacherOwnedSubjects[0];
    }
    return subjects[0] ?? '';
  }, [emaktabSubject, subjects, userRole, teacherOwnedSubjects]);

  const gradebookSubjectGrades = useMemo(() => {
    if (!activeEmaktabSubject) return [];
    const subLower = activeEmaktabSubject.trim().toLowerCase();
    return grades.filter(
      (g) =>
        g.subject.trim().toLowerCase() === subLower &&
        (g.quarter ?? 2) === emaktabQuarter
    );
  }, [grades, activeEmaktabSubject, emaktabQuarter]);

  const gradebookRecordedDates = useMemo(() => {
    const set = new Set<string>();
    for (const g of gradebookSubjectGrades) {
      if (g.date) set.add(g.date);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [gradebookSubjectGrades]);

  const gradebookHistoryDates = useMemo(() => {
    return gradebookRecordedDates.filter((d) => d !== gradebookDate).slice(-6);
  }, [gradebookRecordedDates, gradebookDate]);

  const findGradeOnDate = (
    stuId: string,
    targetDate: string,
    targetType: AssessmentType,
    targetBsbNum: number
  ): GradeRecord | undefined => {
    return gradebookSubjectGrades.find((g) => {
      if (g.studentId !== stuId || g.date !== targetDate) return false;
      const norm = normalizeAssessmentType(g.assessmentType);
      if (norm !== targetType) return false;
      if (targetType === 'bsb' && (g.bsbNumber ?? 1) !== targetBsbNum) return false;
      return true;
    });
  };

  const handleGradebookTypeChange = (nextType: AssessmentType) => {
    setGradebookType(nextType);
    setGradebookError('');
    setGradebookDrafts({});
    if (nextType === 'fb') setGradebookMaxScore(10);
    else if (nextType === 'bsb') setGradebookMaxScore(50);
    else setGradebookMaxScore(40);
  };

  const handleInlineGradeSave = (stuId: string, numericScore: number) => {
    setGradebookError('');
    if (!activeEmaktabSubject) return;
    if (!canManageSubject(activeEmaktabSubject)) {
      const owner = subjectOwnerMap.get(activeEmaktabSubject.trim().toLowerCase());
      setGradebookError(
        owner
          ? `Ruxsat rad etildi: "${activeEmaktabSubject}" fanini faqat ${owner} baholashi mumkin.`
          : `Ruxsat rad etildi: "${activeEmaktabSubject}" fani sizga biriktirilmagan.`
      );
      return;
    }

    const effectiveMax = gradebookType === 'fb' ? 10 : Math.max(1, Number(gradebookMaxScore) || 50);
    const minAllowed = gradebookType === 'fb' ? 1 : 0;
    if (Number.isNaN(numericScore) || numericScore < minAllowed || numericScore > effectiveMax) {
      setGradebookError(
        gradebookType === 'fb'
          ? 'Kunlik baho (FB) 1 dan 10 ballgacha bo‘lishi shart.'
          : `Ball 0 dan ${effectiveMax} gacha bo‘lishi shart.`
      );
      return;
    }

    const cleanDate = gradebookDate || new Date().toISOString().slice(0, 10);
    const existing = findGradeOnDate(stuId, cleanDate, gradebookType, gradebookBsbNumber);
    const matchedAssign = subjectTeachers.find(
      (st) => st.subject.trim().toLowerCase() === activeEmaktabSubject.trim().toLowerCase()
    );

    const payload: Omit<GradeRecord, 'id'> = {
      classroomId: classroom.id,
      studentId: stuId,
      subject: activeEmaktabSubject.trim(),
      subjectId: matchedAssign?.subjectId,
      teacherId: matchedAssign?.teacherId,
      assessmentType: gradebookType,
      quarter: emaktabQuarter,
      bsbNumber: gradebookType === 'bsb' ? gradebookBsbNumber : undefined,
      score: numericScore,
      maxScore: effectiveMax,
      date: cleanDate,
    };

    const seqErr = validateBsbChsbSequence(payload, grades, existing?.id);
    if (seqErr) {
      setGradebookError(seqErr);
      return;
    }

    if (existing) {
      onUpdateGrade(existing.id, payload);
    } else {
      onAddGrade(payload);
    }
  };

  const scopedGrades = useMemo(() => {
    if (!restrictedStudentId) return grades;
    return grades.filter((g) => g.studentId === restrictedStudentId);
  }, [grades, restrictedStudentId]);

  const gradeSubjects = useMemo(() => {
    return Array.from(new Set(scopedGrades.map((g) => g.subject)));
  }, [scopedGrades]);

  const filteredGrades = useMemo(() => {
    return scopedGrades
      .filter((g) => {
        if (subjectFilter !== 'all' && g.subject !== subjectFilter) return false;
        if (typeFilter !== 'all' && normalizeAssessmentType(g.assessmentType) !== typeFilter) {
          return false;
        }
        if (quarterFilter !== 'all' && (g.quarter ?? 2) !== quarterFilter) return false;
        return true;
      })
      .sort(compareGradesRealOrder);
  }, [scopedGrades, subjectFilter, typeFilter, quarterFilter]);

  const getStudentSubjectAverage = (stuId: string, subName: string) => {
    const stuGrades = grades.filter((g) => g.studentId === stuId);
    const matching = stuGrades.filter(
      (g) => g.subject.trim().toLowerCase() === subName.trim().toLowerCase() && g.maxScore > 0
    );
    if (matching.length === 0) return null;
    const bsb = computeBsbChsbBreakdown(stuGrades, [], stuId, subName);
    return {
      percent: bsb.percent,
      formatted: formatScoreInScale(bsb.percent, activeScale),
      count: matching.length,
      grade5: bsb.grade5,
    };
  };

  const applySingleTypeDefaults = (nextType: AssessmentType) => {
    setAssessmentType(nextType);
    setPermissionError('');
    if (nextType === 'fb') {
      setMaxScore(10);
      setScore(8);
    } else if (nextType === 'bsb') {
      setMaxScore(50);
      setScore(42);
    } else {
      setMaxScore(40);
      setScore(34);
    }
  };

  const applyBatchTypeDefaults = (nextType: AssessmentType) => {
    setBatchType(nextType);
    setBatchError('');
    setBatchScores({});
    if (nextType === 'fb') {
      setBatchMaxScore(10);
    } else if (nextType === 'bsb') {
      setBatchMaxScore(50);
    } else {
      setBatchMaxScore(40);
    }
  };

  const openAddModal = (
    presetStudentId?: string,
    presetSubject?: string,
    presetType: AssessmentType = 'fb',
    presetQuarter: 1 | 2 | 3 | 4 = 2,
    presetBsbNumber = 1
  ) => {
    if (!canAddAnyGrade) return;
    const defaultSubject =
      presetSubject && canManageSubject(presetSubject)
        ? presetSubject
        : userRole === 'teacher'
          ? (teacherOwnedSubjects[0] ?? '')
          : (presetSubject ?? subjectTeachers[0]?.subject ?? '');

    setEditingGrade(null);
    setStudentId(presetStudentId ?? activeStudents[0]?.id ?? '');
    setSubject(defaultSubject);
    setQuarter(presetQuarter);
    setBsbNumber(presetBsbNumber);
    applySingleTypeDefaults(presetType);
    setDate(new Date().toISOString().slice(0, 10));
    setComment('');
    setPermissionError('');
    setModalOpen(true);
  };

  const openEditModal = (record: GradeRecord) => {
    if (!canManageSubject(record.subject)) return;
    const normType = normalizeAssessmentType(record.assessmentType);
    setEditingGrade(record);
    setStudentId(record.studentId);
    setSubject(record.subject);
    setAssessmentType(normType);
    setQuarter(record.quarter ?? 2);
    setBsbNumber(record.bsbNumber ?? 1);
    setScore(record.score);
    setMaxScore(normType === 'fb' ? Math.min(10, Math.max(1, record.maxScore || 10)) : record.maxScore);
    setDate(record.date);
    setComment(record.comment ?? '');
    setPermissionError('');
    setModalOpen(true);
  };

  const singleMinScore = assessmentType === 'fb' ? 1 : 0;
  const singleMaxScore = assessmentType === 'fb' ? 10 : Math.max(1, Number(maxScore) || 50);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !subject.trim()) return;

    if (!canManageSubject(subject)) {
      const owner = subjectOwnerMap.get(subject.trim().toLowerCase());
      setPermissionError(
        owner
          ? `Ruxsat rad etildi: "${subject.trim()}" fanini baholash huquqi faqat tegishli o‘qituvchi (${owner}) ga berilgan.`
          : `Ruxsat rad etildi: "${subject.trim()}" fani sizga biriktirilmagan.`
      );
      return;
    }

    const numericScore = Number(score);
    const numericMax = assessmentType === 'fb' ? 10 : Number(maxScore) || singleMaxScore;

    if (assessmentType === 'fb') {
      if (Number.isNaN(numericScore) || numericScore < 1 || numericScore > 10) {
        setPermissionError(
          'Kunlik baholash (FB) mezoni bo‘yicha ball 1 dan 10 gacha bo‘lishi shart.'
        );
        return;
      }
    } else if (
      Number.isNaN(numericScore) ||
      numericScore < 0 ||
      numericScore > numericMax
    ) {
      setPermissionError(
        `Baholash diapazoni buzildi: ball 0 dan ${numericMax} gacha bo‘lishi shart.`
      );
      return;
    }

    const matchedAssign = subjectTeachers.find(
      (st) => st.subject.trim().toLowerCase() === subject.trim().toLowerCase()
    );

    const payload: Omit<GradeRecord, 'id'> = {
      classroomId: classroom.id,
      studentId,
      subject: subject.trim(),
      subjectId: matchedAssign?.subjectId,
      teacherId: matchedAssign?.teacherId,
      assessmentType,
      quarter,
      bsbNumber: assessmentType === 'bsb' ? bsbNumber : undefined,
      score: numericScore,
      maxScore: numericMax,
      date: date || new Date().toISOString().slice(0, 10),
      comment: comment.trim() || undefined,
    };

    const sequenceError = validateBsbChsbSequence(payload, grades, editingGrade?.id);
    if (sequenceError) {
      setPermissionError(sequenceError);
      return;
    }

    if (editingGrade) {
      onUpdateGrade(editingGrade.id, payload);
    } else {
      onAddGrade(payload);
    }
    setModalOpen(false);
  };

  const openBatchModal = (presetType: AssessmentType = 'fb') => {
    if (!canAddAnyGrade) return;
    const defaultSub =
      userRole === 'teacher'
        ? (teacherOwnedSubjects[0] ?? '')
        : (subjectTeachers[0]?.subject ?? '');
    setBatchSubject(defaultSub);
    setBatchQuarter(2);
    setBatchBsbNumber(1);
    applyBatchTypeDefaults(presetType);
    setBatchDate(new Date().toISOString().slice(0, 10));
    setBatchComments({});
    setBatchError('');
    setBatchModalOpen(true);
  };

  const batchMinScore = batchType === 'fb' ? 1 : 0;
  const effectiveBatchMax = batchType === 'fb' ? 10 : Math.max(1, Number(batchMaxScore) || 50);

  const handleSaveBatch = (e: React.FormEvent) => {
    e.preventDefault();
    setBatchError('');
    const cleanSubject = batchSubject.trim();
    if (!cleanSubject) {
      setBatchError('Iltimos, fan nomini tanlang.');
      return;
    }
    if (!canManageSubject(cleanSubject)) {
      const owner = subjectOwnerMap.get(cleanSubject.toLowerCase());
      setBatchError(
        owner
          ? `Ruxsat rad etildi: "${cleanSubject}" fanini faqat ${owner} baholashi mumkin.`
          : `Ruxsat rad etildi: "${cleanSubject}" fani sizga biriktirilmagan.`
      );
      return;
    }

    const entries: { studentId: string; numericScore: number; comment?: string }[] = [];
    for (const st of activeStudents) {
      const raw = (batchScores[st.id] ?? '').trim();
      if (!raw) continue;
      const num = Number(raw);
      if (Number.isNaN(num) || num < batchMinScore || num > effectiveBatchMax) {
        setBatchError(
          batchType === 'fb'
            ? `${st.fullName} uchun kunlik baho (${raw}) 1–10 oralig‘ida bo‘lishi kerak.`
            : `${st.fullName} uchun kiritilgan ball (${raw}) 0–${effectiveBatchMax} oralig‘ida bo‘lishi kerak.`
        );
        return;
      }
      entries.push({
        studentId: st.id,
        numericScore: num,
        comment: (batchComments[st.id] ?? '').trim() || undefined,
      });
    }

    if (entries.length === 0) {
      setBatchError('Kamida bitta o‘quvchi uchun baho kiriting.');
      return;
    }

    const matchedAssign = subjectTeachers.find(
      (st) => st.subject.trim().toLowerCase() === cleanSubject.toLowerCase()
    );

    const resolvedBatchDate = batchDate || new Date().toISOString().slice(0, 10);
    for (const entry of entries) {
      const seqError = validateBsbChsbSequence(
        {
          studentId: entry.studentId,
          subject: cleanSubject,
          assessmentType: batchType,
          quarter: batchQuarter,
          bsbNumber: batchType === 'bsb' ? batchBsbNumber : undefined,
          date: resolvedBatchDate,
        },
        grades
      );
      if (seqError) {
        const studentName =
          activeStudents.find((s) => s.id === entry.studentId)?.fullName ?? 'O‘quvchi';
        setBatchError(`${studentName}: ${seqError}`);
        return;
      }
    }

    for (const entry of entries) {
      onAddGrade({
        classroomId: classroom.id,
        studentId: entry.studentId,
        subject: cleanSubject,
        subjectId: matchedAssign?.subjectId,
        teacherId: matchedAssign?.teacherId,
        assessmentType: batchType,
        quarter: batchQuarter,
        bsbNumber: batchType === 'bsb' ? batchBsbNumber : undefined,
        score: entry.numericScore,
        maxScore: effectiveBatchMax,
        date: resolvedBatchDate,
        comment: entry.comment,
      });
    }
    setBatchModalOpen(false);
  };

  const studentNameMap = useMemo(() => {
    const map = new Map<string, Student>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const formatRecordTypeLabel = (record: GradeRecord) => {
    const t = normalizeAssessmentType(record.assessmentType);
    const q = record.quarter ?? 2;
    if (t === 'bsb') {
      return `${record.bsbNumber ?? 1}-BSB · ${q}-chorak`;
    }
    if (t === 'chsb') {
      return `CHSB · ${q}-chorak`;
    }
    return `Kunlik (FB 1–10) · ${q}-chorak`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {classroom.name} — O‘zbekiston eMaktab (BSB / CHSB) baholash jurnali
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Faol mezon: {GRADING_SCALE_META[activeScale].description}
          </p>
        </div>

        {(userRole === 'admin' || userRole === 'teacher') && (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['bsb-chsb', '5-ballik', '100-ballik', 'harfli'] as GradingScale[]).map((scale) => (
                <button
                  key={scale}
                  type="button"
                  onClick={() => onChangeGradingScale(scale)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeScale === scale
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {GRADING_SCALE_META[scale].shortLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={activeStudents.length === 0 || !canAddAnyGrade}
              onClick={() => openBatchModal('fb')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-4 w-4" />
              Kunlik baholash (1–10)
            </button>

            <button
              type="button"
              disabled={activeStudents.length === 0 || !canAddAnyGrade}
              onClick={() => openBatchModal('bsb')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <ListChecks className="h-4 w-4" />
              BSB / CHSB jurnali
            </button>

            <button
              type="button"
              disabled={activeStudents.length === 0 || !canAddAnyGrade}
              onClick={() => openAddModal()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Baho qo‘shish
            </button>
          </div>
        )}
      </div>

      {/* eMaktab MMTV Criterion Quick Guide */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
            <span>1. Kunlik FB</span>
            <span className="font-mono tabular-nums text-blue-700">1–10 ball · 10%</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Dars faolligi va uy vazifasi uchun kunlik 1–10 ball qo‘yiladi.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
            <span>2. BSB (1-BSB, 2-BSB)</span>
            <span className="font-mono tabular-nums text-blue-700">50 ball · 50%</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Boblar yakunida CHSBdan oldin o‘tkaziladi (25 yoki 50 ball).
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
            <span>3. CHSB (Choraklik)</span>
            <span className="font-mono tabular-nums text-blue-700">40 ball · 40%</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Chorak oxirida o‘tkaziladi; BSBdan keyin 40 ballik mezon bilan baholanadi.
          </p>
        </div>
        <div className="rounded-lg border border-blue-200 bg-blue-50/50 px-3.5 py-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
            <span>eMaktab 5-ballik shkala</span>
            <span className="font-mono tabular-nums text-blue-800">100 ball</span>
          </div>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-700">
            86–100 → 5 · 66–85 → 4 · 30–65 → 3 · 0–29 → 2
          </p>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ...(userRole === 'admin' || userRole === 'teacher'
                ? [{ key: 'gradebook' as const, label: 'Baho qo‘yish (Sana va ismlar)' }]
                : []),
              { key: 'emaktab' as const, label: 'eMaktab Fan Jurnali' },
              { key: 'tabel' as const, label: 'Choraklik va Yillik Tabel' },
              { key: 'summary' as const, label: 'Umumiy reyting va tarix' },
            ] satisfies { key: 'gradebook' | 'emaktab' | 'tabel' | 'summary'; label: string }[]
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setViewMode(tab.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                effectiveViewMode === tab.key
                  ? 'bg-white text-blue-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {(effectiveViewMode === 'gradebook' || effectiveViewMode === 'emaktab' || effectiveViewMode === 'tabel') && (
          <div className="flex flex-wrap items-center gap-2">
            {allClassrooms && onSelectClassroom && (userRole === 'admin' || teacherAssignedClassrooms.length > 0) && (
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-medium text-slate-500">Sinf:</label>
                <select
                  value={classroom.id}
                  onChange={(e) => onSelectClassroom(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {(userRole === 'admin'
                    ? allClassrooms
                    : teacherAssignedClassrooms.map((e) => e.classroom)
                  ).map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {subjects.length > 0 && (
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-medium text-slate-500">Fan:</label>
                <select
                  value={activeEmaktabSubject}
                  onChange={(e) => setEmaktabSubject(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(effectiveViewMode === 'gradebook' || effectiveViewMode === 'emaktab') && (
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {([1, 2, 3, 4] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setEmaktabQuarter(q)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      emaktabQuarter === q
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {q}-chorak
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Teacher Permission & Access Control Bar */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <div>
              <span className="font-semibold text-slate-900">
                Baholash ruxsati nazorati:
              </span>{' '}
              {userRole === 'admin' && (
                <span className="text-slate-600">
                  Administrator sifatida barcha fanlar bo‘yicha baholash ruxsati faol.
                </span>
              )}
              {userRole === 'teacher' && (
                <span className="text-slate-600">
                  <span className="font-medium text-slate-900">{activeTeacherName}</span> — faqat
                  o‘ziga biriktirilgan fanlar (
                  {teacherOwnedSubjects.length > 0
                    ? teacherOwnedSubjects.join(', ')
                    : 'ushbu sinfda fan biriktirilmagan'}
                  ) bo‘yicha baho kiritishi va tahrirlashi mumkin.
                </span>
              )}
              {(userRole === 'parent' || userRole === 'student') && (
                <span className="text-amber-700">
                  {userRole === 'student' ? 'O‘quvchi' : 'Ota-ona'} rejimida faqat o‘z natijalaringizni
                  ko‘rishingiz mumkin; tahrirlash va boshqa o‘quvchilar ma’lumoti yopiq.
                </span>
              )}
            </div>
          </div>

          {canSwitchRole && (
            <div className="flex items-center gap-2 shrink-0">
              <label className="text-xs text-slate-500 whitespace-nowrap">Tekshirish roli:</label>
              <select
                value={userRole === 'teacher' ? `teacher:${activeTeacherName}` : userRole}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'admin') onChangeSession('admin');
                  else if (val === 'parent') onChangeSession('parent');
                  else if (val === 'student') onChangeSession('student');
                  else if (val.startsWith('teacher:')) {
                    onChangeSession('teacher', val.slice('teacher:'.length));
                  }
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="admin">Administrator (To‘liq ruxsat)</option>
                {availableTeachers.map((t) => (
                  <option key={t} value={`teacher:${t}`}>
                    O‘qituvchi: {t}
                  </option>
                ))}
                <option value="student">O‘quvchi (Faqat ko‘rish)</option>
                <option value="parent">Ota-ona (Faqat ko‘rish)</option>
              </select>
            </div>
          )}
        </div>

        {userRole === 'teacher' && teacherAssignedClassrooms.length > 0 && onSelectClassroom && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-xs">
            <span className="font-medium text-slate-500">Siz dars beradigan sinflar:</span>
            {teacherAssignedClassrooms.map((entry) => {
              const isCurrent = entry.classroom.id === classroom.id;
              return (
                <button
                  key={entry.classroom.id}
                  type="button"
                  onClick={() => onSelectClassroom(entry.classroom.id)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {entry.classroom.name} ({entry.subjects.join(', ')})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Distribution Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(['alochi', 'yaxshi', 'qoniqarli', 'yordam-kerak'] as AcademicLevel[]).map((lvl) => {
          const meta = ACADEMIC_LEVEL_META[lvl];
          const Icon = LEVEL_ICONS[lvl];
          const isSelected = levelFilter === lvl;
          return (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevelFilter(isSelected ? 'all' : lvl)}
              className={`rounded-xl border p-5 text-left transition-colors ${
                isSelected
                  ? 'border-blue-600 bg-blue-50/40'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-medium">
                <span className={meta.textColor}>{meta.label}</span>
                <Icon className={`h-4 w-4 ${meta.textColor}`} />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {levelCounts[lvl]}
                </span>
                <span className="text-xs text-slate-500">nafar o‘quvchi</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">{meta.shortDesc}</p>
            </button>
          );
        })}
      </div>

      {effectiveViewMode === 'gradebook' && (userRole === 'admin' || userRole === 'teacher') && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50/70 p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-2.5">
                <CalendarDays className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {classroom.name} · {activeEmaktabSubject || 'Fan'} — Sana va ismlar bo‘yicha baho qo‘yish
                  </h2>
                  <p className="text-xs text-slate-500">
                    Sanani tanlang va o‘quvchilar ro‘yxatida bevosita baho qo‘ying; oldingi sanalardagi baholar ham jadvalda ko‘rinadi
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="gradebook-date-input" className="text-xs font-medium text-slate-600">
                    Sana:
                  </label>
                  <input
                    id="gradebook-date-input"
                    type="date"
                    value={gradebookDate}
                    onChange={(e) => {
                      setGradebookDate(e.target.value);
                      setGradebookError('');
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <select
                  value={gradebookType}
                  onChange={(e) => handleGradebookTypeChange(e.target.value as AssessmentType)}
                  aria-label="Baholash turi"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="fb">Kunlik FB (1–10 ball)</option>
                  <option value="bsb">BSB (Bob summativ)</option>
                  <option value="chsb">CHSB (Choraklik)</option>
                </select>

                {gradebookType === 'bsb' && (
                  <>
                    <select
                      value={gradebookBsbNumber}
                      onChange={(e) => setGradebookBsbNumber(Number(e.target.value))}
                      aria-label="BSB raqami"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value={1}>1-BSB</option>
                      <option value={2}>2-BSB</option>
                      <option value={3}>3-BSB</option>
                    </select>
                    <select
                      value={gradebookMaxScore}
                      onChange={(e) => setGradebookMaxScore(Number(e.target.value))}
                      aria-label="Maksimal ball"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value={50}>/50 ball</option>
                      <option value={25}>/25 ball</option>
                    </select>
                  </>
                )}

                {gradebookType === 'chsb' && (
                  <div className="flex items-center gap-1 text-xs">
                    <span className="text-slate-500">Max:</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={gradebookMaxScore}
                      onChange={(e) => setGradebookMaxScore(Number(e.target.value))}
                      className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>

            {gradebookRecordedDates.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-medium text-slate-500 mr-1">Baho qo‘yilgan sanalar:</span>
                {gradebookRecordedDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setGradebookDate(d)}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                      gradebookDate === d
                        ? 'border-blue-700 bg-blue-700 text-white font-semibold'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                    }`}
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setGradebookDate(new Date().toISOString().slice(0, 10))}
                  className="rounded-md border border-dashed border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-blue-400 hover:text-blue-700"
                >
                  Bugun
                </button>
              </div>
            )}
          </div>

          {gradebookError && (
            <div className="mx-5 mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {gradebookError}
            </div>
          )}

          {!activeEmaktabSubject || filteredStudents.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              Baho qo‘yish uchun sinfda fan va faol o‘quvchilar mavjud bo‘lishi kerak.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                    <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 whitespace-nowrap">
                      № · O‘quvchi F.I.O.
                    </th>
                    <th className="bg-blue-50/70 px-4 py-3 whitespace-nowrap text-blue-900">
                      <span className="font-mono font-semibold">{gradebookDate}</span> · Baho qo‘yish
                    </th>
                    {gradebookHistoryDates.map((d) => (
                      <th key={d} className="px-3 py-3 text-center font-mono whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setGradebookDate(d)}
                          className="hover:text-blue-700 hover:underline"
                          title="Shu sanaga o‘tish"
                        >
                          {d.slice(5)}
                        </button>
                      </th>
                    ))}
                    <th className="px-4 py-3 text-center whitespace-nowrap">Chorak baho</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map(({ student }, idx) => {
                    const allowed = canManageSubject(activeEmaktabSubject);
                    const existingToday = findGradeOnDate(
                      student.id,
                      gradebookDate,
                      gradebookType,
                      gradebookBsbNumber
                    );
                    const stuGrades = grades.filter((g) => g.studentId === student.id);
                    const effHws = getEffectiveHomeworksForStudent(student, allHomeworks);
                    const detail = computeDetailedQuarterBsbChsb(
                      stuGrades,
                      effHws,
                      student.id,
                      activeEmaktabSubject,
                      emaktabQuarter
                    );
                    const gradeColors = getEmaktabGrade5Colors(detail.breakdown.grade5);
                    const draftVal =
                      gradebookDrafts[student.id] ??
                      (existingToday ? String(existingToday.score) : '');
                    const maxBall = gradebookType === 'fb' ? 10 : Math.max(1, Number(gradebookMaxScore) || 50);

                    return (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="sticky left-0 z-10 bg-white px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {idx + 1}.
                            </span>
                            <div>
                              <div className="font-semibold text-slate-900">{student.fullName}</div>
                              <div className="font-mono text-[10px] text-slate-400">
                                {student.studentCode}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="bg-blue-50/20 px-4 py-3">
                          {!allowed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <Lock className="h-3 w-3" />
                              Faqat biriktirilgan fan o‘qituvchisi
                            </span>
                          ) : gradebookType === 'fb' ? (
                            <div className="flex items-center gap-1">
                              {FB_SCORE_OPTIONS.map((num) => {
                                const isSelected = existingToday?.score === num;
                                return (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() => handleInlineGradeSave(student.id, num)}
                                    className={`h-7 w-7 rounded-md border font-mono text-xs font-semibold tabular-nums transition-colors ${
                                      isSelected
                                        ? 'border-blue-700 bg-blue-700 text-white shadow-sm'
                                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700'
                                    }`}
                                  >
                                    {num}
                                  </button>
                                );
                              })}
                              {existingToday && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteGrade(existingToday.id)}
                                  title="Shu sanadagi bahoni o‘chirish"
                                  className="ml-1 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={maxBall}
                                step="0.5"
                                value={draftVal}
                                onChange={(e) =>
                                  setGradebookDrafts((prev) => ({
                                    ...prev,
                                    [student.id]: e.target.value,
                                  }))
                                }
                                placeholder={`0–${maxBall}`}
                                className="w-20 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const n = Number(draftVal);
                                  if (!draftVal.trim()) return;
                                  handleInlineGradeSave(student.id, n);
                                }}
                                className="rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                              >
                                {existingToday ? 'Yangilash' : 'Saqlash'}
                              </button>
                              {existingToday && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteGrade(existingToday.id)}
                                  title="O‘chirish"
                                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {gradebookHistoryDates.map((d) => {
                          const dayRecords = gradebookSubjectGrades.filter(
                            (g) => g.studentId === student.id && g.date === d
                          );
                          return (
                            <td key={d} className="px-3 py-3 text-center font-mono tabular-nums whitespace-nowrap">
                              {dayRecords.length === 0 ? (
                                <span className="text-slate-300">—</span>
                              ) : (
                                <div className="inline-flex flex-wrap justify-center gap-1">
                                  {dayRecords.map((rec) => {
                                    const t = normalizeAssessmentType(rec.assessmentType);
                                    return (
                                      <button
                                        key={rec.id}
                                        type="button"
                                        disabled={!allowed}
                                        onClick={() => allowed && openEditModal(rec)}
                                        title={`${rec.date} · ${ASSESSMENT_TYPE_LABELS[t]}${rec.comment ? ` · ${rec.comment}` : ''}`}
                                        className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                                          t === 'fb'
                                            ? 'border-slate-200 bg-slate-50 text-slate-800'
                                            : 'border-blue-200 bg-blue-50 text-blue-800'
                                        } ${allowed ? 'hover:border-blue-400' : 'cursor-default'}`}
                                      >
                                        {t === 'fb' ? rec.score : `${rec.score}/${rec.maxScore}`}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </td>
                          );
                        })}

                        <td className="px-4 py-3 text-center">
                          {detail.breakdown.possibleBall > 0 ? (
                            <span
                              className={`inline-flex min-w-[2.25rem] items-center justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${gradeColors}`}
                            >
                              {detail.breakdown.grade5}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {effectiveViewMode === 'emaktab' && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {activeEmaktabSubject || 'Fan'} · {emaktabQuarter}-chorak — eMaktab Elektron Jurnali
              </h2>
              <p className="text-xs text-slate-500">
                Tartib: Kunlik FB (1–10) → 1-BSB → 2-BSB → CHSB → Jami (100 ball) → Chorak bahosi (5/4/3/2)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {(() => {
                const owner = subjectOwnerMap.get(activeEmaktabSubject.trim().toLowerCase());
                return owner ? <span>O‘qituvchi: <strong className="text-slate-800">{owner}</strong></span> : null;
              })()}
              <span className="font-mono tabular-nums">
                · {filteredStudents.length} nafar o‘quvchi
              </span>
            </div>
          </div>

          {!activeEmaktabSubject || filteredStudents.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              Jurnalni ko‘rish uchun fan va faol o‘quvchilar mavjud bo‘lishi kerak.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                    <th className="sticky left-0 bg-slate-50 px-4 py-3 whitespace-nowrap">O‘quvchi F.I.O.</th>
                    <th className="px-3 py-3 whitespace-nowrap">Kunlik FB (1–10)</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">FB (/10)</th>
                    <th className="px-3 py-3 text-center whitespace-nowrap">1-BSB</th>
                    <th className="px-3 py-3 text-center whitespace-nowrap">2-BSB</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">BSB (/50)</th>
                    <th className="px-3 py-3 text-center whitespace-nowrap">CHSB (/40)</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">Jami (/100)</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">Chorak baho</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map(({ student }) => {
                    const stuGrades = grades.filter((g) => g.studentId === student.id);
                    const effHws = getEffectiveHomeworksForStudent(student, allHomeworks);
                    const detail = computeDetailedQuarterBsbChsb(
                      stuGrades,
                      effHws,
                      student.id,
                      activeEmaktabSubject,
                      emaktabQuarter
                    );
                    const allowed = canManageSubject(activeEmaktabSubject);
                    const b = detail.breakdown;
                    const gradeColors = getEmaktabGrade5Colors(b.grade5);

                    return (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="sticky left-0 bg-white px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                          <div>{student.fullName}</div>
                          <div className="font-mono text-[10px] text-slate-400">{student.studentCode}</div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            {detail.fbRecords.map((fb) => (
                              <button
                                key={fb.id}
                                type="button"
                                disabled={!allowed}
                                onClick={() => allowed && openEditModal(fb)}
                                title={`${fb.date}${fb.comment ? ` · ${fb.comment}` : ''}`}
                                className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                  fb.score >= 9
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : fb.score >= 7
                                      ? 'border-blue-200 bg-blue-50 text-blue-800'
                                      : fb.score >= 4
                                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                                        : 'border-red-200 bg-red-50 text-red-800'
                                } ${allowed ? 'hover:opacity-80' : 'cursor-default'}`}
                              >
                                {fb.score}
                              </button>
                            ))}
                            {allowed && (
                              <button
                                type="button"
                                onClick={() =>
                                  openAddModal(student.id, activeEmaktabSubject, 'fb', emaktabQuarter)
                                }
                                title="Kunlik FB baho qo‘shish"
                                className="rounded border border-dashed border-slate-300 px-1.5 py-0.5 font-mono text-[11px] text-slate-500 hover:border-blue-500 hover:text-blue-700"
                              >
                                +
                              </button>
                            )}
                            {detail.fbRecords.length === 0 && !allowed && (
                              <span className="text-slate-300">—</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {b.fbScore !== null ? `${b.fbScore}` : '—'}
                        </td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums whitespace-nowrap">
                          {detail.bsb1 ? (
                            <button
                              type="button"
                              disabled={!allowed}
                              onClick={() => allowed && openEditModal(detail.bsb1!)}
                              title={detail.bsb1.date}
                              className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-800 hover:border-blue-400"
                            >
                              {detail.bsb1.score}/{detail.bsb1.maxScore}
                            </button>
                          ) : allowed ? (
                            <button
                              type="button"
                              onClick={() =>
                                openAddModal(student.id, activeEmaktabSubject, 'bsb', emaktabQuarter, 1)
                              }
                              className="rounded border border-dashed border-slate-300 px-2 py-0.5 text-slate-400 hover:border-blue-500 hover:text-blue-700"
                            >
                              + 1-BSB
                            </button>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums whitespace-nowrap">
                          {detail.bsb2 ? (
                            <button
                              type="button"
                              disabled={!allowed}
                              onClick={() => allowed && openEditModal(detail.bsb2!)}
                              title={detail.bsb2.date}
                              className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-800 hover:border-blue-400"
                            >
                              {detail.bsb2.score}/{detail.bsb2.maxScore}
                            </button>
                          ) : allowed ? (
                            <button
                              type="button"
                              onClick={() =>
                                openAddModal(student.id, activeEmaktabSubject, 'bsb', emaktabQuarter, 2)
                              }
                              className="rounded border border-dashed border-slate-300 px-2 py-0.5 text-slate-400 hover:border-blue-500 hover:text-blue-700"
                            >
                              + 2-BSB
                            </button>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {b.bsbScore !== null ? `${b.bsbScore}` : '—'}
                        </td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums whitespace-nowrap">
                          {detail.chsbRecord ? (
                            <button
                              type="button"
                              disabled={!allowed}
                              onClick={() => allowed && openEditModal(detail.chsbRecord!)}
                              title={detail.chsbRecord.date}
                              className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-semibold text-blue-900 hover:border-blue-500"
                            >
                              {detail.chsbRecord.score}/{detail.chsbRecord.maxScore}
                            </button>
                          ) : allowed ? (
                            <button
                              type="button"
                              onClick={() =>
                                openAddModal(student.id, activeEmaktabSubject, 'chsb', emaktabQuarter)
                              }
                              className="rounded border border-dashed border-slate-300 px-2 py-0.5 text-slate-400 hover:border-blue-500 hover:text-blue-700"
                            >
                              + CHSB
                            </button>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {b.possibleBall > 0
                            ? b.possibleBall === 100
                              ? `${b.earnedBall} / 100`
                              : `${b.percent}% (${b.earnedBall}/${b.possibleBall})`
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {b.possibleBall > 0 ? (
                            <span
                              className={`inline-flex min-w-[2.25rem] items-center justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${gradeColors}`}
                            >
                              {b.grade5}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {effectiveViewMode === 'tabel' && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {activeEmaktabSubject || 'Fan'} — eMaktab Choraklik va Yillik Tabel (1–4 chorak)
              </h2>
              <p className="text-xs text-slate-500">
                Har bir chorak 100 ballik eMaktab mezoni (86+→5, 66–85→4, 30–65→3, 0–29→2) asosida hisoblanadi
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {filteredStudents.length} nafar o‘quvchi
            </span>
          </div>

          {!activeEmaktabSubject || filteredStudents.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              Tabel ma’lumotlari topilmadi.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                    <th className="sticky left-0 bg-slate-50 px-4 py-3 whitespace-nowrap">O‘quvchi F.I.O.</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">1-chorak</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">2-chorak</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">3-chorak</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">4-chorak</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">Yillik baho</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map(({ student }) => {
                    const stuGrades = grades.filter((g) => g.studentId === student.id);
                    const effHws = getEffectiveHomeworksForStudent(student, allHomeworks);
                    const summary = computeSubjectAnnualSummary(
                      stuGrades,
                      effHws,
                      student.id,
                      activeEmaktabSubject
                    );
                    return (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="sticky left-0 bg-white px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                          <div>{student.fullName}</div>
                          <div className="font-mono text-[10px] text-slate-400">{student.studentCode}</div>
                        </td>
                        {([1, 2, 3, 4] as const).map((qNum) => {
                          const qData = summary.quarters[qNum];
                          const has = qData.hasAnyRecord && qData.breakdown.possibleBall > 0;
                          return (
                            <td key={qNum} className="px-4 py-3 text-center font-mono tabular-nums">
                              {has ? (
                                <div className="inline-flex flex-col items-center gap-0.5">
                                  <span
                                    className={`inline-flex min-w-[2rem] items-center justify-center rounded border px-2 py-0.5 text-xs font-bold ${getEmaktabGrade5Colors(
                                      qData.breakdown.grade5
                                    )}`}
                                  >
                                    {qData.breakdown.grade5}
                                  </span>
                                  <span className="text-[10px] text-slate-500">
                                    {qData.breakdown.percent}%
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-4 py-3 text-center font-mono tabular-nums">
                          {summary.annualGrade5 ? (
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span
                                className={`inline-flex min-w-[2.25rem] items-center justify-center rounded-md border px-2.5 py-0.5 text-xs font-bold ${getEmaktabGrade5Colors(
                                  summary.annualGrade5
                                )}`}
                              >
                                {summary.annualGrade5}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                {summary.annualPercent}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {effectiveViewMode === 'summary' && (
        <>
      {/* Per-Subject Student Average Matrix */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              O‘quvchilarning fanlar bo‘yicha BSB / CHSB o‘zlashtirishi
            </h2>
            <p className="text-xs text-slate-500">
              Har bir fan kesimida FB (10%) + BSB (50%) + CHSB (40%) bo‘yicha natija · Katakka bosib baho qo‘shing
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {subjects.length} ta fan · {activeStudents.length} nafar o‘quvchi
          </span>
        </div>

        {activeStudents.length === 0 || subjects.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            Fanlar kesimidagi baholarni ko‘rish uchun avval o‘quvchi va baholar qo‘shing.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                  <th className="sticky left-0 bg-slate-50 px-4 py-3">O‘quvchi F.I.O.</th>
                  {subjects.map((sub) => {
                    const owner = subjectOwnerMap.get(sub.trim().toLowerCase());
                    const allowed = canManageSubject(sub);
                    return (
                      <th key={sub} className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1 text-slate-700">
                          {!allowed && <Lock className="h-3 w-3 text-slate-400" />}
                          <span>{sub}</span>
                        </div>
                        {owner && (
                          <div className="text-[10px] font-normal text-slate-400">{owner}</div>
                        )}
                      </th>
                    );
                  })}
                  <th className="px-4 py-3 text-right text-slate-700 whitespace-nowrap">
                    Umumiy natija
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map(({ student, perf }) => (
                  <tr key={student.id} className="hover:bg-slate-50/70">
                    <td className="sticky left-0 bg-white px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      {student.fullName}
                    </td>
                    {subjects.map((sub) => {
                      const avg = getStudentSubjectAverage(student.id, sub);
                      const allowed = canManageSubject(sub);
                      return (
                        <td key={sub} className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {allowed ? (
                            <button
                              type="button"
                              onClick={() => openAddModal(student.id, sub, 'fb')}
                              title={`${student.fullName} — ${sub} faniga baho qo‘shish`}
                              className="rounded px-1.5 py-0.5 text-slate-800 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap"
                            >
                              {avg ? (
                                <span>
                                  {avg.formatted}{' '}
                                  <span className="text-[10px] text-slate-400">({avg.count})</span>
                                </span>
                              ) : (
                                <span className="text-slate-300">+</span>
                              )}
                            </button>
                          ) : (
                            <span className="text-slate-500 whitespace-nowrap">
                              {avg ? (
                                <span>
                                  {avg.formatted}{' '}
                                  <span className="text-[10px] text-slate-400">({avg.count})</span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {perf.formattedScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* BSB/CHSB Student Ranking Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              O‘quvchilarning BSB / CHSB reytingi
            </h2>
            <p className="text-xs text-slate-500">
              Kunlik FB (1–10 ball · 10%) + BSB (50%) + CHSB (40%) asosida choraklik yakun hisoblanadi
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="O‘quvchini qidirish..."
                className="rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            {levelFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setLevelFilter('all')}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
              >
                Filtrni tozalash
              </button>
            )}
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            Tanlangan mezon bo‘yicha o‘quvchilar topilmadi.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Kod</th>
                  <th className="px-4 py-3">O‘quvchi F.I.O.</th>
                  <th className="px-4 py-3 text-right">Kunlik FB (/10)</th>
                  <th className="px-4 py-3 text-right">BSB (/50)</th>
                  <th className="px-4 py-3 text-right">CHSB (/40)</th>
                  <th className="px-4 py-3">Choraklik yakun</th>
                  <th className="px-4 py-3 text-right">Mezon ko‘rsatkichi</th>
                  <th className="px-4 py-3">Baho (5/4/3/2)</th>
                  <th className="px-4 py-3 text-right">Amal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map(({ student, perf }) => {
                  const meta = ACADEMIC_LEVEL_META[perf.level];
                  const LevelIcon = LEVEL_ICONS[perf.level];
                  return (
                    <tr key={student.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500">
                        {student.studentCode}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {student.fullName}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                        {perf.bsb.fbScore !== null ? `${perf.bsb.fbScore} / 10` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                        {perf.bsb.bsbScore !== null ? `${perf.bsb.bsbScore} / 50` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                        {perf.bsb.chsbScore !== null ? `${perf.bsb.chsbScore} / 40` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                perf.level === 'alochi'
                                  ? 'bg-emerald-600'
                                  : perf.level === 'yaxshi'
                                    ? 'bg-blue-600'
                                    : perf.level === 'qoniqarli'
                                      ? 'bg-amber-500'
                                      : 'bg-red-600'
                              }`}
                              style={{ width: `${perf.percent}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-slate-800">
                            {perf.percent}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {perf.formattedScore}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textColor} whitespace-nowrap`}
                        >
                          <LevelIcon className="h-3.5 w-3.5" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={!canAddAnyGrade}
                          onClick={() => openAddModal(student.id, undefined, 'fb')}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                        >
                          <Plus className="h-3 w-3" />
                          Baho
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Journal Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Baholar jurnali</h2>
              <p className="text-xs text-slate-500">
                Haqiqiy tartib: Kunlik FB (1–10) → 1-BSB → 2-BSB → CHSB
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { key: 'all', label: 'Barcha turlar' },
                    { key: 'fb', label: 'Kunlik (1–10)' },
                    { key: 'bsb', label: 'BSB' },
                    { key: 'chsb', label: 'CHSB' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTypeFilter(item.key)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      typeFilter === item.key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <select
                value={quarterFilter === 'all' ? 'all' : String(quarterFilter)}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuarterFilter(val === 'all' ? 'all' : (Number(val) as 1 | 2 | 3 | 4));
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="all">Barcha choraklar</option>
                <option value="1">1-chorak</option>
                <option value="2">2-chorak</option>
                <option value="3">3-chorak</option>
                <option value="4">4-chorak</option>
              </select>
            </div>
          </div>

          {gradeSubjects.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
              <button
                type="button"
                onClick={() => setSubjectFilter('all')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  subjectFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Barcha fanlar
              </button>
              {gradeSubjects.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSubjectFilter(sub)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    subjectFilter === sub
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredGrades.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm text-slate-600">
              Tanlangan mezon bo‘yicha baholar topilmadi.
            </p>
            {students.length > 0 && canAddAnyGrade && (
              <button
                type="button"
                onClick={() => openAddModal()}
                className="mt-3 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Yangi baho qo‘shish
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Sana</th>
                  <th className="px-4 py-3">O‘quvchi</th>
                  <th className="px-4 py-3">Fan va o‘qituvchi</th>
                  <th className="px-4 py-3">BSB / CHSB turi</th>
                  <th className="px-4 py-3 text-right">Ball</th>
                  <th className="px-4 py-3 text-right">Ekvivalent</th>
                  <th className="px-4 py-3">Izoh</th>
                  <th className="px-4 py-3 text-right">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredGrades.map((record) => {
                  const st = studentNameMap.get(record.studentId);
                  const pct =
                    record.maxScore > 0 ? Math.round((record.score / record.maxScore) * 100) : 0;
                  const owner = subjectOwnerMap.get(record.subject.trim().toLowerCase());
                  const allowed = canManageSubject(record.subject);

                  return (
                    <tr key={record.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                        {record.date}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {st?.fullName ?? 'O‘quvchi'}
                        {st?.status === 'archived' && (
                          <span className="ml-1.5 text-[11px] font-normal text-amber-700">
                            (Arxiv)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div>{record.subject}</div>
                        <div className="text-[11px] text-slate-500">
                          {owner ? `O‘qituvchi: ${owner}` : 'O‘qituvchi biriktirilmagan'}
                          {record.originClassroomName &&
                            record.originClassroomName !== classroom.name &&
                            ` · Oldingi sinf: ${record.originClassroomName}`}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {formatRecordTypeLabel(record)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {record.score} / {record.maxScore}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {formatScoreInScale(pct, activeScale)}
                      </td>
                      <td className="px-4 py-3 max-w-xs truncate text-xs text-slate-500">
                        {record.comment ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {allowed ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(record)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              aria-label="Tahrirlash"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteGrade(record.id)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              aria-label="O‘chirish"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span
                            title={
                              owner
                                ? `Faqat tegishli o‘qituvchi (${owner}) tahrirlashi mumkin`
                                : 'Ruxsat yo‘q'
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 whitespace-nowrap"
                          >
                            <Lock className="h-3 w-3" />
                            Yopiq
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}

      {/* Single Grade Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {editingGrade ? 'Bahoni tahrirlash' : 'Yangi baho qo‘shish'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {ASSESSMENT_TYPE_META[assessmentType].description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-6">
              {permissionError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {permissionError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  O‘quvchi
                </label>
                <select
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  {activeStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.studentCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">Fan</label>
                  {userRole === 'teacher' ? (
                    <select
                      required
                      value={subject}
                      onChange={(e) => {
                        setSubject(e.target.value);
                        setPermissionError('');
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      {teacherOwnedSubjects.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <>
                      <input
                        type="text"
                        required
                        list="grades-classroom-subjects"
                        value={subject}
                        onChange={(e) => {
                          setSubject(e.target.value);
                          setPermissionError('');
                        }}
                        placeholder="Masalan: Matematika"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                      <datalist id="grades-classroom-subjects">
                        {subjectTeachers.map((st) => (
                          <option key={st.id} value={st.subject}>
                            {st.teacher}
                          </option>
                        ))}
                      </datalist>
                    </>
                  )}
                  {(() => {
                    const matched = subjectTeachers.find(
                      (st) => st.subject.toLowerCase() === subject.trim().toLowerCase()
                    );
                    return matched ? (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Mas’ul o‘qituvchi: {matched.teacher}
                      </p>
                    ) : null;
                  })()}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Baholash turi
                  </label>
                  <select
                    value={assessmentType}
                    onChange={(e) => applySingleTypeDefaults(e.target.value as AssessmentType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="fb">Kunlik / FB (1–10 ball · 10%)</option>
                    <option value="bsb">BSB (Bob summativ · 50%)</option>
                    <option value="chsb">CHSB (Choraklik · 40%)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">Chorak</label>
                  <select
                    value={quarter}
                    onChange={(e) => setQuarter(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value={1}>1-chorak</option>
                    <option value={2}>2-chorak</option>
                    <option value={3}>3-chorak</option>
                    <option value={4}>4-chorak</option>
                  </select>
                </div>

                {assessmentType === 'bsb' ? (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      BSB tartib raqami
                    </label>
                    <select
                      value={bsbNumber}
                      onChange={(e) => setBsbNumber(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      <option value={1}>1-BSB</option>
                      <option value={2}>2-BSB</option>
                      <option value={3}>3-BSB</option>
                      <option value={4}>4-BSB</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">Sana</label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                )}
              </div>

              {assessmentType === 'fb' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Tezkor tanlash (Kunlik baholash mezoni: 1 dan 10 ballgacha)
                  </label>
                  <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                    {FB_SCORE_OPTIONS.map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => {
                          setScore(num);
                          setMaxScore(10);
                          setPermissionError('');
                        }}
                        className={`rounded-lg border py-2 font-mono text-xs font-semibold tabular-nums transition-colors ${
                          Number(score) === num
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Olingan ball ({singleMinScore}–{singleMaxScore})
                  </label>
                  <input
                    type="number"
                    step={assessmentType === 'fb' ? '1' : '0.5'}
                    min={singleMinScore}
                    max={singleMaxScore}
                    required
                    value={score}
                    onChange={(e) => {
                      setScore(Number(e.target.value));
                      setPermissionError('');
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Maksimal ball
                  </label>
                  {assessmentType === 'fb' ? (
                    <input
                      type="number"
                      value={10}
                      readOnly
                      className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm tabular-nums text-slate-600"
                    />
                  ) : assessmentType === 'bsb' ? (
                    <div className="flex gap-1.5">
                      {[50, 25].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setMaxScore(m);
                            if (score > m) setScore(m);
                          }}
                          className={`flex-1 rounded-lg border py-2 font-mono text-xs font-semibold tabular-nums ${
                            Number(maxScore) === m
                              ? 'border-blue-700 bg-blue-50 text-blue-800'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {m} ball
                        </button>
                      ))}
                    </div>
                  ) : (
                    <input
                      type="number"
                      step="1"
                      min={1}
                      max={100}
                      required
                      value={maxScore}
                      onChange={(e) => setMaxScore(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  )}
                </div>

                {assessmentType === 'bsb' ? (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">Sana</label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                ) : (
                  <div className="flex flex-col justify-end">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                      <span className="text-slate-500">Foiz: </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {singleMaxScore > 0
                          ? `${Math.round((Number(score) / singleMaxScore) * 100)}%`
                          : '0%'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">Izoh</label>
                <input
                  type="text"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="O‘qituvchi xulosasi yoki tavsiya..."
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

      {/* Batch Grade Modal */}
      {batchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {classroom.name} —{' '}
                  {batchType === 'fb'
                    ? 'Kunlik baholash (1 dan 10 ballgacha)'
                    : `${ASSESSMENT_TYPE_LABELS[batchType]} tezkor jurnali`}
                </h2>
                <p className="text-xs text-slate-500">
                  {batchType === 'fb'
                    ? 'Kunlik mezon: 1–10 ball. Bir vaqtning o‘zida butun sinfga kunlik baho qo‘ying.'
                    : `Bir vaqtning o‘zida bir nechta o‘quvchiga ball va izoh kiriting (0–${effectiveBatchMax})`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBatch} className="flex min-h-0 flex-1 flex-col">
              <div className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50/70 px-6 py-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Fan</label>
                  {userRole === 'teacher' ? (
                    <select
                      required
                      value={batchSubject}
                      onChange={(e) => {
                        setBatchSubject(e.target.value);
                        setBatchError('');
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {teacherOwnedSubjects.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      required
                      value={batchSubject}
                      onChange={(e) => {
                        setBatchSubject(e.target.value);
                        setBatchError('');
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {subjects.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Baholash turi
                  </label>
                  <select
                    value={batchType}
                    onChange={(e) => applyBatchTypeDefaults(e.target.value as AssessmentType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="fb">Kunlik / FB (1–10 ball)</option>
                    <option value="bsb">BSB (Bob summativ)</option>
                    <option value="chsb">CHSB (Choraklik)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {batchType === 'bsb'
                      ? 'BSB raqami va max ball'
                      : batchType === 'chsb'
                        ? 'Chorak va max ball'
                        : 'Chorak'}
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={batchQuarter}
                      onChange={(e) => setBatchQuarter(Number(e.target.value) as 1 | 2 | 3 | 4)}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value={1}>1-ch</option>
                      <option value={2}>2-ch</option>
                      <option value={3}>3-ch</option>
                      <option value={4}>4-ch</option>
                    </select>

                    {batchType === 'bsb' && (
                      <>
                        <select
                          value={batchBsbNumber}
                          onChange={(e) => setBatchBsbNumber(Number(e.target.value))}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                        >
                          <option value={1}>1-BSB</option>
                          <option value={2}>2-BSB</option>
                          <option value={3}>3-BSB</option>
                        </select>
                        <select
                          value={batchMaxScore}
                          onChange={(e) => setBatchMaxScore(Number(e.target.value))}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-2 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                        >
                          <option value={50}>/50</option>
                          <option value={25}>/25</option>
                        </select>
                      </>
                    )}

                    {batchType === 'chsb' && (
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={batchMaxScore}
                        onChange={(e) => setBatchMaxScore(Number(e.target.value))}
                        className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Sana</label>
                  <input
                    type="date"
                    required
                    value={batchDate}
                    onChange={(e) => setBatchDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {batchError && (
                <div className="mx-6 mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {batchError}
                </div>
              )}

              <div className="flex-1 overflow-y-auto px-6 py-4">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">O‘quvchi</th>
                      <th className="py-2 px-2 font-medium">
                        Ball ({batchMinScore}–{effectiveBatchMax})
                      </th>
                      <th className="py-2 pl-2 font-medium">Izoh (ixtiyoriy)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeStudents.map((st) => {
                      const val = batchScores[st.id] ?? '';
                      return (
                        <tr key={st.id}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900 whitespace-nowrap">
                            <div>{st.fullName}</div>
                            <div className="font-mono text-[10px] text-slate-400">
                              {st.studentCode}
                            </div>
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {batchType === 'fb' && (
                                <div className="flex flex-wrap items-center gap-1">
                                  {FB_SCORE_OPTIONS.map((num) => {
                                    const preset = String(num);
                                    return (
                                      <button
                                        key={preset}
                                        type="button"
                                        onClick={() => {
                                          setBatchScores((prev) => ({
                                            ...prev,
                                            [st.id]: prev[st.id] === preset ? '' : preset,
                                          }));
                                          setBatchError('');
                                        }}
                                        className={`h-7 w-7 rounded-md border font-mono text-xs font-semibold tabular-nums transition-colors ${
                                          val === preset
                                            ? 'border-blue-700 bg-blue-700 text-white'
                                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                        }`}
                                      >
                                        {preset}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                              <input
                                type="number"
                                step={batchType === 'fb' ? '1' : '0.5'}
                                min={batchMinScore}
                                max={effectiveBatchMax}
                                value={val}
                                onChange={(e) => {
                                  setBatchScores((prev) => ({
                                    ...prev,
                                    [st.id]: e.target.value,
                                  }));
                                  setBatchError('');
                                }}
                                placeholder="—"
                                className="w-16 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                              />
                            </div>
                          </td>
                          <td className="py-2.5 pl-2">
                            <input
                              type="text"
                              value={batchComments[st.id] ?? ''}
                              onChange={(e) =>
                                setBatchComments((prev) => ({
                                  ...prev,
                                  [st.id]: e.target.value,
                                }))
                              }
                              placeholder="Izoh..."
                              className="w-full rounded-md border border-slate-200 px-2.5 py-1 text-xs focus:border-blue-600 focus:outline-none"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
                <span className="text-xs text-slate-500">
                  Tanlangan o‘quvchilar:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {Object.values(batchScores).filter((v) => v.trim() !== '').length}
                  </span>{' '}
                  nafar
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setBatchModalOpen(false)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Bekor qilish
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                  >
                    Baholarni saqlash
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
