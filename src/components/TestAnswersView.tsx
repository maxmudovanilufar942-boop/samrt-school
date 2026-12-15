import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  Lightbulb,
  XCircle,
} from 'lucide-react';
import { Classroom, PracticeTest, Student, TestAttempt, UserRole } from '../types';

interface TestAnswersViewProps {
  classrooms: Classroom[];
  students: Student[];
  practiceTests: PracticeTest[];
  testAttempts: TestAttempt[];
  userRole: UserRole;
  restrictedStudentId?: string;
  initialAttemptId?: string;
  initialTestId?: string;
  onBackToTests: () => void;
  onBackToParent?: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function TestAnswersView({
  classrooms,
  students,
  practiceTests,
  testAttempts,
  userRole,
  restrictedStudentId,
  initialAttemptId,
  initialTestId,
  onBackToTests,
  onBackToParent,
}: TestAnswersViewProps) {
  const scopedAttempts = useMemo(() => {
    if (restrictedStudentId) {
      return testAttempts.filter((a) => a.studentId === restrictedStudentId);
    }
    return testAttempts;
  }, [testAttempts, restrictedStudentId]);

  const scopedTests = useMemo(() => {
    if (!restrictedStudentId) return practiceTests;
    const st = students.find((s) => s.id === restrictedStudentId);
    if (!st) return practiceTests;
    return practiceTests.filter((t) => t.classroomId === 'all' || t.classroomId === st.classroomId);
  }, [practiceTests, students, restrictedStudentId]);

  const [selectedAttemptId, setSelectedAttemptId] = useState<string>(() => {
    if (initialAttemptId && scopedAttempts.some((a) => a.id === initialAttemptId)) {
      return initialAttemptId;
    }
    if (initialTestId) {
      const match = scopedAttempts.find((a) => a.testId === initialTestId);
      if (match) return match.id;
    }
    return scopedAttempts[0]?.id ?? '';
  });

  const [selectedTestId, setSelectedTestId] = useState<string>(() => {
    if (initialTestId && scopedTests.some((t) => t.id === initialTestId)) {
      return initialTestId;
    }
    const firstAtt = scopedAttempts.find((a) => a.id === initialAttemptId) ?? scopedAttempts[0];
    if (firstAtt) return firstAtt.testId;
    return scopedTests[0]?.id ?? '';
  });

  const appliedTargetKeyRef = useRef<string>('');

  useEffect(() => {
    const targetKey = `${initialAttemptId ?? ''}|${initialTestId ?? ''}`;
    if (appliedTargetKeyRef.current === targetKey) return;

    if (initialAttemptId && scopedAttempts.some((a) => a.id === initialAttemptId)) {
      appliedTargetKeyRef.current = targetKey;
      setSelectedAttemptId(initialAttemptId);
      const att = scopedAttempts.find((a) => a.id === initialAttemptId);
      if (att) setSelectedTestId(att.testId);
      return;
    }
    if (initialTestId && scopedTests.some((t) => t.id === initialTestId)) {
      appliedTargetKeyRef.current = targetKey;
      setSelectedTestId(initialTestId);
      const att = scopedAttempts.find((a) => a.testId === initialTestId);
      setSelectedAttemptId(att?.id ?? '');
    }
  }, [initialAttemptId, initialTestId, scopedAttempts, scopedTests]);

  const selectedAttempt = useMemo(
    () => scopedAttempts.find((a) => a.id === selectedAttemptId) ?? null,
    [scopedAttempts, selectedAttemptId]
  );

  const activeTest = useMemo(() => {
    if (selectedAttempt) {
      const match = scopedTests.find((t) => t.id === selectedAttempt.testId);
      if (match) return match;
    }
    return scopedTests.find((t) => t.id === selectedTestId) ?? scopedTests[0] ?? null;
  }, [scopedTests, selectedTestId, selectedAttempt]);

  const classroomMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of classrooms) map.set(c.id, c.name);
    return map;
  }, [classrooms]);

  const summary = useMemo(() => {
    const count = scopedAttempts.length;
    const avgPct =
      count > 0
        ? Math.round(scopedAttempts.reduce((acc, a) => acc + a.percent, 0) / count)
        : 0;
    const bestPct =
      count > 0 ? Math.max(...scopedAttempts.map((a) => a.percent)) : 0;
    return {
      count,
      avgPct,
      bestPct,
      testsCount: scopedTests.length,
    };
  }, [scopedAttempts, scopedTests.length]);

  const handleSelectAttempt = (attemptId: string) => {
    setSelectedAttemptId(attemptId);
    const att = scopedAttempts.find((a) => a.id === attemptId);
    if (att) {
      setSelectedTestId(att.testId);
    }
  };

  const handleSelectTestKeyOnly = (testId: string) => {
    setSelectedTestId(testId);
    const matchedAttempt = scopedAttempts.find((a) => a.testId === testId);
    setSelectedAttemptId(matchedAttempt?.id ?? '');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Test javoblari va batafsil tahlil
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Testlardan ajratilgan alohida javoblar kaliti, tanlangan variantlar va yechim izohlari
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {userRole === 'parent' && onBackToParent ? (
            <button
              type="button"
              onClick={onBackToParent}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Ota-ona kabinetiga qaytish
            </button>
          ) : (
            <button
              type="button"
              onClick={onBackToTests}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Mahorat testlariga qaytish
            </button>
          )}
        </div>
      </div>

      {/* KPI summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Topshirilgan testlar</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {summary.count}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">O‘rtacha natija</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-blue-700">
            {summary.avgPct}%
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Eng yuqori ko‘rsatkich</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {summary.bestPct}%
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Mavjud javob kalitlari</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {summary.testsCount}
          </p>
        </div>
      </div>

      {/* Selectors */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Topshirilgan urinishni tanlash
          </label>
          {scopedAttempts.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
              Hali test topshirilmagan. Pastda javob kalitini to‘g‘ridan-to‘g‘ri ko‘rishingiz mumkin.
            </div>
          ) : (
            <select
              value={selectedAttemptId}
              onChange={(e) => handleSelectAttempt(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="">— Faqat test kalitini ko‘rish —</option>
              {scopedAttempts.map((att) => {
                const test = practiceTests.find((t) => t.id === att.testId);
                return (
                  <option key={att.id} value={att.id}>
                    {test?.title ?? att.testId} · {att.studentName} · {att.score}/{att.total} (
                    {att.percent}%) · {att.submittedAt}
                  </option>
                );
              })}
            </select>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Test bo‘yicha javoblar kaliti
          </label>
          <select
            value={activeTest?.id ?? ''}
            onChange={(e) => handleSelectTestKeyOnly(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {scopedTests.map((t) => (
              <option key={t.id} value={t.id}>
                {t.subject} — {t.title} ({t.questions.length} savol)
              </option>
            ))}
          </select>
        </div>
      </div>

      {!activeTest ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Ko‘rish uchun test topilmadi.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active review summary & quick answer key strip */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-blue-700">{activeTest.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeTest.classroomId === 'all'
                      ? 'Barcha sinflar'
                      : classroomMap.get(activeTest.classroomId) ?? activeTest.classroomId}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {activeTest.questions.length} ta savol
                  </span>
                </div>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">{activeTest.title}</h2>
              </div>

              {selectedAttempt && selectedAttempt.testId === activeTest.id ? (() => {
                const pct = selectedAttempt.percent;
                const unanswered = selectedAttempt.answers.filter((a) => a < 0).length;
                const wrong = Math.max(0, selectedAttempt.total - selectedAttempt.score - unanswered);
                const badgeBoxClass =
                  pct >= 86
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : pct >= 60
                      ? 'border-blue-200 bg-blue-50 text-blue-900'
                      : pct >= 30
                        ? 'border-amber-200 bg-amber-50 text-amber-900'
                        : 'border-red-200 bg-red-50 text-red-900';
                const awardIconClass =
                  pct >= 86
                    ? 'text-emerald-700'
                    : pct >= 60
                      ? 'text-blue-700'
                      : pct >= 30
                        ? 'text-amber-700'
                        : 'text-red-700';

                return (
                  <div className={`flex items-center gap-3 rounded-lg border px-4 py-2.5 ${badgeBoxClass}`}>
                    <Award className={`h-5 w-5 shrink-0 ${awardIconClass}`} />
                    <div>
                      <div className="text-xs font-medium opacity-80">
                        {selectedAttempt.studentName} ·{' '}
                        <span className="font-mono tabular-nums">{selectedAttempt.submittedAt}</span>
                      </div>
                      <div className="font-mono text-sm font-semibold tabular-nums">
                        Natija: {selectedAttempt.score} / {selectedAttempt.total} ({pct}%)
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] opacity-85">
                        To‘g‘ri: {selectedAttempt.score} · Xato: {wrong}
                        {unanswered > 0 ? ` · Belgilanmagan: ${unanswered}` : ''}
                      </div>
                    </div>
                  </div>
                );
              })() : (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                  <KeyRound className="h-4 w-4 text-blue-700" />
                  Umumiy javoblar kaliti rejimi
                </div>
              )}
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-600">
                Tezkor javoblar kaliti:
              </p>
              <div className="flex flex-wrap gap-2">
                {activeTest.questions.map((q, idx) => {
                  const correctLetter = OPTION_LETTERS[q.correctIndex] ?? 'A';
                  const chosen =
                    selectedAttempt && selectedAttempt.testId === activeTest.id
                      ? selectedAttempt.answers[idx]
                      : undefined;
                  const isAttemptMode = typeof chosen === 'number';
                  const isCorrect = isAttemptMode && chosen === q.correctIndex;
                  const chosenLetter =
                    typeof chosen === 'number' && chosen >= 0 ? OPTION_LETTERS[chosen] ?? '—' : '—';

                  return (
                    <div
                      key={q.id}
                      className={`rounded-md border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${
                        !isAttemptMode
                          ? 'border-slate-200 bg-slate-50 text-slate-800'
                          : isCorrect
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-red-800'
                      }`}
                    >
                      {!isAttemptMode
                        ? `${idx + 1}: ${correctLetter}`
                        : isCorrect
                          ? `${idx + 1}: ${correctLetter} ✓`
                          : `${idx + 1}: ${chosenLetter} ✗ (To‘g‘ri: ${correctLetter})`}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Detailed question-by-question answer & explanation cards */}
          <div className="space-y-4">
            {activeTest.questions.map((q, idx) => {
              const hasAttempt = Boolean(selectedAttempt && selectedAttempt.testId === activeTest.id);
              const chosenIdx = hasAttempt ? selectedAttempt?.answers[idx] : undefined;
              const isCorrect = hasAttempt && chosenIdx === q.correctIndex;
              const chosenLetter =
                typeof chosenIdx === 'number' && chosenIdx >= 0 ? OPTION_LETTERS[chosenIdx] : null;
              const correctLetter = OPTION_LETTERS[q.correctIndex] ?? 'A';

              return (
                <article
                  key={q.id}
                  className={`rounded-xl border bg-white p-5 space-y-4 ${
                    !hasAttempt
                      ? 'border-slate-200'
                      : isCorrect
                        ? 'border-emerald-200'
                        : 'border-red-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-300 bg-slate-50 font-mono text-xs font-semibold text-slate-800">
                        {idx + 1}
                      </span>
                      <h3 className="text-sm font-semibold leading-relaxed text-slate-900">
                        {q.question}
                      </h3>
                    </div>

                    {hasAttempt && (
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
                          isCorrect
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-red-800'
                        }`}
                      >
                        {isCorrect ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            To‘g‘ri topildi ({correctLetter})
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5" />
                            {chosenLetter
                              ? `Xato javob (Siz: ${chosenLetter} · To‘g‘ri: ${correctLetter})`
                              : `Javob belgilanmagan (To‘g‘ri: ${correctLetter})`}
                          </>
                        )}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt, optIdx) => {
                      const isRightOption = optIdx === q.correctIndex;
                      const isChosenOption = hasAttempt && chosenIdx === optIdx;

                      let boxClass = 'border-slate-200 bg-white text-slate-700';
                      if (isRightOption) {
                        boxClass = 'border-emerald-300 bg-emerald-50/70 text-emerald-950 font-medium';
                      } else if (isChosenOption) {
                        boxClass = 'border-red-300 bg-red-50/70 text-red-900';
                      }

                      return (
                        <div
                          key={optIdx}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${boxClass}`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono font-semibold shrink-0">
                              {OPTION_LETTERS[optIdx]}.
                            </span>
                            <span className="break-words">{opt}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 font-semibold">
                            {isChosenOption && (
                              <span className="rounded border border-current/30 px-1.5 py-0.5 text-[10px]">
                                {isCorrect ? 'Sizning javobingiz ✓' : 'Siz tanladingiz ✗'}
                              </span>
                            )}
                            {isRightOption && (
                              <span className="rounded border border-emerald-400 bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-900">
                                To‘g‘ri javob
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
                      !hasAttempt
                        ? 'border-blue-200 bg-blue-50/50 text-slate-700'
                        : isCorrect
                          ? 'border-emerald-200 bg-emerald-50/40 text-slate-700'
                          : 'border-red-200 bg-red-50/40 text-slate-700'
                    }`}
                  >
                    <Lightbulb
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        !hasAttempt
                          ? 'text-blue-700'
                          : isCorrect
                            ? 'text-emerald-700'
                            : 'text-red-700'
                      }`}
                    />
                    <div>
                      <span className="font-semibold text-slate-900">
                        {hasAttempt && !isCorrect ? 'To‘g‘ri yechim va izoh: ' : 'Yechim va izoh: '}
                      </span>
                      <span>{q.explanation}</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
