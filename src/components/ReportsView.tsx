import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookCheck,
  Bot,
  CalendarRange,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  MessageCircle,
  Printer,
  RotateCcw,
  Send,
  Settings,
  Users,
} from 'lucide-react';
import {
  AssessmentType,
  AttendanceRecord,
  Classroom,
  GradeRecord,
  Homework,
  Student,
  TelegramBroadcastLog,
  TelegramConfig,
} from '../types';
import {
  ASSESSMENT_TYPE_LABELS,
  compareGradesRealOrder,
  computeBsbChsbBreakdown,
  formatScoreInScale,
  normalizeAssessmentType,
  percentToBsbGrade5,
} from '../utils/grading';
import {
  buildClassroomTelegramReport,
  buildPerClassroomTelegramReports,
} from '../utils/telegramReports';

interface ReportsViewProps {
  classrooms: Classroom[];
  activeClassroom: Classroom;
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  grades: GradeRecord[];
  homeworks: Homework[];
  telegramLogs?: TelegramBroadcastLog[];
  telegramConfig?: TelegramConfig;
  authToken?: string | null;
  onSendTelegramBroadcast?: (data: { groupLink: string; message: string }) => void;
  onUpdateTelegramConfig?: (patch: Partial<TelegramConfig>) => void;
  restrictedStudentId?: string;
}

interface TrendPoint {
  date: string;
  avgPercent: number;
  count: number;
}

export function ReportsView({
  classrooms,
  activeClassroom,
  students,
  attendanceRecords,
  grades,
  homeworks,
  telegramLogs = [],
  telegramConfig,
  authToken,
  onSendTelegramBroadcast,
  onUpdateTelegramConfig,
  restrictedStudentId,
}: ReportsViewProps) {
  const restrictedStudent = useMemo(
    () => (restrictedStudentId ? students.find((s) => s.id === restrictedStudentId) ?? null : null),
    [restrictedStudentId, students]
  );

  const [startDate, setStartDate] = useState('2026-09-01');
  const [endDate, setEndDate] = useState('2026-12-31');
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>(
    restrictedStudent?.classroomId ?? activeClassroom.id
  );
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<'all' | AssessmentType>('all');
  const [selectedQuarter, setSelectedQuarter] = useState<'all' | 1 | 2 | 3 | 4>('all');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    restrictedStudentId ?? 'all'
  );
  const [archiveFilter, setArchiveFilter] = useState<'all' | 'active' | 'archived'>('all');

  const effectiveClassroomId = restrictedStudent?.classroomId ?? selectedClassroomId;
  const effectiveStudentId = restrictedStudentId ?? selectedStudentId;
  const effectiveArchiveFilter = restrictedStudentId ? 'all' : archiveFilter;

  const classroomMap = useMemo(() => {
    const map = new Map<string, Classroom>();
    for (const cls of classrooms) map.set(cls.id, cls);
    return map;
  }, [classrooms]);

  const studentMap = useMemo(() => {
    const map = new Map<string, Student>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const availableStudents = useMemo(() => {
    return students.filter((s) => {
      if (restrictedStudentId && s.id !== restrictedStudentId) return false;
      if (effectiveClassroomId !== 'all' && s.classroomId !== effectiveClassroomId) return false;
      const stStatus = s.status ?? 'active';
      if (effectiveArchiveFilter !== 'all' && stStatus !== effectiveArchiveFilter) return false;
      return true;
    });
  }, [students, restrictedStudentId, effectiveClassroomId, effectiveArchiveFilter]);

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const cls of classrooms) {
      if (effectiveClassroomId !== 'all' && cls.id !== effectiveClassroomId) continue;
      for (const st of cls.subjectTeachers ?? []) set.add(st.subject);
    }
    for (const g of grades) {
      if (restrictedStudentId && g.studentId !== restrictedStudentId) continue;
      if (effectiveClassroomId !== 'all' && g.classroomId !== effectiveClassroomId) continue;
      set.add(g.subject);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [classrooms, grades, effectiveClassroomId, restrictedStudentId]);

  const filteredStudents = useMemo(() => {
    return availableStudents.filter(
      (s) => effectiveStudentId === 'all' || s.id === effectiveStudentId
    );
  }, [availableStudents, effectiveStudentId]);

  const filteredStudentIds = useMemo(
    () => new Set(filteredStudents.map((s) => s.id)),
    [filteredStudents]
  );

  const filteredGrades = useMemo(() => {
    return grades
      .filter((g) => {
        if (effectiveClassroomId !== 'all' && g.classroomId !== effectiveClassroomId) return false;
        if (effectiveStudentId !== 'all' && g.studentId !== effectiveStudentId) return false;
        if (effectiveArchiveFilter !== 'all' && !filteredStudentIds.has(g.studentId)) return false;
        if (
          selectedSubject !== 'all' &&
          g.subject.trim().toLowerCase() !== selectedSubject.trim().toLowerCase()
        ) {
          return false;
        }
        if (selectedType !== 'all' && normalizeAssessmentType(g.assessmentType) !== selectedType) {
          return false;
        }
        if (selectedQuarter !== 'all' && (g.quarter ?? 2) !== selectedQuarter) {
          return false;
        }
        if (startDate && g.date < startDate) return false;
        if (endDate && g.date > endDate) return false;
        return true;
      })
      .sort(compareGradesRealOrder);
  }, [
    grades,
    effectiveClassroomId,
    effectiveStudentId,
    effectiveArchiveFilter,
    filteredStudentIds,
    selectedSubject,
    selectedType,
    selectedQuarter,
    startDate,
    endDate,
  ]);

  const filteredHomeworks = useMemo(() => {
    return homeworks.filter((hw) => {
      if (effectiveClassroomId !== 'all' && hw.classroomId !== effectiveClassroomId) return false;
      if (
        selectedSubject !== 'all' &&
        hw.subject.trim().toLowerCase() !== selectedSubject.trim().toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [homeworks, effectiveClassroomId, selectedSubject]);

  const attendanceStats = useMemo(() => {
    const matchingRecords = attendanceRecords.filter((r) => {
      if (effectiveClassroomId !== 'all' && r.classId !== effectiveClassroomId) return false;
      if (effectiveStudentId !== 'all' && r.studentId !== effectiveStudentId) return false;
      if (effectiveArchiveFilter !== 'all' && !filteredStudentIds.has(r.studentId)) return false;
      if (startDate && r.lessonDate < startDate) return false;
      if (endDate && r.lessonDate > endDate) return false;
      return true;
    });

    let keldi = 0;
    let kechikdi = 0;
    let sababli = 0;
    let kelmadi = 0;

    if (matchingRecords.length > 0) {
      for (const r of matchingRecords) {
        if (r.status === 'keldi') keldi += 1;
        else if (r.status === 'kechikdi') kechikdi += 1;
        else if (r.status === 'sababli') sababli += 1;
        else kelmadi += 1;
      }
    } else {
      for (const s of filteredStudents) {
        if (s.attendance === 'keldi') keldi += 1;
        else if (s.attendance === 'kechikdi') kechikdi += 1;
        else if (s.attendance === 'sababli') sababli += 1;
        else kelmadi += 1;
      }
    }

    const total = keldi + kechikdi + sababli + kelmadi;
    const presentPercent = total > 0 ? Math.round(((keldi + kechikdi) / total) * 100) : 0;
    const keldiPct = total > 0 ? Math.round((keldi / total) * 100) : 0;
    const kechikdiPct = total > 0 ? Math.round((kechikdi / total) * 100) : 0;
    const sababliPct = total > 0 ? Math.round((sababli / total) * 100) : 0;
    const kelmadiPct = total > 0 ? Math.max(0, 100 - keldiPct - kechikdiPct - sababliPct) : 0;
    return {
      total,
      keldi,
      kechikdi,
      sababli,
      kelmadi,
      presentPercent,
      keldiPct,
      kechikdiPct,
      sababliPct,
      kelmadiPct,
      datedRecordsCount: matchingRecords.length,
    };
  }, [
    attendanceRecords,
    filteredStudents,
    filteredStudentIds,
    effectiveClassroomId,
    effectiveStudentId,
    effectiveArchiveFilter,
    startDate,
    endDate,
  ]);

  const gradeSummary = useMemo(() => {
    const valid = filteredGrades.filter((g) => g.maxScore > 0);
    if (valid.length === 0) {
      return {
        count: 0,
        avgPercent: 0,
        grade5Label: '—',
        subjectsCount: 0,
        fbAvg10: null as number | null,
        bsbAvg50: null as number | null,
        chsbAvg40: null as number | null,
      };
    }

    const breakdown = computeBsbChsbBreakdown(
      valid,
      [],
      undefined,
      undefined,
      selectedQuarter === 'all' ? undefined : selectedQuarter
    );

    const avgPercent =
      breakdown.possibleBall > 0
        ? breakdown.percent
        : Math.round(valid.reduce((sum, g) => sum + (g.score / g.maxScore) * 100, 0) / valid.length);
    const uniqueSubjects = new Set(valid.map((g) => g.subject)).size;
    return {
      count: valid.length,
      avgPercent,
      grade5Label: `${percentToBsbGrade5(avgPercent)} baho`,
      subjectsCount: uniqueSubjects,
      fbAvg10: breakdown.fbScore,
      bsbAvg50: breakdown.bsbScore,
      chsbAvg40: breakdown.chsbScore,
    };
  }, [filteredGrades, selectedQuarter]);

  const homeworkStats = useMemo(() => {
    let expected = 0;
    let done = 0;
    for (const hw of filteredHomeworks) {
      const targetStudents =
        effectiveStudentId !== 'all'
          ? filteredStudents
          : students.filter((s) => s.classroomId === hw.classroomId);
      for (const st of targetStudents) {
        expected += 1;
        const sub = hw.submissions[st.id];
        if (sub && (sub.status === 'topshirdi' || sub.status === 'tekshirilmoqda')) {
          done += 1;
        }
      }
    }
    const percent = expected > 0 ? Math.round((done / expected) * 100) : 0;
    return { expected, done, percent };
  }, [filteredHomeworks, filteredStudents, effectiveStudentId, students]);

  const trendPoints: TrendPoint[] = useMemo(() => {
    const byDate = new Map<string, { sumPct: number; count: number }>();
    for (const g of filteredGrades) {
      if (g.maxScore <= 0) continue;
      const pct = (g.score / g.maxScore) * 100;
      const prev = byDate.get(g.date) ?? { sumPct: 0, count: 0 };
      byDate.set(g.date, { sumPct: prev.sumPct + pct, count: prev.count + 1 });
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({
        date,
        avgPercent: Math.round(v.sumPct / v.count),
        count: v.count,
      }));
  }, [filteredGrades]);

  const subjectBreakdown = useMemo(() => {
    const bySub = new Map<string, GradeRecord[]>();
    for (const g of filteredGrades) {
      if (g.maxScore <= 0) continue;
      const list = bySub.get(g.subject) ?? [];
      list.push(g);
      bySub.set(g.subject, list);
    }
    return Array.from(bySub.entries())
      .map(([subject, list]) => {
        const b = computeBsbChsbBreakdown(
          list,
          [],
          undefined,
          undefined,
          selectedQuarter === 'all' ? undefined : selectedQuarter
        );
        return {
          subject,
          avgPercent: b.percent,
          count: list.length,
          fbScore: b.fbScore,
          bsbScore: b.bsbScore,
          chsbScore: b.chsbScore,
        };
      })
      .sort((a, b) => b.avgPercent - a.avgPercent);
  }, [filteredGrades, selectedQuarter]);

  const handleResetFilters = () => {
    setStartDate('2026-09-01');
    setEndDate('2026-12-31');
    setSelectedClassroomId(restrictedStudent?.classroomId ?? activeClassroom.id);
    setSelectedSubject('all');
    setSelectedType('all');
    setSelectedQuarter('all');
    setSelectedStudentId(restrictedStudentId ?? 'all');
    setArchiveFilter('all');
  };

  const formatTypeDisplay = (g: GradeRecord) => {
    const t = normalizeAssessmentType(g.assessmentType);
    if (t === 'bsb') return `${g.bsbNumber ?? 1}-BSB`;
    return ASSESSMENT_TYPE_LABELS[t];
  };

  const handleExportCsv = () => {
    const header = [
      'Sana',
      'Chorak',
      'Sinf',
      'O‘quvchi',
      'Holat',
      'Fan',
      'BSB/CHSB turi',
      'Ball',
      'Maksimal ball',
      'Foiz',
      '5-ballik baho',
      'Izoh',
    ];
    const rows = filteredGrades.map((g) => {
      const clsName = classroomMap.get(g.classroomId)?.name ?? g.classroomId;
      const stObj = studentMap.get(g.studentId);
      const stName = stObj?.fullName ?? 'O‘quvchi';
      const stStatus = stObj?.status === 'archived' ? 'Arxivlangan' : 'Faol';
      const pctNum = g.maxScore > 0 ? Math.round((g.score / g.maxScore) * 100) : 0;
      return [
        g.date,
        `${g.quarter ?? 2}-chorak`,
        clsName,
        stName,
        stStatus,
        g.subject,
        formatTypeDisplay(g),
        String(g.score),
        String(g.maxScore),
        `${pctNum}%`,
        String(percentToBsbGrade5(pctNum)),
        g.comment ?? '',
      ];
    });
    const csvLines = [header, ...rows].map((cols) =>
      cols.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(',')
    );
    const blob = new Blob([`\uFEFF${csvLines.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bsb-chsb-hisobot-${startDate}-${endDate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const activeScale =
    effectiveClassroomId !== 'all'
      ? (classroomMap.get(effectiveClassroomId)?.gradingScale ?? 'bsb-chsb')
      : 'bsb-chsb';

  // SVG chart coordinates
  const svgW = 640;
  const svgH = 220;
  const padL = 42;
  const padR = 24;
  const padT = 22;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const plottedPoints = trendPoints.map((pt, idx) => {
    const x =
      trendPoints.length === 1
        ? padL + plotW / 2
        : padL + (idx / (trendPoints.length - 1)) * plotW;
    const y = padT + plotH - (pt.avgPercent / 100) * plotH;
    return { ...pt, x, y };
  });

  const linePath =
    plottedPoints.length > 0
      ? plottedPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';

  const areaPath =
    plottedPoints.length > 1
      ? `${linePath} L ${plottedPoints[plottedPoints.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${plottedPoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const scopeLabel =
    effectiveClassroomId === 'all'
      ? 'Barcha sinflar'
      : (classroomMap.get(effectiveClassroomId)?.name ?? 'Sinf');

  const defaultGroupLink = 'https://t.me/+wdDxU7Cz7rJlMDk6';
  const effectiveConfig: TelegramConfig = useMemo(() => {
    return {
      botToken: telegramConfig?.botToken ?? '',
      chatId: telegramConfig?.chatId ?? '@sinfreja_maktab_9a',
      groupLink: telegramConfig?.groupLink || defaultGroupLink,
      autoDispatchEnabled: telegramConfig?.autoDispatchEnabled ?? true,
      dispatchTime: telegramConfig?.dispatchTime || '08:00',
      dispatchMode: telegramConfig?.dispatchMode ?? 'per_class',
      includeAttendance: telegramConfig?.includeAttendance ?? true,
      includeGrades: telegramConfig?.includeGrades ?? true,
      includeAbsentees: telegramConfig?.includeAbsentees ?? true,
      lastDispatchedDate: telegramConfig?.lastDispatchedDate,
    };
  }, [telegramConfig]);

  const getTashkentNow = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
    return {
      dateStr: `${get('year')}-${get('month')}-${get('day')}`,
      timeStr: `${String(Number(get('hour')) % 24).padStart(2, '0')}:${String(Number(get('minute')) % 60).padStart(2, '0')}`,
    };
  };

  const [tashkentNow, setTashkentNow] = useState(getTashkentNow);
  useEffect(() => {
    const timer = setInterval(() => {
      setTashkentNow(getTashkentNow());
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  const todayStr = tashkentNow.dateStr;
  const [dispatchMode, setDispatchMode] = useState<'per_class' | 'single'>(
    effectiveConfig.dispatchMode ?? 'per_class'
  );
  const [telegramModalOpen, setTelegramModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [telegramGroup, setTelegramGroup] = useState(effectiveConfig.groupLink);
  const [telegramNotice, setTelegramNotice] = useState<{
    kind: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [isSendingDirect, setIsSendingDirect] = useState(false);
  const [serverStatus, setServerStatus] = useState<{
    serverBotTokenConfigured: boolean;
    serverChatIdConfigured: boolean;
  }>({ serverBotTokenConfigured: false, serverChatIdConfigured: false });

  // Settings form states
  const [formBotToken, setFormBotToken] = useState(effectiveConfig.botToken);
  const [formChatId, setFormChatId] = useState(effectiveConfig.chatId);
  const [formGroupLink, setFormGroupLink] = useState(effectiveConfig.groupLink);
  const [formDispatchTime, setFormDispatchTime] = useState(effectiveConfig.dispatchTime);
  const [formDispatchMode, setFormDispatchMode] = useState<'per_class' | 'single'>(
    effectiveConfig.dispatchMode ?? 'per_class'
  );
  const [formAutoDispatchEnabled, setFormAutoDispatchEnabled] = useState(
    effectiveConfig.autoDispatchEnabled
  );
  const [formIncludeAttendance, setFormIncludeAttendance] = useState(
    effectiveConfig.includeAttendance
  );
  const [formIncludeGrades, setFormIncludeGrades] = useState(effectiveConfig.includeGrades);
  const [formIncludeAbsentees, setFormIncludeAbsentees] = useState(
    effectiveConfig.includeAbsentees
  );
  const [showToken, setShowToken] = useState(false);
  const [showBotFatherHelp, setShowBotFatherHelp] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isDetectingChats, setIsDetectingChats] = useState(false);
  const [detectedChats, setDetectedChats] = useState<
    Array<{ id: string; title: string; username?: string; type: string }>
  >([]);
  const [detectStatus, setDetectStatus] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    setTelegramGroup(effectiveConfig.groupLink);
  }, [effectiveConfig.groupLink]);

  useEffect(() => {
    if (effectiveConfig.dispatchMode) {
      setDispatchMode(effectiveConfig.dispatchMode);
    }
  }, [effectiveConfig.dispatchMode]);

  useEffect(() => {
    if (!authToken || restrictedStudentId) return;
    let active = true;
    fetch('/api/telegram/status', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { serverBotTokenConfigured?: boolean; serverChatIdConfigured?: boolean } | null) => {
        if (!active || !data) return;
        setServerStatus({
          serverBotTokenConfigured: Boolean(data.serverBotTokenConfigured),
          serverChatIdConfigured: Boolean(data.serverChatIdConfigured),
        });
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, [authToken, restrictedStudentId]);

  const maskedBotToken = useMemo(() => {
    const t = effectiveConfig.botToken?.trim();
    if (!t) {
      return serverStatus.serverBotTokenConfigured ? 'Serverda sozlangan' : null;
    }
    if (t.length <= 8) return '••••••••';
    return `${t.slice(0, 4)}••••••••${t.slice(-4)}`;
  }, [effectiveConfig.botToken, serverStatus.serverBotTokenConfigured]);

  const perClassroomReports = useMemo(() => {
    return buildPerClassroomTelegramReports({
      classrooms,
      students,
      attendanceRecords,
      grades,
      homeworks,
      config: effectiveConfig,
      dateLabel: todayStr,
      startDate,
      endDate,
      quarter: selectedQuarter,
      subject: selectedSubject,
    });
  }, [
    classrooms,
    students,
    attendanceRecords,
    grades,
    homeworks,
    effectiveConfig,
    todayStr,
    startDate,
    endDate,
    selectedQuarter,
    selectedSubject,
  ]);

  const singleScopeReport = useMemo(() => {
    if (effectiveClassroomId !== 'all') {
      const targetCls = classroomMap.get(effectiveClassroomId);
      if (targetCls) {
        return buildClassroomTelegramReport({
          classroom: targetCls,
          students,
          attendanceRecords,
          grades,
          homeworks,
          config: effectiveConfig,
          dateLabel: todayStr,
          startDate,
          endDate,
          quarter: selectedQuarter,
          subject: selectedSubject,
        }).text;
      }
    }

    const lines: string[] = [
      `🏫 *Smart School: Umumiy Maktab Hisoboti* 📊`,
      `📅 Sana: ${todayStr}`,
      `👥 Qamrov: ${scopeLabel}`,
      '',
    ];

    if (effectiveConfig.includeAttendance) {
      lines.push(`✅ *Davomat ko‘rsatkichi:* ${attendanceStats.presentPercent}% qatnashish`);
      lines.push(
        `• Keldi: ${attendanceStats.keldi} | Kechikdi: ${attendanceStats.kechikdi} | Sababli: ${attendanceStats.sababli} | Kelmadi: ${attendanceStats.kelmadi}`
      );
      lines.push('');
    }

    if (effectiveConfig.includeGrades) {
      lines.push(
        `📚 *BSB / CHSB O‘zlashtirish:* ${gradeSummary.avgPercent}% (${gradeSummary.grade5Label})`
      );
      lines.push(`• Jami baholar: ${gradeSummary.count} ta qayd`);
      lines.push('');
    }

    if (effectiveConfig.includeAbsentees && attendanceStats.kelmadi > 0) {
      lines.push(`⚠️ *Sababsiz kelmaganlar:* ${attendanceStats.kelmadi} nafar o‘quvchi`);
      lines.push('');
    }

    lines.push(`🤖 _Maktab ma'muriyati_`);
    return lines.join('\n');
  }, [
    effectiveClassroomId,
    classroomMap,
    students,
    attendanceRecords,
    grades,
    homeworks,
    effectiveConfig,
    todayStr,
    startDate,
    endDate,
    selectedQuarter,
    selectedSubject,
    scopeLabel,
    attendanceStats,
    gradeSummary,
  ]);

  const telegramMessageText = useMemo(() => {
    if (dispatchMode === 'per_class' && perClassroomReports.length > 0) {
      return perClassroomReports.map((r) => r.text).join('\n\n━━━━━━━━━━━━━━\n\n');
    }
    return singleScopeReport;
  }, [dispatchMode, perClassroomReports, singleScopeReport]);

  const handleOpenSettings = () => {
    setFormBotToken(effectiveConfig.botToken);
    setFormChatId(effectiveConfig.chatId);
    setFormGroupLink(effectiveConfig.groupLink);
    setFormDispatchTime(effectiveConfig.dispatchTime);
    setFormDispatchMode(effectiveConfig.dispatchMode ?? dispatchMode);
    setFormAutoDispatchEnabled(effectiveConfig.autoDispatchEnabled);
    setFormIncludeAttendance(effectiveConfig.includeAttendance);
    setFormIncludeGrades(effectiveConfig.includeGrades);
    setFormIncludeAbsentees(effectiveConfig.includeAbsentees);
    setShowToken(false);
    setShowBotFatherHelp(false);
    setSaveSuccess(false);
    setTestStatus(null);
    setDetectedChats([]);
    setDetectStatus(null);
    setSettingsModalOpen(true);
  };

  const handleSaveSettings = () => {
    const cleanedChatId = formChatId.trim();
    const patch: Partial<TelegramConfig> = {
      botToken: formBotToken.trim(),
      chatId: cleanedChatId || (serverStatus.serverChatIdConfigured ? '' : '@sinfreja_maktab_9a'),
      groupLink: formGroupLink.trim() || defaultGroupLink,
      dispatchTime: formDispatchTime || '08:00',
      dispatchMode: formDispatchMode,
      autoDispatchEnabled: formAutoDispatchEnabled,
      includeAttendance: formIncludeAttendance,
      includeGrades: formIncludeGrades,
      includeAbsentees: formIncludeAbsentees,
    };
    setDispatchMode(formDispatchMode);
    onUpdateTelegramConfig?.(patch);
    setSaveSuccess(true);
    setTimeout(() => {
      setSaveSuccess(false);
      setSettingsModalOpen(false);
    }, 1100);
  };

  const handleDetectChats = async () => {
    if (!authToken) {
      setDetectStatus('Guruhlarni aniqlash uchun tizimga kirilgan bo‘lishi kerak.');
      return;
    }
    setIsDetectingChats(true);
    setDetectStatus(null);
    setDetectedChats([]);
    try {
      const res = await fetch('/api/telegram/detect-chats', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ botToken: formBotToken.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        botUsername?: string;
        chats?: Array<{ id: string; title: string; username?: string; type: string }>;
      };
      if (!res.ok || !data.ok) {
        setDetectStatus(data.error || 'Bot guruhlarini aniqlab bo‘lmadi.');
        return;
      }
      const list = data.chats ?? [];
      setDetectedChats(list);
      if (list.length === 0) {
        setDetectStatus(
          `Bot (@${data.botUsername || 'bot'}) tasdiqlandi, lekin hali guruh xabari topilmadi. Botni guruhga qo‘shing va guruhga bitta xabar yozing, so‘ng qayta bosing.`
        );
      } else {
        if (!formChatId.trim() || formChatId.trim() === '@sinfreja_maktab_9a') {
          setFormChatId(list[0].id);
        }
        setDetectStatus(
          `Bot (@${data.botUsername || 'bot'}) ${list.length} ta guruhda topildi — quyidan tanlang:`
        );
      }
    } catch {
      setDetectStatus('Telegram API bilan bog‘lanishda tarmoq xatoligi yuz berdi.');
    } finally {
      setIsDetectingChats(false);
    }
  };

  const handleSendTestMessage = async () => {
    setIsTesting(true);
    setTestStatus(null);
    try {
      const targetGroup = formGroupLink.trim() || defaultGroupLink;
      const testMsg = `🧪 *Smart School: Test Hisoboti* 🔔\n📅 Sana: ${todayStr} (Sinov)\n🏫 Rejim: ${
        formDispatchMode === 'per_class' ? 'Har bir sinf alohida xabar' : scopeLabel
      }\n⚙️ Telegram Bot va avtomatik yuborish jadvali (${formDispatchTime}) tekshirildi!\n\n🤖 _Smart School Bot_`;

      let apiDelivered = false;
      let apiError: string | null = null;
      if (authToken) {
        try {
          const res = await fetch('/api/telegram/broadcast', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
              groupLink: targetGroup,
              chatId: formChatId.trim(),
              botToken: formBotToken.trim(),
              mode: 'single',
              message: testMsg,
            }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            directApiSuccess?: boolean;
            directApiError?: string | null;
            error?: string;
          };
          apiDelivered = Boolean(res.ok && data.directApiSuccess);
          apiError = data.directApiError || data.error || null;
        } catch {
          apiError = 'Server bilan aloqa o‘rnatilmadi.';
        }
      }

      if (navigator?.clipboard) {
        navigator.clipboard.writeText(testMsg).catch(() => {});
      }

      if (apiDelivered) {
        setTestStatus({
          type: 'success',
          message: `Test xabari Telegram guruhiga (${formChatId.trim() || targetGroup}) haqiqatdan yuborildi!`,
        });
      } else {
        setTestStatus({
          type: 'error',
          message:
            apiError ||
            'Bot token yoki guruh Chat ID to‘liq sozlanmagan. Guruh Chat ID ni aniqlab qayta sinab ko‘ring.',
        });
      }
    } catch (err: unknown) {
      setTestStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Test xabarini jo‘natishda xatolik yuz berdi.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleDispatchTelegram = async () => {
    setIsSendingDirect(true);
    setTelegramNotice(null);
    const targetGroup = telegramGroup || effectiveConfig.groupLink;
    const isPerClass = dispatchMode === 'per_class' && perClassroomReports.length > 0;

    if (navigator?.clipboard) {
      navigator.clipboard.writeText(telegramMessageText).catch(() => {});
    }

    let apiOk = false;
    let sentCount = 0;
    let totalCount = isPerClass ? perClassroomReports.length : 1;
    let apiError: string | null = null;

    if (authToken) {
      try {
        const res = await fetch('/api/telegram/broadcast', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(
            isPerClass
              ? {
                  groupLink: targetGroup,
                  chatId: effectiveConfig.chatId,
                  botToken: effectiveConfig.botToken,
                  mode: 'per_class',
                  messages: perClassroomReports.map((r) => ({
                    classroomId: r.classroomId,
                    classroomName: r.classroomName,
                    text: r.text,
                  })),
                }
              : {
                  groupLink: targetGroup,
                  chatId: effectiveConfig.chatId,
                  botToken: effectiveConfig.botToken,
                  mode: 'single',
                  message: singleScopeReport,
                }
          ),
        });
        const data = (await res.json().catch(() => ({}))) as {
          directApiSuccess?: boolean;
          directApiError?: string | null;
          sentCount?: number;
          totalCount?: number;
          error?: string;
        };
        apiOk = Boolean(res.ok && data.directApiSuccess);
        sentCount = data.sentCount ?? 0;
        totalCount = data.totalCount ?? totalCount;
        apiError = data.directApiError || data.error || null;
      } catch {
        apiError = 'Serverga ulanishda xatolik yuz berdi.';
      }
    } else {
      onSendTelegramBroadcast?.({
        groupLink: targetGroup,
        message: telegramMessageText,
      });
    }

    setIsSendingDirect(false);

    if (apiOk) {
      if (isPerClass) {
        onSendTelegramBroadcast?.({
          groupLink: `${targetGroup} (${sentCount} ta sinf alohida)`,
          message: telegramMessageText,
        });
      }
      setTelegramNotice({
        kind: 'success',
        text: isPerClass
          ? `${sentCount} ta sinf hisoboti Telegram guruhiga alohida-alohida xabar qilib yuborildi!`
          : 'Hisobot Telegram guruhiga muvaffaqiyatli yuborildi!',
      });
    } else {
      setTelegramNotice({
        kind: 'warning',
        text: apiError
          ? `Telegram API xatosi: ${apiError}. Hisobot matni buferga nusxalandi — sozlamalardan Bot Token va raqamli Guruh Chat ID ni tekshiring.`
          : 'Hisobot matni buferga nusxalandi. To‘g‘ridan-to‘g‘ri guruhga tashlash uchun Bot & Vaqt sozlamalarida token va Guruh Chat ID ni kiriting.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            BSB / CHSB hisobotlari va tahliliy ko‘rsatkichlar
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {scopeLabel} · Davr: <span className="font-mono tabular-nums">{startDate}</span> –{' '}
            <span className="font-mono tabular-nums">{endDate}</span>
            {selectedQuarter !== 'all' ? ` · ${selectedQuarter}-chorak` : ''}
            {selectedSubject !== 'all' ? ` · Fan: ${selectedSubject}` : ''}
            {selectedType !== 'all' ? ` · Turi: ${ASSESSMENT_TYPE_LABELS[selectedType]}` : ''}
            {effectiveStudentId !== 'all'
              ? ` · O‘quvchi: ${studentMap.get(effectiveStudentId)?.fullName ?? ''}`
              : ''}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {!restrictedStudentId && (
            <button
              type="button"
              onClick={handleDispatchTelegram}
              disabled={isSendingDirect}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              {isSendingDirect ? 'Yuborilmoqda...' : 'Telegram guruhga yuborish'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredGrades.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            CSV yuklab olish
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            PDF / Chop etish
          </button>
        </div>
      </div>

      {/* Telegram Live Group Sync Card */}
      {!restrictedStudentId && (
      <section className="no-print rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50/70 via-white to-slate-50 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white">
                <Send className="h-4 w-4" />
              </span>
              <h2 className="text-base font-semibold text-slate-900">
                Telegram guruhga hisobotlarni avtomatik joylash
              </h2>
              {effectiveConfig.autoDispatchEnabled ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Avtomatik faol ({effectiveConfig.dispatchTime})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  <Clock className="h-3 w-3" />
                  Avtomatik reja o‘chirilgan
                </span>
              )}
            </div>

            <p className="text-xs text-slate-600">
              Biriktirilgan guruh:{' '}
              <a
                href={effectiveConfig.groupLink}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono font-medium text-blue-700 underline hover:text-blue-900"
              >
                {effectiveConfig.groupLink}
              </a>
              {' · '}
              <span className="text-slate-500">Chat ID:</span>{' '}
              <span className="font-mono font-medium text-slate-800">{effectiveConfig.chatId}</span>
            </p>

            {/* Status pills row */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              {maskedBotToken ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800 font-medium">
                  <Bot className="h-3.5 w-3.5 text-emerald-600" />
                  Bot API: <span className="font-mono text-[11px] font-bold">{maskedBotToken}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-800 font-medium">
                  <ExternalLink className="h-3.5 w-3.5 text-amber-600" />
                  Havola va clipboard orqali (Bot token kiritilmagan)
                </span>
              )}

              <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-blue-800 font-medium">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                Vaqti: <span className="font-mono font-bold">{effectiveConfig.dispatchTime}</span>
                <span className="text-[11px] text-blue-600 font-normal">
                  {effectiveConfig.autoDispatchEnabled
                    ? `(Har kuni Toshkent vaqti · Hozir ${tashkentNow.timeStr})`
                    : '(Nofaol)'}
                </span>
              </span>

              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600">
                <span className="font-semibold text-slate-700">Tarkib:</span>
                {effectiveConfig.includeAttendance && <span className="text-emerald-700">Davomat</span>}
                {effectiveConfig.includeAttendance && effectiveConfig.includeGrades && <span>·</span>}
                {effectiveConfig.includeGrades && <span className="text-blue-700">BSB/CHSB</span>}
                {effectiveConfig.includeAbsentees && <span>·</span>}
                {effectiveConfig.includeAbsentees && <span className="text-amber-700">Kelmaganlar</span>}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-medium text-slate-500">Yuborish usuli:</span>
              <button
                type="button"
                onClick={() => setDispatchMode('per_class')}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  dispatchMode === 'per_class'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Alohida sinflar bo‘yicha ({perClassroomReports.length} ta sinf)
              </button>
              <button
                type="button"
                onClick={() => setDispatchMode('single')}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  dispatchMode === 'single'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Faqat tanlangan sinf ({scopeLabel})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDispatchTelegram}
              disabled={isSendingDirect}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              {isSendingDirect
                ? 'Yuborilmoqda...'
                : dispatchMode === 'per_class'
                  ? `Barcha sinflarni alohida yuborish (${perClassroomReports.length})`
                  : 'Hisobotni hozir guruhga tashlash'}
            </button>
            <a
              href={`https://t.me/share/url?url=${encodeURIComponent(effectiveConfig.groupLink)}&text=${encodeURIComponent(telegramMessageText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3.5 py-2 text-xs font-medium text-blue-800 hover:bg-blue-50 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Telegramda ochish & Ulashish
            </a>
            <button
              type="button"
              onClick={() => setTelegramModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Xabarni ko‘rish
            </button>
            <button
              type="button"
              onClick={handleOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5 text-blue-700" />
              Bot & Vaqt sozlamalari
            </button>
          </div>
        </div>

        {telegramNotice && (
          <div
            className={`mt-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs ${
              telegramNotice.kind === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            <span className="flex items-center gap-1.5 font-medium">
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  telegramNotice.kind === 'success' ? 'text-emerald-700' : 'text-amber-700'
                }`}
              />
              {telegramNotice.text}
            </span>
            {telegramNotice.kind === 'success' ? (
              <a
                href={effectiveConfig.groupLink}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline hover:text-emerald-950 shrink-0"
              >
                Guruhni ko‘rish &rarr;
              </a>
            ) : (
              <button
                type="button"
                onClick={handleOpenSettings}
                className="font-semibold underline hover:text-amber-950 shrink-0 text-left"
              >
                Bot & Chat ID ni sozlash &rarr;
              </button>
            )}
          </div>
        )}

        {telegramLogs && telegramLogs.length > 0 && (
          <div className="mt-4 border-t border-slate-200/80 pt-3">
            <div className="mb-2 text-[11px] font-semibold text-slate-500">
              So‘nggi tashlangan hisobotlar jurnali ({telegramLogs.length} ta):
            </div>
            <div className="space-y-1.5">
              {telegramLogs.slice(0, 3).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-lg border border-slate-200/60 bg-white/80 px-3 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2 truncate min-w-0">
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      {log.sentAt}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="truncate text-slate-700 font-medium">{log.groupLink}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <Check className="h-3 w-3" />
                      Guruhga yetkazildi
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      )}

      {/* Filter Bar */}
      <section className="no-print rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <CalendarRange className="h-3.5 w-3.5 text-slate-500" />
            Hisobot filtrlari
          </span>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <RotateCcw className="h-3 w-3" />
            Filtrlarni tiklash
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Boshlanish sanasi</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Tugash sanasi</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">BSB / CHSB turi</label>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as 'all' | AssessmentType)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">Barcha turlar</option>
              <option value="fb">Kunlik / FB (1–10 ball)</option>
              <option value="bsb">BSB (Bob summativ)</option>
              <option value="chsb">CHSB (Choraklik)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Chorak</label>
            <select
              value={selectedQuarter === 'all' ? 'all' : String(selectedQuarter)}
              onChange={(e) => {
                const v = e.target.value;
                setSelectedQuarter(v === 'all' ? 'all' : (Number(v) as 1 | 2 | 3 | 4));
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">Barcha choraklar</option>
              <option value="1">1-chorak</option>
              <option value="2">2-chorak</option>
              <option value="3">3-chorak</option>
              <option value="4">4-chorak</option>
            </select>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {!restrictedStudentId && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Sinf</label>
              <select
                value={effectiveClassroomId}
                onChange={(e) => {
                  setSelectedClassroomId(e.target.value);
                  setSelectedStudentId('all');
                  setSelectedSubject('all');
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="all">Barcha sinflar</option>
                {classrooms.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} ({cls.roomNumber})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Fan</label>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">Barcha fanlar</option>
              {availableSubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
          {!restrictedStudentId && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">O‘quvchi</label>
                <select
                  value={effectiveStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">Barcha o‘quvchilar</option>
                  {availableStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName}
                      {st.status === 'archived' ? ' (Arxiv)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  O‘quvchi holati
                </label>
                <select
                  value={effectiveArchiveFilter}
                  onChange={(e) => {
                    setArchiveFilter(e.target.value as 'all' | 'active' | 'archived');
                    setSelectedStudentId('all');
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">Faol va arxivlangan</option>
                  <option value="active">Faqat faol</option>
                  <option value="archived">Faqat arxivlangan</option>
                </select>
              </div>
            </>
          )}
        </div>
      </section>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Davomat ko‘rsatkichi</span>
            <Users className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-3 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {attendanceStats.presentPercent}%
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {attendanceStats.keldi} keldi · {attendanceStats.kechikdi} kechikdi ·{' '}
            {attendanceStats.sababli} sababli · {attendanceStats.kelmadi} kelmadi
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>BSB / CHSB o‘zlashtirish</span>
            <Award className="h-4 w-4 text-blue-700" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {gradeSummary.avgPercent}%
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              ({gradeSummary.grade5Label})
            </span>
          </div>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-500">
            FB: {gradeSummary.fbAvg10 ?? '—'}/10 · BSB: {gradeSummary.bsbAvg50 ?? '—'}/50 · CHSB:{' '}
            {gradeSummary.chsbAvg40 ?? '—'}/40
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Baholar hajmi</span>
            <BarChart3 className="h-4 w-4 text-slate-600" />
          </div>
          <div className="mt-3 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {gradeSummary.count}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {gradeSummary.subjectsCount} ta fan kesimida qayd
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Uy vazifalari bajarilishi</span>
            <BookCheck className="h-4 w-4 text-blue-700" />
          </div>
          <div className="mt-3 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {homeworkStats.percent}%
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {homeworkStats.done} / {homeworkStats.expected} ta topshirilgan
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Grade Dynamics SVG Line Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Baholar dinamikasi</h2>
              <p className="text-xs text-slate-500">
                Kunlik FB (1–10), BSB va CHSB natijalari bo‘yicha foiz dinamikasi
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {trendPoints.length} ta sana nuqtasi
            </span>
          </div>

          {trendPoints.length === 0 ? (
            <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
              Tanlangan filtrlar bo‘yicha baholar dinamikasi ma’lumoti topilmadi.
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="h-56 w-full min-w-[440px]"
                role="img"
                aria-label="Baholar dinamikasi diagrammasi"
              >
                <defs>
                  <linearGradient id="gradeTrendArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {[0, 25, 50, 75, 100].map((tick) => {
                  const y = padT + plotH - (tick / 100) * plotH;
                  return (
                    <g key={tick}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={svgW - padR}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeDasharray={tick === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="#64748B"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {tick}%
                      </text>
                    </g>
                  );
                })}

                {areaPath && <path d={areaPath} fill="url(#gradeTrendArea)" />}
                {plottedPoints.length > 1 && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#1D4ED8"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {plottedPoints.map((pt) => (
                  <g key={pt.date}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="5"
                      fill="#FFFFFF"
                      stroke="#1D4ED8"
                      strokeWidth="2.5"
                    />
                    <text
                      x={pt.x}
                      y={Math.max(12, pt.y - 10)}
                      textAnchor="middle"
                      fill="#0F172A"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pt.avgPercent}%
                    </text>
                    <text
                      x={pt.x}
                      y={svgH - 10}
                      textAnchor="middle"
                      fill="#475569"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pt.date.slice(5)}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          )}
        </section>

        {/* Attendance Breakdown & Subject Averages */}
        <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Davomat ulushi</h2>
              <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700">
                {attendanceStats.presentPercent}% qatnashdi
              </span>
            </div>

            <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100">
              {attendanceStats.keldiPct > 0 && (
                <div
                  className="bg-emerald-600"
                  style={{ width: `${attendanceStats.keldiPct}%` }}
                  title={`Keldi: ${attendanceStats.keldi}`}
                />
              )}
              {attendanceStats.kechikdiPct > 0 && (
                <div
                  className="bg-amber-500"
                  style={{ width: `${attendanceStats.kechikdiPct}%` }}
                  title={`Kechikdi: ${attendanceStats.kechikdi}`}
                />
              )}
              {attendanceStats.sababliPct > 0 && (
                <div
                  className="bg-blue-600"
                  style={{ width: `${attendanceStats.sababliPct}%` }}
                  title={`Sababli: ${attendanceStats.sababli}`}
                />
              )}
              {attendanceStats.kelmadiPct > 0 && (
                <div
                  className="bg-red-600"
                  style={{ width: `${attendanceStats.kelmadiPct}%` }}
                  title={`Kelmadi: ${attendanceStats.kelmadi}`}
                />
              )}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-slate-500">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" />
                  Keldi
                </div>
                <div className="mt-1 font-mono font-semibold tabular-nums text-slate-900">
                  {attendanceStats.keldi} ({attendanceStats.keldiPct}%)
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-slate-500">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  Kechikdi
                </div>
                <div className="mt-1 font-mono font-semibold tabular-nums text-slate-900">
                  {attendanceStats.kechikdi} ({attendanceStats.kechikdiPct}%)
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-slate-500">
                  <span className="h-2 w-2 rounded-full bg-blue-600" />
                  Sababli
                </div>
                <div className="mt-1 font-mono font-semibold tabular-nums text-slate-900">
                  {attendanceStats.sababli} ({attendanceStats.sababliPct}%)
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-slate-500">
                  <span className="h-2 w-2 rounded-full bg-red-600" />
                  Kelmadi
                </div>
                <div className="mt-1 font-mono font-semibold tabular-nums text-slate-900">
                  {attendanceStats.kelmadi} ({attendanceStats.kelmadiPct}%)
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              Fanlar kesimidagi BSB / CHSB natijasi
            </h3>
            {subjectBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500">Fanlar bo‘yicha baholar topilmadi.</p>
            ) : (
              <div className="space-y-2.5">
                {subjectBreakdown.map((item) => (
                  <div key={item.subject} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {item.subject}{' '}
                        <span className="text-slate-400">({item.count} ta)</span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {item.avgPercent}% · {formatScoreInScale(item.avgPercent, activeScale)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          item.avgPercent >= 86
                            ? 'bg-emerald-600'
                            : item.avgPercent >= 66
                              ? 'bg-blue-600'
                              : item.avgPercent >= 30
                                ? 'bg-amber-500'
                                : 'bg-red-600'
                        }`}
                        style={{ width: `${item.avgPercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Filtered Records Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 p-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Filtrlangan baholar ro‘yxati
            </h2>
            <p className="text-xs text-slate-500">
              CSV eksporti va chop etish uchun tayyor BSB / CHSB jadvali
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {filteredGrades.length} ta yozuv
          </span>
        </div>

        {filteredGrades.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            Tanlangan filtrlar bo‘yicha yozuvlar topilmadi.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Sana</th>
                  <th className="px-4 py-3">Chorak</th>
                  <th className="px-4 py-3">Sinf</th>
                  <th className="px-4 py-3">O‘quvchi</th>
                  <th className="px-4 py-3">Fan</th>
                  <th className="px-4 py-3">Turi</th>
                  <th className="px-4 py-3 text-right">Ball</th>
                  <th className="px-4 py-3 text-right">Foiz / Baho</th>
                  <th className="px-4 py-3">Izoh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredGrades.map((g) => {
                  const cls = classroomMap.get(g.classroomId);
                  const st = studentMap.get(g.studentId);
                  const pct = g.maxScore > 0 ? Math.round((g.score / g.maxScore) * 100) : 0;
                  const g5 = percentToBsbGrade5(pct);
                  return (
                    <tr key={g.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                        {g.date}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                        {g.quarter ?? 2}-chorak
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                        {cls?.name ?? g.classroomId}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                        {st?.fullName ?? 'O‘quvchi'}
                        {st?.status === 'archived' && (
                          <span className="ml-1.5 text-[11px] font-normal text-amber-700">
                            (Arxiv)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{g.subject}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                        {formatTypeDisplay(g)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {g.score} / {g.maxScore}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {pct}% ({g5})
                      </td>
                      <td className="px-4 py-2.5 max-w-xs truncate text-xs text-slate-500">
                        {g.comment ?? '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Telegram Broadcast Preview Modal */}
      {telegramModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Telegram Guruhga Hisobot Yuborish
                  </h3>
                  <p className="text-xs text-slate-500">
                    {dispatchMode === 'per_class'
                      ? `${perClassroomReports.length} ta sinf bo‘yicha alohida-alohida hisobotlar`
                      : `${scopeLabel} · Kunlik davomat va o‘zlashtirish`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTelegramModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDispatchMode('per_class')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  dispatchMode === 'per_class'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Alohida sinflar ({perClassroomReports.length} ta xabar)
              </button>
              <button
                type="button"
                onClick={() => setDispatchMode('single')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  dispatchMode === 'single'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Faqat {scopeLabel} (1 ta xabar)
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-600">
                  Telegram Guruh (Havola · Chat ID: {effectiveConfig.chatId}):
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setTelegramModalOpen(false);
                    handleOpenSettings();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                >
                  <Settings className="h-3 w-3" />
                  Sozlamalarni ochish
                </button>
              </div>
              <input
                type="text"
                value={telegramGroup}
                onChange={(e) => setTelegramGroup(e.target.value)}
                placeholder="https://t.me/+wdDxU7Cz7rJlMDk6"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {dispatchMode === 'per_class' ? (
                perClassroomReports.map((item, idx) => (
                  <div
                    key={item.classroomId}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                      <span>
                        {idx + 1}-xabar · {item.classroomName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">Alohida xabar</span>
                    </div>
                    <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-700">
                      {item.text}
                    </pre>
                  </div>
                ))
              ) : (
                <textarea
                  rows={10}
                  value={singleScopeReport}
                  readOnly
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                />
              )}
            </div>

            {telegramNotice && (
              <div
                className={`rounded-lg border p-3 text-xs font-medium ${
                  telegramNotice.kind === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {telegramNotice.text}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-2 border-t border-slate-200 sm:flex-row sm:justify-end">
              <a
                href={telegramGroup}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Guruh havolasiga o‘tish
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(telegramMessageText).catch(() => {});
                  setTelegramNotice({
                    kind: 'success',
                    text: 'Barcha hisobot matni buferga nusxalandi!',
                  });
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Matnni nusxalash (Copy)
              </button>
              <button
                type="button"
                disabled={isSendingDirect}
                onClick={async () => {
                  await handleDispatchTelegram();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                {isSendingDirect
                  ? 'Yuborilmoqda...'
                  : dispatchMode === 'per_class'
                    ? `Alohida yuborish (${perClassroomReports.length} ta sinf)`
                    : 'Telegram Guruhga Yuborish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Telegram Settings Configuration Modal */}
      {settingsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5 my-8">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                  <Bot className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Telegram Bot va Avtomatik Yuborish Sozlamalari
                  </h3>
                  <p className="text-xs text-slate-500">
                    Bot API tokeni, hisobot yuborish jadvali va tarkibiy parametrlar
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="space-y-5">
              {/* 1. Telegram Bot Token */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <Bot className="h-4 w-4 text-blue-600" />
                    Telegram Bot Tokeni (BotFather):
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowBotFatherHelp(!showBotFatherHelp)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-900"
                  >
                    <HelpCircle className="h-3 w-3" />
                    {showBotFatherHelp ? 'Yo‘riqnomani yashirish' : 'Token qanday olinadi?'}
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={formBotToken}
                    onChange={(e) => setFormBotToken(e.target.value)}
                    placeholder="Masalan: 7123456789:AAFx_Yabcdef123456789"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-10 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    title={showToken ? 'Tokenni yashirish' : 'Tokenni ko‘rsatish'}
                  >
                    {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <p className="text-[11px] text-slate-500">
                  {formBotToken.trim() ? (
                    <span className="text-emerald-700 font-medium">
                      ✓ Bot token kiritilgan. Xabarlar Telegram Bot API orqali to‘g‘ridan-to‘g‘ri yuboriladi.
                    </span>
                  ) : (
                    <span>
                      Token bo‘sh qoldirilsa, tizim guruh havolasi va almashish buferi (clipboard) orqali ishlaydi.
                    </span>
                  )}
                </p>

                {showBotFatherHelp && (
                  <div className="mt-2.5 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900 space-y-1.5">
                    <p className="font-semibold text-blue-950">Telegram Bot tokenini olish tartibi:</p>
                    <ol className="list-decimal pl-4 space-y-1 text-[11px] text-blue-900">
                      <li>Telegramda <b>@BotFather</b> rasmiy botini oching va <code>/start</code> bosing.</li>
                      <li><code>/newbot</code> buyrug‘ini yuboring va botingizga nom hamda username bering.</li>
                      <li>BotFather bergan <b>HTTP API token</b>ni nusxalab yuqoridagi maydonga joylang.</li>
                      <li>Yaratilgan botingizni guruhga (<code>{formGroupLink || defaultGroupLink}</code>) a‘zo qilib qo‘shing va administrator huquqini bering.</li>
                    </ol>
                  </div>
                )}
              </div>

              {/* 2. Group link and Chat ID */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800">
                    Telegram guruh havolasi (Invite Link):
                  </label>
                  <input
                    type="text"
                    value={formGroupLink}
                    onChange={(e) => setFormGroupLink(e.target.value)}
                    placeholder="https://t.me/+wdDxU7Cz7rJlMDk6"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500">
                    O‘qituvchilar va ma'muriyat hisobotlarni ko‘radigan guruh havolasi.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-800">
                      Guruh Chat ID yoki Username:
                    </label>
                    <button
                      type="button"
                      disabled={isDetectingChats}
                      onClick={handleDetectChats}
                      className="text-[11px] font-semibold text-blue-700 hover:underline disabled:opacity-50"
                    >
                      {isDetectingChats ? 'Aniqlanmoqda...' : 'Guruh Chat ID ni aniqlash'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={formChatId}
                    onChange={(e) => setFormChatId(e.target.value)}
                    placeholder="-1001234567890 yoki @guruh_username"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500">
                    Yopiq guruhlar uchun raqamli Chat ID (-100...) kerak bo‘ladi. Botni guruhga
                    qo‘shib “Aniqlash” tugmasini bosing.
                  </p>
                </div>
              </div>

              {(detectStatus || detectedChats.length > 0) && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3 space-y-2 text-xs">
                  {detectStatus && <p className="font-medium text-blue-950">{detectStatus}</p>}
                  {detectedChats.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {detectedChats.map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => setFormChatId(ch.id)}
                          className={`rounded-lg border px-3 py-1.5 text-left text-xs transition-colors ${
                            formChatId.trim() === ch.id
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-blue-200 bg-white text-slate-800 hover:bg-blue-50'
                          }`}
                        >
                          <div className="font-semibold">{ch.title}</div>
                          <div className="font-mono text-[10px] opacity-80">{ch.id}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 3. Automatic Schedule Time & Per-Classroom Mode */}
              <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50/50 to-indigo-50/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-blue-700" />
                    <span className="text-xs font-semibold text-slate-900">
                      Avtomatik kunlik yuborish jadvali
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formAutoDispatchEnabled}
                      onChange={(e) => setFormAutoDispatchEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600" />
                    <span className="ml-2 text-xs font-medium text-slate-700">
                      {formAutoDispatchEnabled ? 'Faol' : 'O‘chirilgan'}
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-blue-200/60 pt-2.5 text-xs">
                  <span className="font-medium text-slate-700">Hisobot formati:</span>
                  <button
                    type="button"
                    onClick={() => setFormDispatchMode('per_class')}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                      formDispatchMode === 'per_class'
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    Alohida sinflar bo‘yicha (har sinf alohida)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormDispatchMode('single')}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                      formDispatchMode === 'single'
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    Tanlangan sinf / Umumiy
                  </button>
                </div>

                {formAutoDispatchEnabled && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1 border-t border-blue-200/60">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-medium text-slate-700 whitespace-nowrap">
                        Kunlik yuborish vaqti (Toshkent · Hozir {tashkentNow.timeStr}):
                      </label>
                      <input
                        type="time"
                        value={formDispatchTime}
                        onChange={(e) => setFormDispatchTime(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <p className="text-[11px] text-blue-800">
                      Har kuni Toshkent vaqti bilan soat <span className="font-mono font-bold">{formDispatchTime}</span> da barcha sinflarning davomat va BSB/CHSB hisobotlari o‘quvchilar ismlari bilan alohida-alohida yuboriladi.
                    </p>
                  </div>
                )}
              </div>

              {/* 4. Report Inclusions */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                <span className="block text-xs font-semibold text-slate-800">
                  Hisobot tarkibida aks ettiriladigan ma‘lumotlar:
                </span>
                <div className="space-y-2 text-xs">
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIncludeAttendance}
                      onChange={(e) => setFormIncludeAttendance(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Kunlik davomat statistikasi (Keldi, Kechikdi, Sababli, Foiz)</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIncludeGrades}
                      onChange={(e) => setFormIncludeGrades(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>BSB va CHSB o‘zlashtirish foizlari hamda umumiy bahosi</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIncludeAbsentees}
                      onChange={(e) => setFormIncludeAbsentees(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Sababsiz kelmagan o‘quvchilar soni va AI ogohlantirish eslatmasi</span>
                  </label>
                </div>
              </div>

              {/* Status messages */}
              {saveSuccess && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  Sozlamalar muvaffaqiyatli saqlandi!
                </div>
              )}

              {testStatus && (
                <div
                  className={`rounded-xl border p-3 text-xs font-medium ${
                    testStatus.type === 'success'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-red-300 bg-red-50 text-red-900'
                  }`}
                >
                  {testStatus.message}
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="flex flex-col gap-2 pt-3 border-t border-slate-200 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={handleSendTestMessage}
                disabled={isTesting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5 text-blue-700" />
                {isTesting ? 'Sinov o‘tkazilmoqda...' : 'Sinov xabarini yuborish (Test)'}
              </button>

              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Bekor qilish
                </button>
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
                >
                  <Check className="h-3.5 w-3.5" />
                  Sozlamalarni saqlash
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
