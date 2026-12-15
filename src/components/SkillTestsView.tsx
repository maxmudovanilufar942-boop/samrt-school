import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import {
  Classroom,
  MonthlyTestConfig,
  PracticeTest,
  PracticeTestQuestion,
  Student,
  TestAttempt,
  TestDifficulty,
  UserRole,
} from '../types';
import {
  formatMonthLabelUz,
  getCurrentMonthKey,
  getNextScheduledDate,
} from '../utils/monthlyTests';

interface SkillTestsViewProps {
  classroom: Classroom;
  classrooms: Classroom[];
  students: Student[];
  practiceTests: PracticeTest[];
  testAttempts: TestAttempt[];
  monthlyTestConfig?: MonthlyTestConfig;
  userRole: UserRole;
  activeUserName: string;
  restrictedStudentId?: string;
  onSubmitAttempt: (params: {
    testId: string;
    studentId: string;
    studentName: string;
    classroomId: string;
    answers: number[];
  }) => TestAttempt | null;
  onAddTest: (data: Omit<PracticeTest, 'id' | 'createdAt'>) => string;
  onDeleteTest: (id: string) => void;
  onUpdateMonthlyTestConfig?: (patch: Partial<MonthlyTestConfig>) => void;
  onGenerateMonthlyTests?: (opts?: {
    monthKey?: string;
  }) => Promise<{
    ok: boolean;
    monthKey: string;
    generatedCount: number;
    source: string;
    error?: string;
  }>;
  onOpenAnswers: (attemptId?: string, testId?: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const DIFFICULTY_META: Record<TestDifficulty, { label: string; badgeClass: string }> = {
  boshlangich: {
    label: 'Boshlang‘ich',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  orta: {
    label: 'O‘rta daraja',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
  },
  yuqori: {
    label: 'Yuqori daraja',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
};

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function toLocalDateTimeInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function formatEndsAtUz(isoOrStr?: string): string {
  if (!isoOrStr) return '';
  const d = new Date(isoOrStr);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}.${yyyy} ${hh}:${min}`;
}

function formatEndsAtClockUz(isoOrStr?: string): string {
  if (!isoOrStr) return '';
  const d = new Date(isoOrStr);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

function formatRemainingShortUz(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days} kun ${hours} soat`;
  if (hours > 0) return `${hours} soat ${mins} daq`;
  if (mins > 0) return `${mins} daq ${String(secs).padStart(2, '0')} son`;
  return `${secs} soniya`;
}

interface DraftQuestion {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

function createEmptyQuestion(): DraftQuestion {
  return {
    question: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    explanation: '',
  };
}

export function SkillTestsView({
  classroom,
  classrooms,
  students,
  practiceTests,
  testAttempts,
  monthlyTestConfig,
  userRole,
  activeUserName,
  restrictedStudentId,
  onSubmitAttempt,
  onAddTest,
  onDeleteTest,
  onUpdateMonthlyTestConfig,
  onGenerateMonthlyTests,
  onOpenAnswers,
}: SkillTestsViewProps) {
  const canManageTests = userRole === 'admin' || userRole === 'teacher';
  const effectiveMonthlyConfig: MonthlyTestConfig = monthlyTestConfig ?? {
    autoRefreshEnabled: true,
    lastGeneratedMonth: getCurrentMonthKey(),
    dayOfMonth: 1,
    testsPerSubjectCount: 5,
  };

  const activeStudents = useMemo(
    () => students.filter((s) => s.status !== 'archived'),
    [students]
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => {
    if (restrictedStudentId) return restrictedStudentId;
    const inClass = activeStudents.find((s) => s.classroomId === classroom.id);
    return inClass?.id ?? activeStudents[0]?.id ?? '';
  });

  useEffect(() => {
    if (restrictedStudentId) {
      setSelectedStudentId(restrictedStudentId);
      return;
    }
    if (!activeStudents.some((s) => s.id === selectedStudentId)) {
      const inClass = activeStudents.find((s) => s.classroomId === classroom.id);
      setSelectedStudentId(inClass?.id ?? activeStudents[0]?.id ?? '');
    }
  }, [restrictedStudentId, activeStudents, classroom.id, selectedStudentId]);

  const currentStudent = useMemo(
    () =>
      students.find((s) => s.id === (restrictedStudentId ?? selectedStudentId)) ??
      activeStudents[0] ??
      null,
    [students, restrictedStudentId, selectedStudentId, activeStudents]
  );

  const [subjectFilter, setSubjectFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | TestDifficulty>('all');
  const [monthFilter, setMonthFilter] = useState<'all' | string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isGeneratingMonthly, setIsGeneratingMonthly] = useState(false);
  const [monthlyNotice, setMonthlyNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  // Active test taking state (never displays correctIndex or explanation)
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeTestId, setActiveTestId] = useState<string | null>(null);
  const [activeTestTargetEndMs, setActiveTestTargetEndMs] = useState<number | null>(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const answersRef = useRef<number[]>([]);
  const submittingRef = useRef(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [lastSubmittedAttempt, setLastSubmittedAttempt] = useState<TestAttempt | null>(null);
  const [deadlineAutoSubmitted, setDeadlineAutoSubmitted] = useState(false);

  // Create test modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('Matematika');
  const [newClassroomId, setNewClassroomId] = useState<string>('all');
  const [newDifficulty, setNewDifficulty] = useState<TestDifficulty>('orta');
  const [newDuration, setNewDuration] = useState(10);
  const [newSyncDeadlineEnabled, setNewSyncDeadlineEnabled] = useState(true);
  const [newEndsAtLocal, setNewEndsAtLocal] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 30 * 60_000))
  );
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestion[]>([createEmptyQuestion()]);
  const [createError, setCreateError] = useState('');

  useEscapeKey(createModalOpen, () => setCreateModalOpen(false));

  useEffect(() => {
    const ticker = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(ticker);
  }, []);

  const visibleTests = useMemo(() => {
    return practiceTests.filter((t) => {
      if (userRole === 'student' && currentStudent) {
        if (t.classroomId !== 'all' && t.classroomId !== currentStudent.classroomId) {
          return false;
        }
      }
      if (subjectFilter !== 'all' && t.subject !== subjectFilter) return false;
      if (difficultyFilter !== 'all' && t.difficulty !== difficultyFilter) return false;
      if (monthFilter !== 'all' && (t.monthKey ?? '2026-12') !== monthFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const hay = `${t.title} ${t.subject} ${t.createdBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [practiceTests, userRole, currentStudent, subjectFilter, difficultyFilter, monthFilter, searchQuery]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of practiceTests) {
      if (t.monthKey) set.add(t.monthKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [practiceTests]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of practiceTests) {
      set.add(t.subject);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [practiceTests]);

  const handleGenerateMonthlyNow = async () => {
    if (!onGenerateMonthlyTests || isGeneratingMonthly) return;
    setIsGeneratingMonthly(true);
    setMonthlyNotice(null);
    try {
      const res = await onGenerateMonthlyTests();
      if (res.ok) {
        const sourceLabel = res.source === 'gemini' ? 'AI asosida' : 'o‘quv dasturi bazasidan';
        setMonthlyNotice({
          kind: 'success',
          text: `${formatMonthLabelUz(res.monthKey)} uchun ${res.generatedCount} ta yangi test (${sourceLabel}) qo‘shildi.`,
        });
      } else {
        setMonthlyNotice({
          kind: 'error',
          text: res.error || 'Yangi oylik testlarni shakllantirib bo‘lmadi.',
        });
      }
    } catch {
      setMonthlyNotice({
        kind: 'error',
        text: 'Yangi oylik testlarni olishda tarmoq xatoligi yuz berdi.',
      });
    } finally {
      setIsGeneratingMonthly(false);
    }
  };

  const activeTest = useMemo(
    () => practiceTests.find((t) => t.id === activeTestId) ?? null,
    [practiceTests, activeTestId]
  );

  const handleStartTest = (test: PracticeTest) => {
    const now = Date.now();
    let targetEndMs = now + Math.max(1, test.durationMinutes) * 60_000;
    if (test.endsAt) {
      const deadlineMs = new Date(test.endsAt).getTime();
      if (!Number.isNaN(deadlineMs)) {
        if (now >= deadlineMs) {
          return;
        }
        targetEndMs = deadlineMs;
      }
    }

    const initial = new Array(test.questions.length).fill(-1);
    submittingRef.current = false;
    setDeadlineAutoSubmitted(false);
    setLastSubmittedAttempt(null);
    setActiveTestId(test.id);
    setActiveTestTargetEndMs(targetEndMs);
    setCurrentQuestionIdx(0);
    setAnswers(initial);
    answersRef.current = initial;
    setSecondsLeft(Math.max(0, Math.ceil((targetEndMs - now) / 1000)));
  };

  const handleSubmitCurrentTest = (isAutoTimeout = false) => {
    if (!activeTest || submittingRef.current) return;
    submittingRef.current = true;
    const studentId = currentStudent?.id ?? 'stu-preview';
    const studentName = currentStudent?.fullName ?? activeUserName;
    const clsId = currentStudent?.classroomId ?? classroom.id;

    const created = onSubmitAttempt({
      testId: activeTest.id,
      studentId,
      studentName,
      classroomId: clsId,
      answers: answersRef.current,
    });
    setActiveTestId(null);
    setActiveTestTargetEndMs(null);
    setDeadlineAutoSubmitted(isAutoTimeout);
    if (created) {
      setLastSubmittedAttempt(created);
    }
  };

  useEffect(() => {
    if (!activeTestId || !activeTestTargetEndMs) return;
    const remainingNow = Math.max(0, Math.ceil((activeTestTargetEndMs - Date.now()) / 1000));
    setSecondsLeft(remainingNow);
    if (remainingNow <= 0) {
      handleSubmitCurrentTest(true);
      return;
    }
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((activeTestTargetEndMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
        handleSubmitCurrentTest(true);
      }
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTestId, activeTestTargetEndMs]);

  const handleSelectOption = (questionIndex: number, optionIndex: number) => {
    setAnswers((prev) => {
      const next = prev.map((val, idx) => (idx === questionIndex ? optionIndex : val));
      answersRef.current = next;
      return next;
    });
  };

  const handleOpenCreateModal = () => {
    setNewTitle('');
    setNewSubject(subjectOptions[0] ?? 'Matematika');
    setNewClassroomId('all');
    setNewDifficulty('orta');
    setNewDuration(10);
    setNewSyncDeadlineEnabled(true);
    setNewEndsAtLocal(toLocalDateTimeInputValue(new Date(Date.now() + 30 * 60_000)));
    setDraftQuestions([createEmptyQuestion()]);
    setCreateError('');
    setCreateModalOpen(true);
  };

  const handleCreateTestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSubject.trim()) {
      setCreateError('Test nomi va fanini kiriting.');
      return;
    }

    let endsAtIso: string | undefined;
    let computedDurationMinutes = Math.max(1, Math.min(120, Number(newDuration) || 10));
    if (newSyncDeadlineEnabled) {
      if (!newEndsAtLocal.trim()) {
        setCreateError('Test tugash sanasi va vaqtini belgilang.');
        return;
      }
      const parsedEnd = new Date(newEndsAtLocal);
      if (Number.isNaN(parsedEnd.getTime())) {
        setCreateError('Test tugash vaqti noto‘g‘ri formatda.');
        return;
      }
      if (parsedEnd.getTime() <= Date.now() + 30_000) {
        setCreateError('Test tugash vaqti hozirgi vaqtdan kamida 1 daqiqa keyin bo‘lishi kerak.');
        return;
      }
      endsAtIso = parsedEnd.toISOString();
      computedDurationMinutes = Math.max(
        1,
        Math.min(120, Math.round((parsedEnd.getTime() - Date.now()) / 60_000))
      );
    }

    const cleanedQuestions: PracticeTestQuestion[] = [];
    for (let i = 0; i < draftQuestions.length; i += 1) {
      const dq = draftQuestions[i];
      if (!dq.question.trim() || dq.options.some((o) => !o.trim())) {
        setCreateError(`${i + 1}-savol matni va barcha 4 ta variant to‘ldirilishi shart.`);
        return;
      }
      const correctLetter = OPTION_LETTERS[dq.correctIndex] ?? 'A';
      cleanedQuestions.push({
        id: `q-${Date.now().toString(36)}-${i + 1}`,
        question: dq.question.trim(),
        options: [
          dq.options[0].trim(),
          dq.options[1].trim(),
          dq.options[2].trim(),
          dq.options[3].trim(),
        ],
        correctIndex: dq.correctIndex,
        explanation:
          dq.explanation.trim() || `To‘g‘ri javob — ${correctLetter} varianti (${dq.options[dq.correctIndex].trim()}).`,
      });
    }

    onAddTest({
      title: newTitle.trim(),
      subject: newSubject.trim(),
      classroomId: newClassroomId,
      difficulty: newDifficulty,
      durationMinutes: computedDurationMinutes,
      createdBy: activeUserName,
      endsAt: endsAtIso,
      questions: cleanedQuestions,
    });
    setCreateModalOpen(false);
  };

  const classroomNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of classrooms) {
      map.set(c.id, c.name);
    }
    return map;
  }, [classrooms]);

  // Active test taking UI (strictly hides correct answers and explanations)
  if (activeTest) {
    const question = activeTest.questions[currentQuestionIdx];
    const answeredCount = answers.filter((a) => a >= 0).length;

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-blue-700">{activeTest.subject}</span>
              <span aria-hidden="true">·</span>
              <span>{DIFFICULTY_META[activeTest.difficulty].label}</span>
              <span aria-hidden="true">·</span>
              <span>{currentStudent?.fullName ?? activeUserName}</span>
              {activeTest.endsAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700">
                    Umumiy tugash vaqti: {formatEndsAtUz(activeTest.endsAt)}
                  </span>
                </>
              )}
            </div>
            <h1 className="mt-1 text-xl font-semibold text-slate-900">{activeTest.title}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 font-mono text-sm font-semibold tabular-nums ${
                secondsLeft <= 60
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : 'border-slate-200 bg-slate-50 text-slate-900'
              }`}
            >
              <Clock className={`h-4 w-4 ${secondsLeft <= 60 ? 'text-red-600' : 'text-blue-700'}`} />
              {formatCountdown(secondsLeft)}
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTestId(null);
                setActiveTestTargetEndMs(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Testni tark etish
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-3 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 text-xs text-slate-500">
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                Savol {currentQuestionIdx + 1} / {activeTest.questions.length}
              </span>
              <span className="font-mono tabular-nums">
                Belgilandi: {answeredCount}/{activeTest.questions.length}
              </span>
            </div>

            <div>
              <h2 className="text-base font-semibold leading-relaxed text-slate-900">
                {question.question}
              </h2>

              <div className="mt-4 space-y-2.5">
                {question.options.map((opt, idx) => {
                  const isSelected = answers[currentQuestionIdx] === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectOption(currentQuestionIdx, idx)}
                      className={`flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors ${
                        isSelected
                          ? 'border-blue-700 bg-blue-50 text-slate-900 font-medium'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border font-mono text-xs font-semibold ${
                          isSelected
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-300 bg-slate-50 text-slate-600'
                        }`}
                      >
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="flex-1">{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentQuestionIdx === 0}
                  onClick={() => setCurrentQuestionIdx((i) => Math.max(0, i - 1))}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Oldingi savol
                </button>
                <button
                  type="button"
                  disabled={currentQuestionIdx >= activeTest.questions.length - 1}
                  onClick={() =>
                    setCurrentQuestionIdx((i) =>
                      Math.min(activeTest.questions.length - 1, i + 1)
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Keyingi savol
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleSubmitCurrentTest(false)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                Testni yakunlash va yuborish
              </button>
            </div>
          </div>

          <aside className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Savollar xaritasi</h3>
            <div className="grid grid-cols-5 gap-2">
              {activeTest.questions.map((q, idx) => {
                const isCurrent = idx === currentQuestionIdx;
                const isAnswered = answers[idx] >= 0;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentQuestionIdx(idx)}
                    className={`rounded-md border py-2 font-mono text-xs font-semibold tabular-nums transition-colors ${
                      isCurrent
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : isAnswered
                          ? 'border-blue-300 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              To‘g‘ri javoblar va batafsil yechimlar test topshirilgandan so‘ng alohida{' '}
              <strong className="font-medium text-slate-700">“Test javoblari”</strong> bo‘limida
              ko‘rsatiladi.
            </p>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Mahoratni oshirish testlari
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Fanlar bo‘yicha mustaqil mashq testlari · To‘g‘ri javoblar va izohlar alohida{' '}
            <span className="font-medium text-slate-700">Test javoblari</span> bo‘limida
            saqlanadi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenAnswers()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <KeyRound className="h-4 w-4 text-blue-700" />
            Javoblar bo‘limiga o‘tish
          </button>

          {canManageTests && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Yangi test yaratish
            </button>
          )}
        </div>
      </div>

      {/* Monthly auto-refresh schedule & manual trigger */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg border border-blue-200 bg-blue-50 p-2 text-blue-700">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Har 1 oyda avtomatik yangi testlar
                </h2>
                <span
                  className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                    effectiveMonthlyConfig.autoRefreshEnabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-100 text-slate-600'
                  }`}
                >
                  {effectiveMonthlyConfig.autoRefreshEnabled
                    ? `Faol · Har oyning ${effectiveMonthlyConfig.dayOfMonth}-sanasida`
                    : 'Avtomatik yangilanish o‘chirilgan'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                So‘nggi oylik to‘plam:{' '}
                <strong className="font-medium text-slate-700">
                  {formatMonthLabelUz(effectiveMonthlyConfig.lastGeneratedMonth)}
                </strong>{' '}
                · Keyingi avtomatik kelish sanasi:{' '}
                <span className="font-mono text-slate-700">
                  {getNextScheduledDate(effectiveMonthlyConfig)}
                </span>
              </p>
            </div>
          </div>

          {canManageTests && (
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={effectiveMonthlyConfig.autoRefreshEnabled}
                  onChange={(e) =>
                    onUpdateMonthlyTestConfig?.({ autoRefreshEnabled: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                Har oy avtomatik kelish
              </label>

              <select
                value={effectiveMonthlyConfig.dayOfMonth}
                onChange={(e) =>
                  onUpdateMonthlyTestConfig?.({ dayOfMonth: Number(e.target.value) || 1 })
                }
                aria-label="Oylik test kelish sanasi"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                {[1, 5, 10, 15, 20].map((d) => (
                  <option key={d} value={d}>
                    Har oyning {d}-sanasida
                  </option>
                ))}
              </select>

              {onGenerateMonthlyTests && (
                <button
                  type="button"
                  disabled={isGeneratingMonthly}
                  onClick={handleGenerateMonthlyNow}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isGeneratingMonthly ? 'animate-spin' : ''}`}
                  />
                  {isGeneratingMonthly
                    ? 'Yangi testlar tayyorlanmoqda...'
                    : 'Hozir yangi oylik test olish'}
                </button>
              )}
            </div>
          )}
        </div>

        {monthlyNotice && (
          <div
            className={`rounded-lg border px-3.5 py-2 text-xs font-medium ${
              monthlyNotice.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {monthlyNotice.text}
          </div>
        )}
      </div>

      {/* Post-submit confirmation: displays score & accuracy-tiered feedback + navigation to TestAnswersView */}
      {lastSubmittedAttempt && (() => {
        const pct = lastSubmittedAttempt.percent;
        const unanswered = lastSubmittedAttempt.answers.filter((a) => a < 0).length;
        const wrong = Math.max(0, lastSubmittedAttempt.total - lastSubmittedAttempt.score - unanswered);
        const tier =
          pct >= 86
            ? {
                boxClass: 'border-emerald-200 bg-emerald-50/70',
                iconClass: 'text-emerald-700',
                scoreClass: 'text-emerald-800',
                title: 'A’lo natija! Test muvaffaqiyatli topshirildi.',
                Icon: CheckCircle2,
              }
            : pct >= 60
              ? {
                  boxClass: 'border-blue-200 bg-blue-50/70',
                  iconClass: 'text-blue-700',
                  scoreClass: 'text-blue-800',
                  title: 'Yaxshi natija! Ayrim savollar bo‘yicha xatolarni ko‘rib chiqing.',
                  Icon: CheckCircle2,
                }
              : pct >= 30
                ? {
                    boxClass: 'border-amber-200 bg-amber-50/70',
                    iconClass: 'text-amber-700',
                    scoreClass: 'text-amber-800',
                    title: 'O‘rtacha natija — xato javoblarni tahlil qilib qayta urinib ko‘ring.',
                    Icon: AlertTriangle,
                  }
                : {
                    boxClass: 'border-red-200 bg-red-50/70',
                    iconClass: 'text-red-700',
                    scoreClass: 'text-red-800',
                    title:
                      lastSubmittedAttempt.score === 0
                        ? 'Birorta ham to‘g‘ri javob topilmadi — barcha javoblar noto‘g‘ri yoki belgilanmagan.'
                        : 'Past natija — ko‘pchilik javoblar noto‘g‘ri belgilandi.',
                    Icon: XCircle,
                  };
        const StatusIcon = tier.Icon;

        return (
          <div className={`rounded-xl border p-5 ${tier.boxClass}`}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <StatusIcon className={`mt-0.5 h-5 w-5 shrink-0 ${tier.iconClass}`} />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{tier.title}</h2>
                  {deadlineAutoSubmitted && (
                    <p className="mt-1 text-xs font-medium text-amber-800">
                      Belgilangan tugash vaqti yetgani sababli test barcha ishtirokchilar uchun
                      avtomatik yakunlandi va yuborildi.
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-700">
                    O‘quvchi: <strong>{lastSubmittedAttempt.studentName}</strong> · Natija:{' '}
                    <span className={`font-mono font-semibold tabular-nums ${tier.scoreClass}`}>
                      {lastSubmittedAttempt.score} / {lastSubmittedAttempt.total} ({pct}%)
                    </span>
                    <span className="ml-2 font-mono text-[11px] text-slate-600">
                      (To‘g‘ri: {lastSubmittedAttempt.score} ta · Xato: {wrong} ta
                      {unanswered > 0 ? ` · Belgilanmagan: ${unanswered} ta` : ''})
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Har bir savol bo‘yicha siz tanlagan variant, to‘g‘ri javob va yechim izohini
                    alohida “Test javoblari” sahifasida ko‘rishingiz mumkin.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onOpenAnswers(lastSubmittedAttempt.id, lastSubmittedAttempt.testId)
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  Javoblarni alohida bo‘limda ko‘rish
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLastSubmittedAttempt(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Yopish
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Filter and student picker bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Test nomi yoki fan..."
              className="w-48 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Fan bo‘yicha filtrlash"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">Barcha fanlar</option>
            {subjectOptions.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as 'all' | TestDifficulty)}
            aria-label="Qiyinlik darajasi bo‘yicha filtrlash"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">Barcha darajalar</option>
            <option value="boshlangich">Boshlang‘ich</option>
            <option value="orta">O‘rta daraja</option>
            <option value="yuqori">Yuqori daraja</option>
          </select>

          {monthOptions.length > 0 && (
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Oy bo‘yicha filtrlash"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">Barcha oylar</option>
              {monthOptions.map((mk) => (
                <option key={mk} value={mk}>
                  {formatMonthLabelUz(mk)}
                </option>
              ))}
            </select>
          )}
        </div>

        {canManageTests && activeStudents.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 whitespace-nowrap">
              Test topshiruvchi o‘quvchi:
            </span>
            <select
              value={currentStudent?.id ?? ''}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {activeStudents.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.fullName} ({classroomNameMap.get(st.classroomId) ?? st.classroomId})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Test cards grid */}
      {visibleTests.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Tanlangan filtrlar bo‘yicha testlar topilmadi.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleTests.map((test) => {
            const diff = DIFFICULTY_META[test.difficulty];
            const matchingAttempts = testAttempts.filter(
              (a) =>
                a.testId === test.id &&
                (!currentStudent || a.studentId === currentStudent.id)
            );
            const latestAttempt = matchingAttempts[0] ?? null;
            const endMs = test.endsAt ? new Date(test.endsAt).getTime() : NaN;
            const hasValidDeadline = Boolean(test.endsAt && !Number.isNaN(endMs));
            const isExpired = hasValidDeadline && nowMs >= endMs;

            return (
              <article
                key={test.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                        {test.subject}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-medium ${diff.badgeClass}`}
                      >
                        {diff.label}
                      </span>
                      {hasValidDeadline && (
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                            isExpired
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {isExpired
                            ? 'Muddati tugagan'
                            : `Tugaydi: ${formatEndsAtClockUz(test.endsAt)}`}
                        </span>
                      )}
                      {test.isAutoMonthly && test.monthKey && (
                        <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                          Yangi · {formatMonthLabelUz(test.monthKey)}
                        </span>
                      )}
                    </div>

                    {canManageTests && (
                      <button
                        type="button"
                        onClick={() => onDeleteTest(test.id)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        aria-label={`${test.title} testini o‘chirish`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <h2 className="mt-3 text-base font-semibold text-slate-900">{test.title}</h2>

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <BookOpenCheck className="h-3.5 w-3.5 text-slate-400" />
                      {test.questions.length} savol
                    </span>
                    {!hasValidDeadline && (
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {test.durationMinutes} daqiqa
                      </span>
                    )}
                    <span>
                      {test.classroomId === 'all'
                        ? 'Barcha sinflar'
                        : classroomNameMap.get(test.classroomId) ?? test.classroomId}
                    </span>
                  </div>

                  {hasValidDeadline && (
                    <div
                      className={`mt-2.5 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                        isExpired
                          ? 'border-red-200 bg-red-50/70 text-red-700'
                          : 'border-blue-100 bg-blue-50/70 text-blue-800'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Clock className="h-3 w-3 shrink-0" />
                        Tugash vaqti: {formatEndsAtUz(test.endsAt)}
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {isExpired ? 'Yakunlangan' : formatRemainingShortUz(endMs - nowMs)}
                      </span>
                    </div>
                  )}

                  <p className="mt-2 text-[11px] text-slate-400">
                    Tuzuvchi: {test.createdBy} · {test.createdAt}
                  </p>
                </div>

                <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
                  {latestAttempt && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">So‘nggi natija:</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          latestAttempt.percent >= 86
                            ? 'text-emerald-700'
                            : latestAttempt.percent >= 60
                              ? 'text-blue-700'
                              : latestAttempt.percent >= 30
                                ? 'text-amber-700'
                                : 'text-red-700'
                        }`}
                      >
                        {latestAttempt.score}/{latestAttempt.total} ({latestAttempt.percent}%)
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isExpired}
                      onClick={() => handleStartTest(test)}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                        isExpired
                          ? 'cursor-not-allowed bg-slate-200 text-slate-500'
                          : 'bg-blue-700 text-white hover:bg-blue-800'
                      }`}
                    >
                      <Play className="h-3.5 w-3.5" />
                      {isExpired ? 'Muddati tugagan' : 'Testni boshlash'}
                    </button>
                    {latestAttempt && (
                      <button
                        type="button"
                        onClick={() => onOpenAnswers(latestAttempt.id, test.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        title="Javoblarni alohida bo‘limda ko‘rish"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                        Javoblar
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Custom Test Builder Modal */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Yangi mahorat testi yaratish
              </h2>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTestSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
              {createError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
                  {createError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Test sarlavhasi
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Masalan: Kvadrat tenglamalar bo‘yicha mahorat testi"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">Fan</label>
                  <input
                    type="text"
                    required
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="Matematika"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Maqsadli sinf
                  </label>
                  <select
                    value={newClassroomId}
                    onChange={(e) => setNewClassroomId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="all">Barcha sinflar</option>
                    {classrooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Qiyinlik darajasi
                  </label>
                  <select
                    value={newDifficulty}
                    onChange={(e) => setNewDifficulty(e.target.value as TestDifficulty)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="boshlangich">Boshlang‘ich</option>
                    <option value="orta">O‘rta daraja</option>
                    <option value="yuqori">Yuqori daraja</option>
                  </select>
                </div>

                {newSyncDeadlineEnabled ? (
                  <div className="sm:col-span-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          checked={newSyncDeadlineEnabled}
                          onChange={(e) => setNewSyncDeadlineEnabled(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                        />
                        Barcha o‘quvchilar uchun aynan bir vaqtda tugash
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[15, 30, 45, 60].map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() =>
                              setNewEndsAtLocal(
                                toLocalDateTimeInputValue(new Date(Date.now() + mins * 60_000))
                              )
                            }
                            className="rounded border border-blue-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-blue-800 hover:bg-blue-100"
                          >
                            +{mins} daq
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-center">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Tugash sanasi va soati
                        </label>
                        <input
                          type="datetime-local"
                          required
                          min={toLocalDateTimeInputValue(new Date())}
                          value={newEndsAtLocal}
                          onChange={(e) => setNewEndsAtLocal(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-600">
                        Test barcha o‘quvchilar uchun aynan shu vaqtda yakunlanadi. O‘quvchi
                        kechroq kirsa ham, belgilangan vaqtda test avtomatik topshiriladi.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700">
                        Ajratilgan vaqt (daqiqa)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={newDuration}
                        onChange={(e) => setNewDuration(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={newSyncDeadlineEnabled}
                          onChange={(e) => setNewSyncDeadlineEnabled(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                        />
                        Barcha o‘quvchilar uchun aynan bir vaqtda tugash sanasini belgilash
                      </label>
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-4 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Savollar ({draftQuestions.length} ta)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setDraftQuestions((prev) => [...prev, createEmptyQuestion()])}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Savol qo‘shish
                  </button>
                </div>

                {draftQuestions.map((dq, qIdx) => (
                  <div
                    key={qIdx}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-slate-700">
                        {qIdx + 1}-savol
                      </span>
                      {draftQuestions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                          }
                          className="text-xs font-medium text-red-700 hover:underline"
                        >
                          O‘chirish
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      required
                      value={dq.question}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftQuestions((prev) =>
                          prev.map((item, i) => (i === qIdx ? { ...item, question: val } : item))
                        );
                      }}
                      placeholder="Savol matnini kiriting..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {OPTION_LETTERS.map((letter, oIdx) => (
                        <div key={letter} className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-500">
                            {letter}:
                          </span>
                          <input
                            type="text"
                            required
                            value={dq.options[oIdx]}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftQuestions((prev) =>
                                prev.map((item, i) => {
                                  if (i !== qIdx) return item;
                                  const nextOpts: [string, string, string, string] = [
                                    ...item.options,
                                  ] as [string, string, string, string];
                                  nextOpts[oIdx] = val;
                                  return { ...item, options: nextOpts };
                                })
                              );
                            }}
                            placeholder={`${letter} varianti`}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          To‘g‘ri javob
                        </label>
                        <select
                          value={dq.correctIndex}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDraftQuestions((prev) =>
                              prev.map((item, i) =>
                                i === qIdx ? { ...item, correctIndex: val } : item
                              )
                            );
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                        >
                          {OPTION_LETTERS.map((letter, oIdx) => (
                            <option key={letter} value={oIdx}>
                              {letter} varianti
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Yechim va izoh (faqat Javoblar bo‘limida ko‘rinadi)
                        </label>
                        <input
                          type="text"
                          value={dq.explanation}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftQuestions((prev) =>
                              prev.map((item, i) =>
                                i === qIdx ? { ...item, explanation: val } : item
                              )
                            );
                          }}
                          placeholder="Qisqacha yechim yoki qoida..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Testni saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
