import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  GraduationCap,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  Classroom,
  Student,
  SubjectItem,
  TeacherProfile,
  UserAccount,
  UserRole,
} from '../types';
import { GRADING_SCALE_META } from '../utils/grading';

interface ClassSubjectsViewProps {
  classrooms: Classroom[];
  activeClassroomId: string;
  students: Student[];
  teachers: TeacherProfile[];
  users: UserAccount[];
  subjects: SubjectItem[];
  userRole: UserRole;
  onSelectClassroom: (id: string) => void;
  onOpenNewClassroom: () => void;
  onEditClassroom: (cls: Classroom) => void;
  onDeleteClassroom: (id: string) => void;
  onCreateTeacher: (params: {
    fullName: string;
    email: string;
    password: string;
    specialization: string;
  }) => string | null;
  onToggleUserActive: (userId: string) => void;
  onAddSubject: (name: string) => void;
  onAddSubjectTeacher: (classroomId: string, subject: string, teacher: string) => void;
  onRemoveSubjectTeacher: (classroomId: string, assignmentId: string) => void;
}

export function ClassSubjectsView({
  classrooms,
  activeClassroomId,
  students,
  teachers,
  users,
  subjects,
  userRole,
  onSelectClassroom,
  onOpenNewClassroom,
  onEditClassroom,
  onDeleteClassroom,
  onCreateTeacher,
  onToggleUserActive,
  onAddSubject,
  onAddSubjectTeacher,
  onRemoveSubjectTeacher,
}: ClassSubjectsViewProps) {
  const isAdmin = userRole === 'admin';

  // Teacher creation state
  const [teacherName, setTeacherName] = useState('');
  const [teacherEmail, setTeacherEmail] = useState('');
  const [teacherPassword, setTeacherPassword] = useState('teacher123');
  const [teacherSpec, setTeacherSpec] = useState('');
  const [teacherError, setTeacherError] = useState('');

  // Master subject addition
  const [newSubjectName, setNewSubjectName] = useState('');

  // Assign subject + teacher to class
  const [assignClassId, setAssignClassId] = useState(activeClassroomId);
  const [assignSubject, setAssignSubject] = useState(subjects[0]?.name ?? '');
  const [assignTeacher, setAssignTeacher] = useState(teachers[0]?.fullName ?? '');

  const userById = useMemo(() => {
    const map = new Map<string, UserAccount>();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

  const selectedAssignClass =
    classrooms.find((c) => c.id === assignClassId) ?? classrooms[0];

  const handleCreateTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    setTeacherError('');
    if (!isAdmin) return;
    if (!teacherName.trim() || !teacherEmail.trim()) return;
    const duplicate = users.some(
      (u) => u.email.toLowerCase() === teacherEmail.trim().toLowerCase()
    );
    if (duplicate) {
      setTeacherError('Bu elektron pochta allaqachon tizimda ro‘yxatdan o‘tgan.');
      return;
    }
    const createdId = onCreateTeacher({
      fullName: teacherName,
      email: teacherEmail,
      password: teacherPassword || 'teacher123',
      specialization: teacherSpec || 'Umumiy fanlar',
    });
    if (createdId) {
      setAssignTeacher(teacherName.trim());
      setTeacherName('');
      setTeacherEmail('');
      setTeacherPassword('teacher123');
      setTeacherSpec('');
    }
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newSubjectName.trim()) return;
    onAddSubject(newSubjectName);
    setAssignSubject(newSubjectName.trim());
    setNewSubjectName('');
  };

  const handleAssignClassSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !selectedAssignClass || !assignSubject.trim() || !assignTeacher.trim()) return;
    onAddSubjectTeacher(selectedAssignClass.id, assignSubject, assignTeacher);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Sinflar, o‘qituvchilar va fanlar boshqaruvi
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Sinflar yaratish, o‘qituvchi hisoblarini ochish va har bir sinfga fan biriktirish
          </p>
        </div>
        {isAdmin ? (
          <button
            type="button"
            onClick={onOpenNewClassroom}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Yangi sinf yaratish
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
            <Lock className="h-3.5 w-3.5" />
            Faqat Administrator o‘zgartirish kiritishi mumkin
          </span>
        )}
      </div>

      {/* Section 1: Classrooms Directory */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Sinflar jadvali</h2>
              <p className="text-xs text-slate-500">
                Jami {classrooms.length} ta sinf · Faol o‘quvchilar va baholash mezoni
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Sinf nomi</th>
                <th className="px-4 py-3">Daraja / Yil</th>
                <th className="px-4 py-3">Xona va smena</th>
                <th className="px-4 py-3">Sinf rahbari</th>
                <th className="px-4 py-3">Baholash mezoni</th>
                <th className="px-4 py-3 text-right">Faol / Arxiv</th>
                <th className="px-4 py-3 text-right">Fanlar</th>
                <th className="px-4 py-3 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classrooms.map((cls) => {
                const activeCount = students.filter(
                  (s) => s.classroomId === cls.id && s.status !== 'archived'
                ).length;
                const archivedCount = students.filter(
                  (s) => s.classroomId === cls.id && s.status === 'archived'
                ).length;
                const isSelected = cls.id === activeClassroomId;
                return (
                  <tr
                    key={cls.id}
                    className={`hover:bg-slate-50/80 ${isSelected ? 'bg-blue-50/30' : ''}`}
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <button
                        type="button"
                        onClick={() => onSelectClassroom(cls.id)}
                        className="text-left hover:text-blue-700"
                      >
                        {cls.name}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {cls.gradeLevel} ·{' '}
                      <span className="font-mono tabular-nums">{cls.academicYear}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {cls.roomNumber} · {cls.shift}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{cls.curator}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {GRADING_SCALE_META[cls.gradingScale ?? 'bsb-chsb'].shortLabel}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {activeCount}/{cls.capacity}
                      {archivedCount > 0 && (
                        <span className="ml-1 text-slate-400">({archivedCount} arxiv)</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {(cls.subjectTeachers ?? []).length} ta
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isAdmin ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditClassroom(cls)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label="Tahrirlash"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {classrooms.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteClassroom(cls.id)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              aria-label="O‘chirish"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Teachers Creation & Accounts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
            <UserPlus className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Yangi o‘qituvchi yaratish</h2>
              <p className="text-xs text-slate-500">
                O‘qituvchi profili va tizimga kirish hisobi birga yaratiladi
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateTeacher} className="space-y-3.5 p-5">
            {teacherError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {teacherError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                O‘qituvchi F.I.O.
              </label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Masalan: Kamoliddin Toshmatov"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Mutaxassisligi (fan yo‘nalishi)
              </label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={teacherSpec}
                onChange={(e) => setTeacherSpec(e.target.value)}
                placeholder="Masalan: Geografiya va Iqtisodiyot"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Kirish emaili
                </label>
                <input
                  type="email"
                  required
                  disabled={!isAdmin}
                  value={teacherEmail}
                  onChange={(e) => setTeacherEmail(e.target.value)}
                  placeholder="kamoliddin@sinfreja.uz"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Boshlang‘ich parol
                </label>
                <input
                  type="text"
                  required
                  disabled={!isAdmin}
                  value={teacherPassword}
                  onChange={(e) => setTeacherPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!isAdmin}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-45"
            >
              <Plus className="h-4 w-4" />
              O‘qituvchini qo‘shish
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-blue-700" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">O‘qituvchilar tarkibi</h2>
                <p className="text-xs text-slate-500">
                  Jami {teachers.length} nafar o‘qituvchi · Mutaxassislik va hisob holati
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                  <th className="px-4 py-2.5">O‘qituvchi F.I.O.</th>
                  <th className="px-4 py-2.5">Mutaxassislik</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5 text-right">Holati</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map((t) => {
                  const usr = userById.get(t.userId);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-slate-900">{t.fullName}</td>
                      <td className="px-4 py-2.5 text-slate-600">{t.specialization}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-500">
                        {usr?.email ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {usr && isAdmin ? (
                          <button
                            type="button"
                            onClick={() => onToggleUserActive(usr.id)}
                            className={`text-xs font-medium ${
                              usr.isActive ? 'text-emerald-700' : 'text-slate-400'
                            } hover:underline`}
                          >
                            {usr.isActive ? 'Faol' : 'Nofaol'}
                          </button>
                        ) : (
                          <span className={usr?.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                            {usr?.isActive ? 'Faol' : 'Nofaol'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Section 3: Subjects & Class-Subject Assignments */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Fanlar va sinfga o‘qituvchi biriktirish
              </h2>
              <p className="text-xs text-slate-500">
                Tanlangan sinf uchun mas’ul fan o‘qituvchilarini belgilang ({subjects.length} ta fan)
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateSubject} className="flex items-center gap-2">
            <input
              type="text"
              disabled={!isAdmin}
              value={newSubjectName}
              onChange={(e) => setNewSubjectName(e.target.value)}
              placeholder="Yangi fan nomi..."
              className="w-44 rounded-lg border border-slate-300 px-3 py-1.5 text-xs disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!isAdmin}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Fan qo‘shish
            </button>
          </form>
        </div>

        <form
          onSubmit={handleAssignClassSubject}
          className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Sinf</label>
            <select
              value={assignClassId}
              onChange={(e) => setAssignClassId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.roomNumber})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Fan</label>
            <input
              type="text"
              required
              disabled={!isAdmin}
              list="class-subjects-list"
              value={assignSubject}
              onChange={(e) => setAssignSubject(e.target.value)}
              placeholder="Fan tanlang..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
            />
            <datalist id="class-subjects-list">
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.name} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">O‘qituvchi</label>
            <input
              type="text"
              required
              disabled={!isAdmin}
              list="class-teachers-list"
              value={assignTeacher}
              onChange={(e) => setAssignTeacher(e.target.value)}
              placeholder="O‘qituvchini tanlang..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50 focus:border-blue-600 focus:outline-none"
            />
            <datalist id="class-teachers-list">
              {teachers.map((t) => (
                <option key={t.id} value={t.fullName} />
              ))}
            </datalist>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={!isAdmin}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" />
              Sinfga biriktirish
            </button>
          </div>
        </form>

        {selectedAssignClass && (
          <div>
            <div className="mb-2.5 text-xs font-semibold text-slate-700">
              {selectedAssignClass.name} fanlari va mas’ul o‘qituvchilari (
              {(selectedAssignClass.subjectTeachers ?? []).length} ta)
            </div>
            {(selectedAssignClass.subjectTeachers ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">Hozircha fan biriktirilmagan.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {(selectedAssignClass.subjectTeachers ?? []).map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900">
                        {st.subject}
                      </div>
                      <div className="truncate text-xs text-slate-500">{st.teacher}</div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onRemoveSubjectTeacher(selectedAssignClass.id, st.id)}
                        className="ml-2 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        aria-label={`${st.subject} biriktirishini olib tashlash`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
