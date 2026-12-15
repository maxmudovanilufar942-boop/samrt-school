import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AttendanceView } from './components/AttendanceView';
import { ClassSubjectsView } from './components/ClassSubjectsView';
import { ClassroomModal, ClassroomModalSaveExtras } from './components/ClassroomModal';
import { GradesView } from './components/GradesView';
import { HomeworkView } from './components/HomeworkView';
import { LayerStudioView } from './components/LayerStudioView';
import { LoginResult, LoginView } from './components/LoginView';
import { OverviewView } from './components/OverviewView';
import { ParentCabinetView } from './components/ParentCabinetView';
import { ReportsView } from './components/ReportsView';
import { SkillTestsView } from './components/SkillTestsView';
import { StudentCabinetView } from './components/StudentCabinetView';
import { StudentChatView } from './components/StudentChatView';
import { StudentsView } from './components/StudentsView';
import { TestAnswersView } from './components/TestAnswersView';
import { TimetableView } from './components/TimetableView';
import { useClassroomStore } from './hooks/useClassroomStore';
import { ActiveTab, Classroom, UserAccount, UserRole } from './types';
import {
  ACADEMIC_LEVEL_META,
  computeStudentPerformance,
  getEffectiveHomeworksForStudent,
} from './utils/grading';

const DEFAULT_HOME_TAB: Record<UserRole, ActiveTab> = {
  admin: 'overview',
  teacher: 'attendance',
  student: 'student_cabinet',
  parent: 'parent',
};

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}[] = [
  { id: 'overview', label: 'Umumiy ko‘rinish', Icon: LayoutDashboard, roles: ['admin', 'teacher'] },
  { id: 'classes', label: 'Sinflar va fanlar', Icon: Building2, roles: ['admin', 'teacher'] },
  { id: 'students', label: 'O‘quvchilar', Icon: Users, roles: ['admin', 'teacher'] },
  { id: 'attendance', label: 'Davomat jurnali', Icon: CalendarCheck, roles: ['admin', 'teacher'] },
  { id: 'timetable', label: 'Dars jadvali', Icon: CalendarDays, roles: ['admin', 'teacher', 'student', 'parent'] },
  { id: 'homework', label: 'Uy vazifalari', Icon: BookOpen, roles: ['admin', 'teacher', 'student'] },
  { id: 'grades', label: 'Baholar va daraja', Icon: Award, roles: ['admin', 'teacher', 'student', 'parent'] },
  { id: 'tests', label: 'Mahorat testlari', Icon: ClipboardCheck, roles: ['admin', 'teacher', 'student'] },
  { id: 'test_answers', label: 'Test javoblari', Icon: KeyRound, roles: ['admin', 'teacher', 'student', 'parent'] },
  { id: 'reports', label: 'Hisobotlar', Icon: BarChart3, roles: ['admin', 'teacher', 'parent'] },
  { id: 'student_cabinet', label: 'O‘quvchi kabineti', Icon: GraduationCap, roles: ['admin', 'student'] },
  { id: 'chat', label: 'Sinfdoshlar chati', Icon: MessageSquare, roles: ['student'] },
  { id: 'parent', label: 'Ota-ona kabineti', Icon: Bell, roles: ['admin', 'parent'] },
  { id: 'layers', label: 'Ko‘rgazmali qatlamlar', Icon: Layers, roles: ['admin', 'teacher'] },
];

export default function App() {
  const [authenticatedUser, setAuthenticatedUser] = useState<UserAccount | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('admin');

  const {
    state,
    activeClassroom,
    setActiveClassroomId,
    createTeacherAccount,
    toggleUserActive,
    addSubject,
    addClassroom,
    updateClassroom,
    setClassroomGradingScale,
    deleteClassroom,
    addSubjectTeacher,
    removeSubjectTeacher,
    addStudent,
    updateStudent,
    archiveStudent,
    restoreStudent,
    recordAttendanceForDate,
    setStudentAttendance,
    transferStudent,
    deleteStudent,
    addLesson,
    addLessonsBatch,
    updateLesson,
    deleteLesson,
    addHomework,
    updateHomework,
    updateHomeworkSubmission,
    deleteHomework,
    addGrade,
    updateGrade,
    deleteGrade,
    markNotificationRead,
    markAllNotificationsRead,
    addGraphic,
    updateGraphic,
    deleteGraphic,
    addPracticeTest,
    deletePracticeTest,
    submitTestAttempt,
    addTelegramBroadcast,
    updateTelegramConfig,
    updateMonthlyTestConfig,
    generateMonthlyTests,
    resetToDemo,
    syncError,
    retrySync,
  } = useClassroomStore({ authToken, userRole });

  const currentUser = useMemo(() => {
    if (!authenticatedUser) return null;
    const live = state.users.find((u) => u.id === authenticatedUser.id);
    if (live && !live.isActive) return null;
    return live ?? authenticatedUser;
  }, [authenticatedUser, state.users]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [classroomModalOpen, setClassroomModalOpen] = useState(false);
  const [editingClassroom, setEditingClassroom] = useState<Classroom | null>(null);
  const [isExited, setIsExited] = useState(false);
  const [activeTeacherName, setActiveTeacherName] = useState<string>('Olimjon Rahimov');
  const [activeParentStudentId, setActiveParentStudentId] = useState<string>('stu-1');
  const [openAddStudentNonce, setOpenAddStudentNonce] = useState(0);
  const [answerViewTarget, setAnswerViewTarget] = useState<{
    attemptId?: string;
    testId?: string;
  } | null>(null);

  useEffect(() => {
    if (currentUser) {
      if (currentUser.role !== 'admin') {
        setUserRole(currentUser.role);
        if (currentUser.role === 'teacher') {
          setActiveTeacherName(currentUser.fullName);
        }
        if (currentUser.linkedStudentId) {
          setActiveParentStudentId(currentUser.linkedStudentId);
        }
      }
    }
  }, [currentUser]);

  const availableTeachers = useMemo(() => {
    const set = new Set<string>();
    for (const t of state.teachers) {
      if (t.fullName.trim()) set.add(t.fullName.trim());
    }
    for (const cls of state.classrooms) {
      for (const st of cls.subjectTeachers ?? []) {
        if (st.teacher.trim()) set.add(st.teacher.trim());
      }
    }
    for (const lesson of state.lessons) {
      if (lesson.teacher.trim()) set.add(lesson.teacher.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.teachers, state.classrooms, state.lessons]);

  const unreadNotificationsCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );

  const handleLoginSuccess = ({ user, token }: LoginResult) => {
    setAuthenticatedUser(user);
    setAuthToken(token);
    setUserRole(user.role);
    if (user.role === 'teacher') {
      setActiveTeacherName(user.fullName);
    }
    if (user.linkedStudentId) {
      setActiveParentStudentId(user.linkedStudentId);
    } else if (state.students[0]?.id) {
      setActiveParentStudentId(state.students[0].id);
    }
    setActiveTab(DEFAULT_HOME_TAB[user.role]);
  };

  const handleLogoutToLogin = () => {
    setAuthenticatedUser(null);
    setAuthToken(null);
    setSidebarOpen(false);
  };

  const handleOpenAddStudent = (classroomId?: string) => {
    if (classroomId) {
      setActiveClassroomId(classroomId);
    }
    setActiveTab('students');
    setOpenAddStudentNonce((n) => n + 1);
  };

  const handleSessionChange = (role: UserRole, teacherName?: string) => {
    if (currentUser?.role !== 'admin') return;
    setUserRole(role);
    if (role === 'teacher') {
      setActiveTeacherName(teacherName ?? availableTeachers[0] ?? 'Olimjon Rahimov');
    } else if (role === 'parent') {
      setActiveTab('parent');
    } else if (role === 'student') {
      setActiveTab('student_cabinet');
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (!currentUser || isExited) return;

      if (document.querySelector('[role="dialog"]')) return;

      if (sidebarOpen) {
        event.preventDefault();
        setSidebarOpen(false);
        return;
      }

      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement
      ) {
        activeEl.blur();
        return;
      }

      const homeTab: ActiveTab =
        userRole === 'student'
          ? 'student_cabinet'
          : userRole === 'parent'
            ? 'parent'
            : 'overview';

      event.preventDefault();
      if (activeTab !== homeTab) {
        setActiveTab(homeTab);
      } else {
        setIsExited(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentUser, isExited, sidebarOpen, activeTab, userRole]);

  const classActiveStudents = useMemo(
    () =>
      state.students.filter(
        (s) => s.classroomId === activeClassroom.id && s.status !== 'archived'
      ),
    [state.students, activeClassroom.id]
  );

  const classAllStudents = useMemo(
    () => state.students.filter((s) => s.classroomId === activeClassroom.id),
    [state.students, activeClassroom.id]
  );

  const classLessons = useMemo(
    () => state.lessons.filter((l) => l.classroomId === activeClassroom.id),
    [state.lessons, activeClassroom.id]
  );

  const classHomeworks = useMemo(
    () => state.homeworks.filter((h) => h.classroomId === activeClassroom.id),
    [state.homeworks, activeClassroom.id]
  );

  const classGrades = useMemo(
    () => state.grades.filter((g) => g.classroomId === activeClassroom.id),
    [state.grades, activeClassroom.id]
  );

  const classGraphics = useMemo(
    () => state.graphics.filter((g) => g.classroomId === activeClassroom.id),
    [state.graphics, activeClassroom.id]
  );

  const systemSummary = useMemo(() => {
    const activeStudentsList = state.students.filter((s) => s.status !== 'archived');
    const archivedCount = state.students.length - activeStudentsList.length;

    const attendanceBase =
      state.attendanceRecords.length > 0
        ? state.attendanceRecords
        : activeStudentsList.map((s) => ({ status: s.attendance }));
    const attended = attendanceBase.filter(
      (a) => a.status === 'keldi' || a.status === 'kechikdi'
    ).length;
    const globalAttendancePct =
      attendanceBase.length > 0 ? Math.round((attended / attendanceBase.length) * 100) : 0;

    const validGrades = state.grades.filter((g) => g.maxScore > 0);
    const globalGradeAvgPct =
      validGrades.length > 0
        ? Math.round(
            validGrades.reduce((sum, g) => sum + (g.score / g.maxScore) * 100, 0) /
              validGrades.length
          )
        : 0;

    return {
      totalClasses: state.classrooms.length,
      totalTeachers: state.teachers.length,
      activeStudents: activeStudentsList.length,
      archivedStudents: archivedCount,
      globalAttendancePct,
      globalGradeAvgPct,
    };
  }, [state.students, state.attendanceRecords, state.grades, state.classrooms.length, state.teachers.length]);

  const handleSaveClassroom = (
    data: Omit<Classroom, 'id'>,
    existingId?: string,
    extras?: ClassroomModalSaveExtras
  ) => {
    if (existingId) {
      updateClassroom(existingId, data);
      return;
    }

    const newClassroomId = addClassroom(data);
    if (!extras) return;

    const today = new Date().toISOString().slice(0, 10);

    extras.newStudents.forEach((entry, idx) => {
      addStudent({
        classroomId: newClassroomId,
        fullName: entry.fullName,
        studentCode: `O-${Math.floor(100 + Math.random() * 900)}`,
        birthYear: 2011,
        status: 'active',
        parentPhone: entry.parentPhone,
        attendance: 'keldi',
        averageGrade: 4.5,
        seatRow: Math.min(6, Math.floor(idx / 2) + 1),
        seatCol: (idx % 4) + 1,
        notes: '',
        historyPreserved: true,
      });
    });

    extras.transferStudentIds.forEach((stuId) => {
      const st = state.students.find((s) => s.id === stuId);
      if (!st || st.classroomId === newClassroomId) return;
      const fromCls = state.classrooms.find((c) => c.id === st.classroomId);
      const stGrades = state.grades.filter(
        (g) => g.studentId === st.id && g.classroomId === st.classroomId
      );
      const effHws = getEffectiveHomeworksForStudent(st, state.homeworks);
      const perf = computeStudentPerformance(
        st,
        stGrades,
        effHws,
        fromCls?.gradingScale ?? 'bsb-chsb'
      );
      const hwCompleted = effHws.filter(
        (h) => h.submissions[st.id]?.status === 'topshirdi'
      ).length;

      transferStudent({
        studentId: st.id,
        targetClassroomId: newClassroomId,
        preserveHistory: extras.preserveTransferHistory,
        reason: `${data.name} yangi sinfiga biriktirildi`,
        transferredAt: today,
        snapshot: {
          percent: perf.percent,
          formattedScore: perf.formattedScore,
          levelLabel: ACADEMIC_LEVEL_META[perf.level].label,
          gradesCount: stGrades.length,
          homeworksCompleted: hwCompleted,
          attendance: st.attendance,
        },
      });
    });
  };

  const handleExportJson = () => {
    const payload = {
      classroom: activeClassroom,
      students: classAllStudents,
      attendanceRecords: state.attendanceRecords.filter((a) => a.classId === activeClassroom.id),
      lessons: classLessons,
      homeworks: classHomeworks,
      grades: classGrades,
      transfers: state.transfers.filter(
        (t) => t.fromClassroomId === activeClassroom.id || t.toClassroomId === activeClassroom.id
      ),
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClassroom.name.toLowerCase().replace(/\s+/g, '-')}-hisobot.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!currentUser) {
    return (
      <LoginView
        users={state.users}
        classrooms={state.classrooms}
        students={state.students}
        teachers={state.teachers}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  const visibleNavItems = NAV_ITEMS.filter((item) => item.roles.includes(userRole));
  const effectiveTab: ActiveTab = visibleNavItems.some((item) => item.id === activeTab)
    ? activeTab
    : DEFAULT_HOME_TAB[userRole];
  const activeNavTitle =
    NAV_ITEMS.find((item) => item.id === effectiveTab)?.label ?? 'Umumiy ko‘rinish';

  if (isExited) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center space-y-5">
          <div className="space-y-2">
            <img
              src="/assets/aistudio/download_33c849a7.webp"
              alt="Smart School logotipi"
              className="mx-auto h-14 w-auto rounded-xl bg-[#28192E] object-contain shadow-sm ring-1 ring-slate-200"
            />
            <p className="text-xs font-medium text-slate-500">Smart School · {activeClassroom.name}</p>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Sahifadan chiqildi
            </h1>
            <p className="text-sm text-slate-600">
              Barcha sinf xonalari, dars jadvali, davomat va baholar ma’lumotlari saqlangan.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => setIsExited(false)}
              className="inline-flex items-center justify-center rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              Sahifaga qaytish
            </button>
            <button
              type="button"
              onClick={() => {
                setIsExited(false);
                handleLogoutToLogin();
              }}
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Login sahifasiga o‘tish
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeUserDisplay =
    userRole === 'teacher' ? activeTeacherName : currentUser.fullName;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/aistudio/download_33c849a7.webp"
              alt="Smart School logotipi"
              className="h-10 w-auto shrink-0 rounded-lg bg-[#28192E] object-contain shadow-sm ring-1 ring-slate-200"
            />
            <span className="truncate text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Smart School
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Menyuni yopish"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {(userRole === 'admin' || userRole === 'teacher') && (
            <div>
              <div className="mb-2 flex items-center justify-between px-2">
                <span className="text-xs font-semibold text-slate-500">Sinf xonalari</span>
                {userRole === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingClassroom(null);
                      setClassroomModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Yangi
                  </button>
                )}
              </div>

              <div className="space-y-1">
                {state.classrooms.map((cls) => {
                  const isSelected = cls.id === activeClassroom.id;
                  const count = state.students.filter(
                    (s) => s.classroomId === cls.id && s.status !== 'archived'
                  ).length;
                  const teacherSubjectsInClass =
                    userRole === 'teacher'
                      ? (cls.subjectTeachers ?? [])
                          .filter(
                            (st) =>
                              st.teacher.trim().toLowerCase() ===
                              activeTeacherName.trim().toLowerCase()
                          )
                          .map((st) => st.subject)
                      : [];
                  return (
                    <div
                      key={cls.id}
                      className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors ${
                        isSelected
                          ? 'bg-blue-50 text-blue-800 font-medium'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveClassroomId(cls.id);
                          setSidebarOpen(false);
                        }}
                        className="flex flex-1 flex-col text-left min-w-0"
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="truncate">{cls.name}</span>
                          <span className="ml-2 font-mono text-xs tabular-nums text-slate-500">
                            {cls.roomNumber} · {count}
                          </span>
                        </div>
                        {userRole === 'teacher' && (
                          <span className="truncate text-[10px] font-normal text-slate-500">
                            {teacherSubjectsInClass.length > 0
                              ? teacherSubjectsInClass.join(', ')
                              : 'Fan biriktirilmagan'}
                          </span>
                        )}
                      </button>
                      {userRole === 'admin' && state.classrooms.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteClassroom(cls.id)}
                          className="ml-1.5 hidden rounded p-1 text-slate-400 hover:bg-white hover:text-red-700 group-hover:inline-flex"
                          aria-label={`${cls.name} sinfini o‘chirish`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className={userRole === 'admin' || userRole === 'teacher' ? 'border-t border-slate-200 pt-4' : ''}>
            <span className="mb-2 block px-2 text-xs font-semibold text-slate-500">
              Boshqaruv bo‘limlari
            </span>
            <nav className="space-y-1">
              {visibleNavItems.map(({ id, label, Icon }) => {
                const isActive = activeTab === id;
                const showUnread = id === 'parent' && unreadNotificationsCount > 0;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      if (id !== 'test_answers') {
                        setAnswerViewTarget(null);
                      }
                      setActiveTab(id);
                      setSidebarOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 font-medium text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{label}</span>
                    </span>
                    {showUnread && (
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          isActive ? 'text-blue-200' : 'text-blue-700'
                        }`}
                      >
                        {unreadNotificationsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {currentUser.role === 'admin' && (
            <div className="border-t border-slate-200 pt-4 space-y-2.5">
              <span className="flex items-center gap-1.5 px-2 text-xs font-semibold text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                Administrator ko‘rish rejimi
              </span>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    ['admin', 'Admin'],
                    ['teacher', 'O‘qituvchi'],
                    ['student', 'O‘quvchi'],
                    ['parent', 'Ota-ona'],
                  ] as const
                ).map(([roleKey, roleLabel]) => (
                  <button
                    key={roleKey}
                    type="button"
                    onClick={() => {
                      handleSessionChange(roleKey);
                      setSidebarOpen(false);
                    }}
                    className={`rounded-md py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      userRole === roleKey
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {roleLabel}
                  </button>
                ))}
              </div>

              {userRole === 'teacher' && (
                <select
                  value={activeTeacherName}
                  onChange={(e) => setActiveTeacherName(e.target.value)}
                  aria-label="Faol o‘qituvchini tanlash"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  {availableTeachers.map((teacher) => (
                    <option key={teacher} value={teacher}>
                      {teacher}
                    </option>
                  ))}
                </select>
              )}

              {(userRole === 'parent' || userRole === 'student') && state.students.length > 0 && (
                <select
                  value={activeParentStudentId}
                  onChange={(e) => setActiveParentStudentId(e.target.value)}
                  aria-label="O‘quvchini tanlash"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  {state.students
                    .filter((s) => s.status !== 'archived')
                    .map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName}
                      </option>
                    ))}
                </select>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 p-4 space-y-2">
          <div className="px-1 text-xs">
            <div className="truncate font-semibold text-slate-900">{activeUserDisplay}</div>
            <div className="truncate text-[11px] text-slate-500">{currentUser.email}</div>
          </div>
          <button
            type="button"
            onClick={handleLogoutToLogin}
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
          >
            <span className="inline-flex items-center gap-2">
              <LogOut className="h-3.5 w-3.5" />
              Login sahifasiga chiqish
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setIsExited(true);
            }}
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
          >
            <span>Sahifadan chiqish</span>
            <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
              Esc
            </kbd>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Menyuni ochish"
            >
              <Menu className="h-4 w-4" />
            </button>
            <img
              src="/assets/aistudio/download_33c849a7.webp"
              alt="Smart School logotipi"
              className="h-9 w-auto shrink-0 rounded-lg bg-[#28192E] object-contain shadow-sm ring-1 ring-slate-200 lg:hidden"
            />
            <span className="truncate text-sm font-semibold text-slate-900 whitespace-nowrap">
              {activeClassroom.name} · {activeNavTitle}
            </span>
          </div>

          <nav className="hidden xl:flex items-center gap-6 text-sm font-medium text-slate-600">
            {userRole === 'admin' || userRole === 'teacher' ? (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('classes')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'classes' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Sinflar va fanlar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('students')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'students' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  O‘quvchilar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('attendance')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'attendance' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Davomat
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('grades')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'grades' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Baholar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'reports' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Hisobotlar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tests')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'tests' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Testlar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('test_answers')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'test_answers'
                      ? 'text-slate-900 underline underline-offset-4'
                      : ''
                  }`}
                >
                  Javoblar
                </button>
              </>
            ) : userRole === 'student' ? (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('student_cabinet')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'student_cabinet'
                      ? 'text-slate-900 underline underline-offset-4'
                      : ''
                  }`}
                >
                  Kabinetim
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('timetable')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'timetable' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Dars jadvali
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('homework')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'homework' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Uy vazifalari
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('grades')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'grades' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Baholar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tests')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'tests' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Testlar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('test_answers')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'test_answers'
                      ? 'text-slate-900 underline underline-offset-4'
                      : ''
                  }`}
                >
                  Javoblar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'chat' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Chat
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('parent')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'parent' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Ota-ona kabineti
                  {unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('timetable')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'timetable' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Dars jadvali
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('grades')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'grades' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Baholar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('test_answers')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'test_answers'
                      ? 'text-slate-900 underline underline-offset-4'
                      : ''
                  }`}
                >
                  Test javoblari
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'reports' ? 'text-slate-900 underline underline-offset-4' : ''
                  }`}
                >
                  Hisobotlar
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('grades')}
              className={`inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0 ${
                activeTab === 'grades' ? 'ring-2 ring-blue-600/30' : ''
              }`}
            >
              <Award className="h-4 w-4" />
              eMaktab Tabel va Jurnal
            </button>
          </nav>

          <div className="shrink-0">
            {userRole === 'admin' ? (
              <button
                type="button"
                onClick={() => {
                  setEditingClassroom(null);
                  setClassroomModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Yangi sinf xonasi
              </button>
            ) : userRole === 'teacher' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenAddStudent()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  O‘quvchi qo‘shish
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab(effectiveTab === 'grades' ? 'attendance' : 'grades')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  {effectiveTab === 'grades' ? (
                    <>
                      <CalendarCheck className="h-3.5 w-3.5" />
                      Davomat kiritish
                    </>
                  ) : (
                    <>
                      <Award className="h-3.5 w-3.5" />
                      Baho qo‘yish
                    </>
                  )}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleLogoutToLogin}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                Chiqish
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6">
          {syncError && (
            <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={retrySync}
                className="rounded-md border border-amber-300 bg-white px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 whitespace-nowrap"
              >
                Qayta ulanish
              </button>
            </div>
          )}

          {effectiveTab !== 'overview' && (userRole === 'admin' || userRole === 'teacher') && (
            <div className="no-print mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Bosh sahifaga qaytish
                <kbd className="ml-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                  Esc
                </kbd>
              </button>
            </div>
          )}

          {effectiveTab === 'overview' && (
            <OverviewView
              classroom={activeClassroom}
              allClassrooms={state.classrooms}
              students={classActiveStudents}
              allStudents={state.students}
              userRole={userRole}
              lessons={classLessons}
              homeworks={classHomeworks}
              allHomeworks={state.homeworks}
              grades={classGrades}
              transfers={state.transfers}
              systemSummary={systemSummary}
              onNavigate={setActiveTab}
              onSelectClassroom={setActiveClassroomId}
              onEditClassroom={() => {
                setEditingClassroom(activeClassroom);
                setClassroomModalOpen(true);
              }}
              onSetAttendance={setStudentAttendance}
              onAddSubjectTeacher={addSubjectTeacher}
              onRemoveSubjectTeacher={removeSubjectTeacher}
              onExportJson={handleExportJson}
              onResetDemo={resetToDemo}
              canAddStudent={
                userRole === 'admin' ||
                (userRole === 'teacher' &&
                  (activeClassroom.curator.trim().toLowerCase() ===
                    activeTeacherName.trim().toLowerCase() ||
                    (activeClassroom.subjectTeachers ?? []).some(
                      (st) =>
                        st.teacher.trim().toLowerCase() ===
                        activeTeacherName.trim().toLowerCase()
                    )))
              }
              onOpenAddStudent={() => handleOpenAddStudent(activeClassroom.id)}
            />
          )}

          {effectiveTab === 'classes' && (
            <ClassSubjectsView
              classrooms={state.classrooms}
              activeClassroomId={activeClassroom.id}
              students={state.students}
              teachers={state.teachers}
              users={state.users}
              subjects={state.subjects}
              userRole={userRole}
              onSelectClassroom={(id) => setActiveClassroomId(id)}
              onOpenNewClassroom={() => {
                setEditingClassroom(null);
                setClassroomModalOpen(true);
              }}
              onEditClassroom={(cls) => {
                setEditingClassroom(cls);
                setClassroomModalOpen(true);
              }}
              onDeleteClassroom={deleteClassroom}
              onCreateTeacher={createTeacherAccount}
              onToggleUserActive={toggleUserActive}
              onAddSubject={addSubject}
              onAddSubjectTeacher={addSubjectTeacher}
              onRemoveSubjectTeacher={removeSubjectTeacher}
            />
          )}

          {effectiveTab === 'students' && (
            <StudentsView
              classroom={activeClassroom}
              allClassrooms={state.classrooms}
              students={classAllStudents}
              allStudents={state.students}
              homeworks={classHomeworks}
              allHomeworks={state.homeworks}
              grades={classGrades}
              allGrades={state.grades}
              transfers={state.transfers}
              onAddStudent={addStudent}
              onUpdateStudent={updateStudent}
              onArchiveStudent={archiveStudent}
              onRestoreStudent={restoreStudent}
              onSetAttendance={setStudentAttendance}
              onTransferStudent={transferStudent}
              onDeleteStudent={deleteStudent}
              userRole={userRole}
              activeTeacherName={activeTeacherName}
              openAddNonce={openAddStudentNonce}
            />
          )}

          {effectiveTab === 'attendance' && (
            <AttendanceView
              classrooms={state.classrooms}
              activeClassroomId={activeClassroom.id}
              students={state.students}
              attendanceRecords={state.attendanceRecords}
              userRole={userRole}
              activeUserName={activeUserDisplay}
              activeTeacherName={activeTeacherName}
              onRecordAttendance={recordAttendanceForDate}
              onOpenAddStudent={(classId) => handleOpenAddStudent(classId)}
            />
          )}

          {effectiveTab === 'timetable' && (
            <TimetableView
              classroom={activeClassroom}
              lessons={classLessons}
              allLessons={state.lessons}
              homeworks={classHomeworks}
              canEdit={userRole === 'admin' || userRole === 'teacher'}
              onAddLesson={addLesson}
              onAddLessonsBatch={addLessonsBatch}
              onUpdateLesson={updateLesson}
              onDeleteLesson={deleteLesson}
              onAddSubjectTeacher={addSubjectTeacher}
            />
          )}

          {effectiveTab === 'homework' && (
            <HomeworkView
              classroom={activeClassroom}
              students={classActiveStudents}
              homeworks={classHomeworks}
              onAddHomework={addHomework}
              onUpdateHomework={updateHomework}
              onUpdateSubmission={updateHomeworkSubmission}
              onDeleteHomework={deleteHomework}
            />
          )}

          {effectiveTab === 'grades' && (
            <GradesView
              classroom={activeClassroom}
              allClassrooms={state.classrooms}
              students={classAllStudents}
              grades={classGrades}
              homeworks={classHomeworks}
              allHomeworks={state.homeworks}
              userRole={userRole}
              activeTeacherName={activeTeacherName}
              availableTeachers={availableTeachers}
              canSwitchRole={currentUser.role === 'admin'}
              restrictedStudentId={
                userRole === 'student' || userRole === 'parent'
                  ? activeParentStudentId
                  : undefined
              }
              onSelectClassroom={setActiveClassroomId}
              onChangeSession={handleSessionChange}
              onChangeGradingScale={(scale) =>
                setClassroomGradingScale(activeClassroom.id, scale)
              }
              onAddGrade={addGrade}
              onUpdateGrade={updateGrade}
              onDeleteGrade={deleteGrade}
            />
          )}

          {effectiveTab === 'tests' && (
            <SkillTestsView
              classroom={activeClassroom}
              classrooms={state.classrooms}
              students={state.students}
              practiceTests={state.practiceTests}
              testAttempts={state.testAttempts}
              monthlyTestConfig={state.monthlyTestConfig}
              userRole={userRole}
              activeUserName={activeUserDisplay}
              restrictedStudentId={userRole === 'student' ? activeParentStudentId : undefined}
              onSubmitAttempt={submitTestAttempt}
              onAddTest={addPracticeTest}
              onDeleteTest={deletePracticeTest}
              onUpdateMonthlyTestConfig={updateMonthlyTestConfig}
              onGenerateMonthlyTests={generateMonthlyTests}
              onOpenAnswers={(attemptId, testId) => {
                setAnswerViewTarget({ attemptId, testId });
                setActiveTab('test_answers');
              }}
            />
          )}

          {effectiveTab === 'test_answers' && (
            <TestAnswersView
              classrooms={state.classrooms}
              students={state.students}
              practiceTests={state.practiceTests}
              testAttempts={state.testAttempts}
              userRole={userRole}
              restrictedStudentId={
                userRole === 'student' || userRole === 'parent'
                  ? activeParentStudentId
                  : undefined
              }
              initialAttemptId={answerViewTarget?.attemptId}
              initialTestId={answerViewTarget?.testId}
              onBackToTests={() => setActiveTab('tests')}
              onBackToParent={() => setActiveTab('parent')}
            />
          )}

          {effectiveTab === 'reports' && (
            <ReportsView
              classrooms={state.classrooms}
              activeClassroom={activeClassroom}
              students={state.students}
              attendanceRecords={state.attendanceRecords}
              grades={state.grades}
              homeworks={state.homeworks}
              telegramLogs={state.telegramLogs}
              telegramConfig={state.telegramConfig}
              authToken={authToken}
              onSendTelegramBroadcast={addTelegramBroadcast}
              onUpdateTelegramConfig={updateTelegramConfig}
              restrictedStudentId={
                userRole === 'parent' ? activeParentStudentId : undefined
              }
            />
          )}

          {effectiveTab === 'student_cabinet' && (
            <StudentCabinetView
              student={
                state.students.find((s) => s.id === activeParentStudentId) ??
                state.students[0] ??
                null
              }
              allStudents={state.students}
              classrooms={state.classrooms}
              grades={state.grades}
              homeworks={state.homeworks}
              lessons={state.lessons}
              attendanceRecords={state.attendanceRecords}
              notifications={state.notifications}
              canSwitchStudent={currentUser.role === 'admin'}
              onSelectStudentId={setActiveParentStudentId}
              onMarkNotificationRead={markNotificationRead}
              onOpenChat={() => setActiveTab('chat')}
            />
          )}

          {effectiveTab === 'chat' &&
            (() => {
              const chatStudent =
                state.students.find(
                  (s) => s.id === activeParentStudentId && s.status !== 'archived'
                ) ??
                state.students.find((s) => s.status !== 'archived') ??
                null;
              const chatClassroom =
                state.classrooms.find((c) => c.id === chatStudent?.classroomId) ??
                activeClassroom;
              const allActiveStudents = state.students.filter((s) => s.status !== 'archived');
              const scopedClassmates = allActiveStudents.filter(
                (s) => s.classroomId === chatClassroom.id
              );
              const scopedMessages = state.chatMessages.filter(
                (m) => m.classroomId === chatClassroom.id && m.channelId !== 'all:students'
              );

              return (
                <StudentChatView
                  authToken={authToken}
                  isAdminPreview={currentUser.role === 'admin'}
                  classroom={chatClassroom}
                  allClassrooms={state.classrooms}
                  activeStudent={chatStudent}
                  allStudents={allActiveStudents}
                  onSelectStudentId={setActiveParentStudentId}
                  fallbackClassmates={scopedClassmates}
                  fallbackMessages={scopedMessages}
                />
              );
            })()}

          {effectiveTab === 'parent' && (
            <ParentCabinetView
              classrooms={state.classrooms}
              students={state.students}
              grades={state.grades}
              homeworks={state.homeworks}
              notifications={state.notifications}
              selectedStudentId={activeParentStudentId}
              canSwitchStudent={currentUser.role === 'admin'}
              onSelectStudentId={setActiveParentStudentId}
              onMarkNotificationRead={markNotificationRead}
              onMarkAllRead={markAllNotificationsRead}
            />
          )}

          {effectiveTab === 'layers' && (
            <LayerStudioView
              classroom={activeClassroom}
              students={classActiveStudents}
              graphics={classGraphics}
              onAddGraphic={addGraphic}
              onUpdateGraphic={updateGraphic}
              onDeleteGraphic={deleteGraphic}
            />
          )}
        </main>
      </div>

      <ClassroomModal
        isOpen={classroomModalOpen}
        editingClassroom={editingClassroom}
        existingStudents={state.students}
        existingClassrooms={state.classrooms}
        onClose={() => setClassroomModalOpen(false)}
        onSave={handleSaveClassroom}
      />
    </div>
  );
}
