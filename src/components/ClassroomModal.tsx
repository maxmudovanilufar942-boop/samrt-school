import React, { useEffect, useState } from 'react';
import { Plus, Trash2, UserCheck, Users, X } from 'lucide-react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { Classroom, GradingScale, Student, SubjectTeacher } from '../types';

export interface ClassroomModalSaveExtras {
  newStudents: Array<{
    fullName: string;
    parentPhone: string;
  }>;
  transferStudentIds: string[];
  preserveTransferHistory: boolean;
}

interface ClassroomModalProps {
  isOpen: boolean;
  editingClassroom: Classroom | null;
  existingStudents: Student[];
  existingClassrooms: Classroom[];
  onClose: () => void;
  onSave: (
    data: Omit<Classroom, 'id'>,
    existingId?: string,
    extras?: ClassroomModalSaveExtras
  ) => void;
}

const COMMON_SUBJECTS = [
  'Matematika',
  'Ona tili',
  'Adabiyot',
  'Ingliz tili',
  'Fizika',
  'Kimyo',
  'Biologiya',
  'Informatika',
  'Tarix',
  'Geografiya',
];

export function ClassroomModal({
  isOpen,
  editingClassroom,
  existingStudents,
  existingClassrooms,
  onClose,
  onSave,
}: ClassroomModalProps) {
  const [name, setName] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [curator, setCurator] = useState('');
  const [shift, setShift] = useState<'1-smena' | '2-smena'>('1-smena');
  const [capacity, setCapacity] = useState(30);
  const [academicYear, setAcademicYear] = useState('2026–2027');
  const [gradingScale, setGradingScale] = useState<GradingScale>('bsb-chsb');

  // Subject-teacher assignments
  const [subjectTeachers, setSubjectTeachers] = useState<SubjectTeacher[]>([]);
  const [newSubject, setNewSubject] = useState('');
  const [newTeacher, setNewTeacher] = useState('');

  // Optional initial student attachments on create
  const [attachModeOpen, setAttachModeOpen] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentPhone, setNewStudentPhone] = useState('+998 90 ');
  const [queuedNewStudents, setQueuedNewStudents] = useState<
    Array<{ fullName: string; parentPhone: string }>
  >([]);
  const [selectedExistingStudentIds, setSelectedExistingStudentIds] = useState<string[]>([]);
  const [preserveTransferHistory, setPreserveTransferHistory] = useState(true);

  useEffect(() => {
    if (editingClassroom) {
      setName(editingClassroom.name);
      setRoomNumber(editingClassroom.roomNumber);
      setGradeLevel(editingClassroom.gradeLevel);
      setCurator(editingClassroom.curator);
      setShift(editingClassroom.shift);
      setCapacity(editingClassroom.capacity);
      setAcademicYear(editingClassroom.academicYear);
      setGradingScale(editingClassroom.gradingScale ?? 'bsb-chsb');
      setSubjectTeachers(editingClassroom.subjectTeachers ?? []);
    } else {
      setName('');
      setRoomNumber('');
      setGradeLevel('9-sinf');
      setCurator('');
      setShift('1-smena');
      setCapacity(30);
      setAcademicYear('2026–2027');
      setGradingScale('bsb-chsb');
      setSubjectTeachers([]);
    }
    setNewSubject('');
    setNewTeacher('');
    setAttachModeOpen(false);
    setNewStudentName('');
    setNewStudentPhone('+998 90 ');
    setQueuedNewStudents([]);
    setSelectedExistingStudentIds([]);
    setPreserveTransferHistory(true);
  }, [editingClassroom, isOpen]);

  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  const classroomNameMap = new Map<string, string>();
  for (const cls of existingClassrooms) {
    classroomNameMap.set(cls.id, cls.name);
  }

  const handleAddSubjectTeacher = () => {
    const cleanSub = newSubject.trim();
    const cleanTeacher = newTeacher.trim();
    if (!cleanSub || !cleanTeacher) return;
    setSubjectTeachers((prev) => [
      ...prev,
      {
        id: `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        subject: cleanSub,
        teacher: cleanTeacher,
      },
    ]);
    setNewSubject('');
    setNewTeacher('');
  };

  const handleRemoveSubjectTeacher = (id: string) => {
    setSubjectTeachers((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAddQueuedStudent = () => {
    const cleanName = newStudentName.trim();
    if (!cleanName) return;
    setQueuedNewStudents((prev) => [
      ...prev,
      {
        fullName: cleanName,
        parentPhone: newStudentPhone.trim() || 'Kiritilmagan',
      },
    ]);
    setNewStudentName('');
    setNewStudentPhone('+998 90 ');
  };

  const toggleExistingStudent = (studentId: string) => {
    setSelectedExistingStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !roomNumber.trim() || !curator.trim()) return;

    // Include unsaved inline subject/teacher pair if user filled both fields before clicking Save
    let finalSubjectTeachers = subjectTeachers;
    if (newSubject.trim() && newTeacher.trim()) {
      finalSubjectTeachers = [
        ...subjectTeachers,
        {
          id: `st-${Date.now().toString(36)}`,
          subject: newSubject.trim(),
          teacher: newTeacher.trim(),
        },
      ];
    }

    let finalQueuedStudents = queuedNewStudents;
    if (!editingClassroom && newStudentName.trim()) {
      finalQueuedStudents = [
        ...queuedNewStudents,
        {
          fullName: newStudentName.trim(),
          parentPhone: newStudentPhone.trim() || 'Kiritilmagan',
        },
      ];
    }

    onSave(
      {
        name: name.trim(),
        roomNumber: roomNumber.trim(),
        gradeLevel: gradeLevel.trim() || 'Umumiy',
        curator: curator.trim(),
        shift,
        capacity: Math.max(1, Math.min(60, Number(capacity) || 30)),
        academicYear: academicYear.trim() || '2026–2027',
        gradingScale,
        subjectTeachers: finalSubjectTeachers,
      },
      editingClassroom?.id,
      editingClassroom
        ? undefined
        : {
            newStudents: finalQueuedStudents,
            transferStudentIds: selectedExistingStudentIds,
            preserveTransferHistory,
          }
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="classroom-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="classroom-modal-title" className="text-base font-semibold text-slate-900">
            {editingClassroom ? 'Sinf xonasini tahrirlash' : "Yangi sinf xonasi yaratish"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Yopish"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Sinf nomi
              </label>
              <input
                type="text"
                required
                placeholder="Masalan: 9-A sinf"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Xona raqami
              </label>
              <input
                type="text"
                required
                placeholder="Masalan: 204-xona"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Sinf rahbari
              </label>
              <input
                type="text"
                required
                placeholder="F.I.O."
                value={curator}
                onChange={(e) => setCurator(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Sinf bosqichi
              </label>
              <input
                type="text"
                placeholder="Masalan: 9-sinf"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Smena</label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value as '1-smena' | '2-smena')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="1-smena">1-smena</option>
                <option value="2-smena">2-smena</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Xona sig‘imi</label>
              <input
                type="number"
                min={1}
                max={60}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">O‘quv yili</label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Baholash tizimi
              </label>
              <select
                value={gradingScale}
                onChange={(e) => setGradingScale(e.target.value as GradingScale)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="bsb-chsb">BSB / CHSB (100 ball)</option>
                <option value="5-ballik">5 ballik ekvivalent</option>
                <option value="100-ballik">100 ballik (foiz)</option>
                <option value="harfli">Harfli (A–F)</option>
              </select>
            </div>
          </div>

          {/* Fan va o'qituvchilarni belgilash */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  Fan va o‘qituvchilarni belgilash
                </h3>
                <p className="text-[11px] text-slate-500">
                  Dars jadvali va baholashda fan tanlanganda biriktirilgan o‘qituvchi avtomatik chiqadi
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {subjectTeachers.length} ta fan
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  list="classroom-common-subjects"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Fan nomi (masalan: Matematika)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <datalist id="classroom-common-subjects">
                  {COMMON_SUBJECTS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div className="sm:col-span-5">
                <input
                  type="text"
                  value={newTeacher}
                  onChange={(e) => setNewTeacher(e.target.value)}
                  placeholder="O‘qituvchi F.I.O."
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddSubjectTeacher}
                  disabled={!newSubject.trim() || !newTeacher.trim()}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Qo‘shish
                </button>
              </div>
            </div>

            {subjectTeachers.length > 0 && (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {subjectTeachers.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-slate-900">{item.subject}</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="truncate text-slate-600">{item.teacher}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveSubjectTeacher(item.id)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      aria-label={`${item.subject} fanini olib tashlash`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sinfga o'quvchi biriktirish (faqat yangi sinf yaratishda) */}
          {!editingClassroom && (
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Sinfga o‘quvchi biriktirish (ixtiyoriy)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Yangi o‘quvchi qo‘shish yoki mavjud sinflardagi o‘quvchilarni tarixi bilan o‘tkazish
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachModeOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Users className="h-3.5 w-3.5" />
                  {attachModeOpen ? 'Yopish' : 'O‘quvchi tanlash'}
                </button>
              </div>

              {(queuedNewStudents.length > 0 || selectedExistingStudentIds.length > 0) && (
                <p className="text-xs text-blue-700">
                  Biriktirilmoqda:{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {queuedNewStudents.length}
                  </span>{' '}
                  ta yangi va{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {selectedExistingStudentIds.length}
                  </span>{' '}
                  ta mavjud o‘quvchi
                </p>
              )}

              {attachModeOpen && (
                <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
                  <div className="space-y-2">
                    <span className="block text-xs font-medium text-slate-700">
                      1. Yangi o‘quvchi qo‘shish
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        value={newStudentName}
                        onChange={(e) => setNewStudentName(e.target.value)}
                        placeholder="O‘quvchi F.I.O."
                        className="sm:col-span-6 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={newStudentPhone}
                        onChange={(e) => setNewStudentPhone(e.target.value)}
                        placeholder="+998 90 ..."
                        className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddQueuedStudent}
                        disabled={!newStudentName.trim()}
                        className="sm:col-span-2 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        Qo‘shish
                      </button>
                    </div>

                    {queuedNewStudents.length > 0 && (
                      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                        {queuedNewStudents.map((st, idx) => (
                          <div
                            key={`${st.fullName}-${idx}`}
                            className="flex items-center justify-between px-3 py-1.5 text-xs"
                          >
                            <span className="font-medium text-slate-900">
                              {st.fullName} ·{' '}
                              <span className="font-mono text-slate-500">{st.parentPhone}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setQueuedNewStudents((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-slate-400 hover:text-red-700"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {existingStudents.length > 0 && (
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-700">
                          2. Boshqa sinflardan o‘quvchi o‘tkazish
                        </span>
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={preserveTransferHistory}
                            onChange={(e) => setPreserveTransferHistory(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                          />
                          Oldingi baho va vazifa tarixini saqlash
                        </label>
                      </div>

                      <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                        {existingStudents.map((st) => {
                          const checked = selectedExistingStudentIds.includes(st.id);
                          const currentClsName =
                            classroomNameMap.get(st.classroomId) ?? st.classroomId;
                          return (
                            <label
                              key={st.id}
                              className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleExistingStudent(st.id)}
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                                />
                                <span className="truncate font-medium text-slate-900">
                                  {st.fullName}
                                </span>
                                <span className="font-mono text-[11px] text-slate-400">
                                  {st.studentCode}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 whitespace-nowrap">
                                {checked && <UserCheck className="h-3 w-3 text-blue-600" />}
                                {currentClsName}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              Saqlash
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
