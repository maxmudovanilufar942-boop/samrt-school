import {
  AttendanceRecord,
  Classroom,
  GradeRecord,
  Homework,
  Student,
  TelegramConfig,
} from '../types';
import { computeBsbChsbBreakdown, percentToBsbGrade5 } from './grading';

export interface ClassroomTelegramReportItem {
  classroomId: string;
  classroomName: string;
  text: string;
}

function escapeMdText(value: string): string {
  return value.replace(/([_*`\[])/g, '\\$1');
}

export function buildClassroomTelegramReport(params: {
  classroom: Classroom;
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  grades: GradeRecord[];
  homeworks: Homework[];
  config: Pick<
    TelegramConfig,
    'includeAttendance' | 'includeGrades' | 'includeAbsentees'
  >;
  dateLabel: string;
  startDate?: string;
  endDate?: string;
  quarter?: 'all' | 1 | 2 | 3 | 4;
  subject?: string;
}): ClassroomTelegramReportItem {
  const {
    classroom,
    students,
    attendanceRecords,
    grades,
    homeworks,
    config,
    dateLabel,
    startDate,
    endDate,
    quarter = 'all',
    subject = 'all',
  } = params;

  const classStudents = students
    .filter((s) => s.classroomId === classroom.id && s.status !== 'archived')
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
  const studentById = new Map(classStudents.map((s) => [s.id, s]));

  // Attendance records for this classroom
  const rangeRecords = attendanceRecords.filter((r) => {
    if (r.classId !== classroom.id || !studentById.has(r.studentId)) return false;
    if (startDate && r.lessonDate < startDate) return false;
    if (endDate && r.lessonDate > endDate) return false;
    return true;
  });

  // For daily/auto dispatch (no explicit range), prefer today's records,
  // or fall back to the latest recorded date for this classroom.
  let effectiveRecords = rangeRecords;
  let attendanceDateUsed = dateLabel;
  if (!startDate && !endDate && rangeRecords.length > 0) {
    const todayRecords = rangeRecords.filter((r) => r.lessonDate === dateLabel);
    if (todayRecords.length > 0) {
      effectiveRecords = todayRecords;
      attendanceDateUsed = dateLabel;
    } else {
      const latestDate = rangeRecords.reduce(
        (max, r) => (r.lessonDate > max ? r.lessonDate : max),
        rangeRecords[0].lessonDate
      );
      effectiveRecords = rangeRecords.filter((r) => r.lessonDate === latestDate);
      attendanceDateUsed = latestDate;
    }
  } else if (rangeRecords.length > 0) {
    attendanceDateUsed = rangeRecords.reduce(
      (max, r) => (r.lessonDate > max ? r.lessonDate : max),
      rangeRecords[0].lessonDate
    );
  }

  let keldi = 0;
  let kechikdi = 0;
  let sababli = 0;
  let kelmadi = 0;

  if (effectiveRecords.length > 0) {
    for (const r of effectiveRecords) {
      if (r.status === 'keldi') keldi += 1;
      else if (r.status === 'kechikdi') kechikdi += 1;
      else if (r.status === 'sababli') sababli += 1;
      else kelmadi += 1;
    }
  } else {
    for (const s of classStudents) {
      if (s.attendance === 'keldi') keldi += 1;
      else if (s.attendance === 'kechikdi') kechikdi += 1;
      else if (s.attendance === 'sababli') sababli += 1;
      else kelmadi += 1;
    }
  }

  const totalAtt = keldi + kechikdi + sababli + kelmadi;
  const presentPercent = totalAtt > 0 ? Math.round(((keldi + kechikdi) / totalAtt) * 100) : 0;

  // Resolve latest per-student attendance status for named lists
  const latestStatusByStudentId = new Map<string, 'keldi' | 'kechikdi' | 'sababli' | 'kelmadi'>();
  if (effectiveRecords.length > 0) {
    for (const r of effectiveRecords) {
      if (r.lessonDate === attendanceDateUsed) {
        latestStatusByStudentId.set(r.studentId, r.status);
      }
    }
  }
  const keldiNames: string[] = [];
  const kechikdiNames: string[] = [];
  const sababliNames: string[] = [];
  const kelmadiNames: string[] = [];
  const absentDetailedLines: string[] = [];

  for (const st of classStudents) {
    const stStatus = latestStatusByStudentId.get(st.id) ?? st.attendance ?? 'keldi';
    const safeName = escapeMdText(st.fullName);
    if (stStatus === 'keldi') {
      keldiNames.push(safeName);
    } else if (stStatus === 'kechikdi') {
      kechikdiNames.push(safeName);
    } else if (stStatus === 'sababli') {
      sababliNames.push(safeName);
      absentDetailedLines.push(`• ${safeName} — Sababli`);
    } else {
      kelmadiNames.push(safeName);
      absentDetailedLines.push(`• ${safeName} — Sababsiz`);
    }
  }

  // BSB / CHSB grades for this classroom
  const classGrades = grades.filter((g) => {
    if (g.classroomId !== classroom.id || g.maxScore <= 0) return false;
    if (
      subject !== 'all' &&
      g.subject.trim().toLowerCase() !== subject.trim().toLowerCase()
    ) {
      return false;
    }
    if (quarter !== 'all' && (g.quarter ?? 2) !== quarter) return false;
    if (startDate && g.date < startDate) return false;
    if (endDate && g.date > endDate) return false;
    return true;
  });

  let gradePercent = 0;
  if (classGrades.length > 0) {
    const breakdown = computeBsbChsbBreakdown(
      classGrades,
      [],
      undefined,
      undefined,
      quarter === 'all' ? undefined : quarter
    );
    gradePercent =
      breakdown.possibleBall > 0
        ? breakdown.percent
        : Math.round(
            classGrades.reduce((sum, g) => sum + (g.score / g.maxScore) * 100, 0) /
              classGrades.length
          );
  }
  const grade5 = classGrades.length > 0 ? `${percentToBsbGrade5(gradePercent)} baho` : '—';

  // Per-student grade summary lines
  const studentGradeLines: string[] = [];
  for (let i = 0; i < classStudents.length; i += 1) {
    const st = classStudents[i];
    const stGrades = classGrades.filter((g) => g.studentId === st.id);
    const safeName = escapeMdText(st.fullName);
    if (stGrades.length === 0) {
      studentGradeLines.push(`${i + 1}. ${safeName} — baho kiritilmagan`);
    } else {
      const b = computeBsbChsbBreakdown(
        stGrades,
        [],
        undefined,
        undefined,
        quarter === 'all' ? undefined : quarter
      );
      const pct =
        b.possibleBall > 0
          ? b.percent
          : Math.round(
              stGrades.reduce((sum, g) => sum + (g.score / g.maxScore) * 100, 0) /
                stGrades.length
            );
      studentGradeLines.push(
        `${i + 1}. ${safeName} — ${pct}% (${percentToBsbGrade5(pct)} baho)`
      );
    }
  }

  // Homework stats for this classroom
  const classHomeworks = homeworks.filter((hw) => {
    if (hw.classroomId !== classroom.id) return false;
    if (
      subject !== 'all' &&
      hw.subject.trim().toLowerCase() !== subject.trim().toLowerCase()
    ) {
      return false;
    }
    return true;
  });
  let hwExpected = 0;
  let hwDone = 0;
  for (const hw of classHomeworks) {
    for (const st of classStudents) {
      hwExpected += 1;
      const sub = hw.submissions?.[st.id];
      if (sub && (sub.status === 'topshirdi' || sub.status === 'tekshirilmoqda')) {
        hwDone += 1;
      }
    }
  }
  const hwPercent = hwExpected > 0 ? Math.round((hwDone / hwExpected) * 100) : 0;

  const roomLabel = /xona$/i.test(classroom.roomNumber.trim())
    ? escapeMdText(classroom.roomNumber.trim())
    : `${escapeMdText(classroom.roomNumber.trim())}-xona`;

  const lines: string[] = [
    `🏫 *Smart School — ${escapeMdText(classroom.name)} hisoboti*`,
    `📅 Sana: ${dateLabel} · 🚪 ${roomLabel}`,
    `👩‍🏫 Sinf rahbari: ${escapeMdText(classroom.curator)}`,
    `👥 O‘quvchilar: ${classStudents.length} nafar`,
    '',
  ];

  if (config.includeAttendance) {
    lines.push(`✅ *Davomat:* ${presentPercent}% qatnashish`);
    lines.push(
      `• Keldi: ${keldi} | Kechikdi: ${kechikdi} | Sababli: ${sababli} | Kelmadi: ${kelmadi}`
    );
    if (keldiNames.length > 0) {
      lines.push(`• *Kelganlar (${keldiNames.length}):* ${keldiNames.join(', ')}`);
    }
    if (kechikdiNames.length > 0) {
      lines.push(`• *Kechikkanlar (${kechikdiNames.length}):* ${kechikdiNames.join(', ')}`);
    }
    if (!config.includeAbsentees) {
      if (sababliNames.length > 0) {
        lines.push(`• *Sababli (${sababliNames.length}):* ${sababliNames.join(', ')}`);
      }
      if (kelmadiNames.length > 0) {
        lines.push(`• *Kelmaganlar (${kelmadiNames.length}):* ${kelmadiNames.join(', ')}`);
      }
    }
    lines.push('');
  }

  if (config.includeAbsentees) {
    if (absentDetailedLines.length > 0) {
      lines.push(`⚠️ *Darsga kelmaganlar (${absentDetailedLines.length} nafar):*`);
      lines.push(...absentDetailedLines);
      lines.push('');
    } else if (config.includeAttendance) {
      lines.push(`✨ *Kelmaganlar:* Yo‘q (barcha o‘quvchilar darsda)`);
      lines.push('');
    }
  }

  if (config.includeGrades) {
    lines.push(`📚 *BSB / CHSB O‘zlashtirish:* ${gradePercent}% (${grade5}, ${classGrades.length} ta baho)`);
    if (studentGradeLines.length > 0) {
      lines.push(...studentGradeLines);
    }
    lines.push('');
  }

  if (classHomeworks.length > 0) {
    lines.push(`📝 *Uyga vazifalar:* ${hwPercent}% topshirildi (${hwDone}/${hwExpected})`);
    lines.push('');
  }

  lines.push(`— _Smart School (${escapeMdText(classroom.name)})_`);

  return {
    classroomId: classroom.id,
    classroomName: classroom.name,
    text: lines.join('\n'),
  };
}

export function buildPerClassroomTelegramReports(params: {
  classrooms: Classroom[];
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  grades: GradeRecord[];
  homeworks: Homework[];
  config: Pick<
    TelegramConfig,
    'includeAttendance' | 'includeGrades' | 'includeAbsentees'
  >;
  dateLabel: string;
  startDate?: string;
  endDate?: string;
  quarter?: 'all' | 1 | 2 | 3 | 4;
  subject?: string;
}): ClassroomTelegramReportItem[] {
  return params.classrooms.map((classroom) =>
    buildClassroomTelegramReport({
      classroom,
      students: params.students,
      attendanceRecords: params.attendanceRecords,
      grades: params.grades,
      homeworks: params.homeworks,
      config: params.config,
      dateLabel: params.dateLabel,
      startDate: params.startDate,
      endDate: params.endDate,
      quarter: params.quarter,
      subject: params.subject,
    })
  );
}
