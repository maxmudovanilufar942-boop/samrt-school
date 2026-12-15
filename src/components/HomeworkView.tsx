import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookPlus,
  CheckCircle2,
  Clock,
  Eye,
  Pencil,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import {
  Classroom,
  Homework,
  HomeworkSubmission,
  Student,
  SubmissionStatus,
} from '../types';

interface HomeworkViewProps {
  classroom: Classroom;
  students: Student[];
  homeworks: Homework[];
  onAddHomework: (data: Omit<Homework, 'id' | 'createdAt' | 'submissions'>) => void;
  onUpdateHomework: (id: string, patch: Partial<Omit<Homework, 'id'>>) => void;
  onUpdateSubmission: (
    homeworkId: string,
    studentId: string,
    submission: HomeworkSubmission
  ) => void;
  onDeleteHomework: (id: string) => void;
}

const SUBMISSION_META: Record<
  SubmissionStatus,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  topshirdi: {
    label: 'Topshirdi',
    colorClass: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  tekshirilmoqda: {
    label: 'Tekshirilmoqda',
    colorClass: 'text-blue-700',
    Icon: Eye,
  },
  kutilmoqda: {
    label: 'Kutilmoqda',
    colorClass: 'text-amber-700',
    Icon: Clock,
  },
  topshirmadi: {
    label: 'Topshirmadi',
    colorClass: 'text-red-700',
    Icon: XCircle,
  },
};

export function HomeworkView({
  classroom,
  students,
  homeworks,
  onAddHomework,
  onUpdateHomework,
  onUpdateSubmission,
  onDeleteHomework,
}: HomeworkViewProps) {
  const [selectedId, setSelectedId] = useState<string>(homeworks[0]?.id ?? '');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHomework, setEditingHomework] = useState<Homework | null>(null);

  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-15');
  const [maxScore, setMaxScore] = useState(10);

  useEscapeKey(modalOpen, () => setModalOpen(false));

  const subjects = useMemo(() => {
    return Array.from(new Set(homeworks.map((h) => h.subject)));
  }, [homeworks]);

  const filteredHomeworks = useMemo(() => {
    return homeworks.filter((h) => subjectFilter === 'all' || h.subject === subjectFilter);
  }, [homeworks, subjectFilter]);

  useEffect(() => {
    if (!filteredHomeworks.some((h) => h.id === selectedId)) {
      setSelectedId(filteredHomeworks[0]?.id ?? '');
    }
  }, [filteredHomeworks, selectedId]);

  const selectedHomework =
    filteredHomeworks.find((h) => h.id === selectedId) ?? filteredHomeworks[0] ?? null;

  const openAddModal = () => {
    setEditingHomework(null);
    setSubject('');
    setTitle('');
    setDescription('');
    setDueDate('2026-12-15');
    setMaxScore(10);
    setModalOpen(true);
  };

  const openEditModal = (hw: Homework) => {
    setEditingHomework(hw);
    setSubject(hw.subject);
    setTitle(hw.title);
    setDescription(hw.description);
    setDueDate(hw.dueDate);
    setMaxScore(hw.maxScore);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !title.trim()) return;
    if (editingHomework) {
      onUpdateHomework(editingHomework.id, {
        subject: subject.trim(),
        title: title.trim(),
        description: description.trim(),
        dueDate,
        maxScore: Math.max(1, Math.min(100, Number(maxScore) || 10)),
      });
    } else {
      onAddHomework({
        classroomId: classroom.id,
        subject: subject.trim(),
        title: title.trim(),
        description: description.trim(),
        dueDate,
        maxScore: Math.max(1, Math.min(100, Number(maxScore) || 10)),
      });
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {classroom.name} — Uy vazifalari kuzatuvi
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Har bir topshiriq bo‘yicha o‘quvchilarning topshirish holati, ballari va izohlari
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <BookPlus className="h-4 w-4" />
          Vazifa berish
        </button>
      </div>

      {subjects.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
          <button
            type="button"
            onClick={() => setSubjectFilter('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subjectFilter === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Barcha fanlar
          </button>
          {subjects.map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => setSubjectFilter(sub)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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

      {filteredHomeworks.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            Ushbu sinf uchun uy vazifalari hali yaratilmagan.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
          >
            Birinchi uy vazifasini qo‘shish
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            {filteredHomeworks.map((hw) => {
              const isSelected = selectedHomework?.id === hw.id;
              const doneCount = students.filter(
                (s) => hw.submissions[s.id]?.status === 'topshirdi'
              ).length;
              return (
                <button
                  key={hw.id}
                  type="button"
                  onClick={() => setSelectedId(hw.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{hw.subject}</span>
                    <span className="font-mono tabular-nums">{hw.dueDate}</span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{hw.title}</h3>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono tabular-nums">
                      Topshirdi: {doneCount}/{students.length}
                    </span>
                    <span className="font-mono tabular-nums">Maks: {hw.maxScore} ball</span>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedHomework && (
            <div className="rounded-xl border border-slate-200 bg-white lg:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 p-6">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{selectedHomework.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Muddat:{' '}
                      <span className="font-mono tabular-nums">{selectedHomework.dueDate}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Maksimal ball: {selectedHomework.maxScore}
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {selectedHomework.title}
                  </h2>
                  {selectedHomework.description && (
                    <p className="max-w-2xl text-sm text-slate-600">
                      {selectedHomework.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedHomework)}
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    aria-label="Vazifani tahrirlash"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteHomework(selectedHomework.id)}
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-red-50 hover:text-red-700"
                    aria-label="Vazifani o‘chirish"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {students.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-6 py-10 text-sm text-slate-500">
                  <AlertCircle className="h-4 w-4" />
                  Vazifalarni baholash uchun avval sinfga o‘quvchilar qo‘shing.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                        <th className="px-4 py-3">O‘quvchi</th>
                        <th className="px-4 py-3">Topshirish holati</th>
                        <th className="w-28 px-4 py-3">Ball</th>
                        <th className="px-4 py-3">O‘qituvchi izohi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.map((student) => {
                        const sub = selectedHomework.submissions[student.id] ?? {
                          status: 'kutilmoqda' as SubmissionStatus,
                        };
                        const meta = SUBMISSION_META[sub.status];
                        const StatusIcon = meta.Icon;

                        return (
                          <tr key={student.id} className="hover:bg-slate-50/60">
                            <td className="px-4 py-3">
                              <div className="font-medium text-slate-900">{student.fullName}</div>
                              <div className="font-mono text-xs tabular-nums text-slate-500">
                                {student.studentCode}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-medium ${meta.colorClass} whitespace-nowrap`}
                                >
                                  <StatusIcon className="h-3.5 w-3.5" />
                                  {meta.label}
                                </span>
                                <select
                                  value={sub.status}
                                  onChange={(e) =>
                                    onUpdateSubmission(selectedHomework.id, student.id, {
                                      ...sub,
                                      status: e.target.value as SubmissionStatus,
                                    })
                                  }
                                  aria-label={`${student.fullName} holati`}
                                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                                >
                                  <option value="topshirdi">Topshirdi</option>
                                  <option value="tekshirilmoqda">Tekshirilmoqda</option>
                                  <option value="kutilmoqda">Kutilmoqda</option>
                                  <option value="topshirmadi">Topshirmadi</option>
                                </select>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="number"
                                min={0}
                                max={selectedHomework.maxScore}
                                value={sub.score ?? ''}
                                placeholder="—"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  onUpdateSubmission(selectedHomework.id, student.id, {
                                    ...sub,
                                    score:
                                      val === ''
                                        ? undefined
                                        : Math.max(
                                            0,
                                            Math.min(selectedHomework.maxScore, Number(val))
                                          ),
                                  });
                                }}
                                className="w-20 rounded-md border border-slate-200 px-2.5 py-1 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="text"
                                value={sub.feedback ?? ''}
                                placeholder="Qisqa izoh yozish..."
                                onChange={(e) =>
                                  onUpdateSubmission(selectedHomework.id, student.id, {
                                    ...sub,
                                    feedback: e.target.value,
                                  })
                                }
                                className="w-full min-w-[160px] rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingHomework ? 'Uy vazifasini tahrirlash' : 'Yangi uy vazifasi yaratish'}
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">Fan</label>
                  <input
                    type="text"
                    required
                    list="homework-classroom-subjects"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Masalan: Matematika"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <datalist id="homework-classroom-subjects">
                    {(classroom.subjectTeachers ?? []).map((st) => (
                      <option key={st.id} value={st.subject}>
                        {st.teacher}
                      </option>
                    ))}
                  </datalist>
                  {(() => {
                    const matched = (classroom.subjectTeachers ?? []).find(
                      (st) => st.subject.toLowerCase() === subject.trim().toLowerCase()
                    );
                    return matched ? (
                      <p className="mt-1 text-[11px] text-slate-500">
                        O‘qituvchi: {matched.teacher}
                      </p>
                    ) : null;
                  })()}
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Topshirish muddati
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Vazifa sarlavhasi
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Masalan: 14–19 misollarni yechish"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Maksimal ball
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={maxScore}
                    onChange={(e) => setMaxScore(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Batafsil topshiriq matni
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Darslik betlari, baholash mezonlari..."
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
    </div>
  );
}
