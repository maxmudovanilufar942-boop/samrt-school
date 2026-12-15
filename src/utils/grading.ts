import {
  AcademicLevel,
  AssessmentType,
  GradeRecord,
  GradingScale,
  Homework,
  Student,
} from '../types';

export const GRADING_SCALE_META: Record<
  GradingScale,
  { label: string; shortLabel: string; description: string }
> = {
  'bsb-chsb': {
    label: 'eMaktab (BSB / CHSB · 100 ball)',
    shortLabel: 'eMaktab (BSB/CHSB)',
    description:
      'O‘zbekiston eMaktab standarti: Kunlik FB (1–10 · 10%) + BSB (50%) + CHSB (40%) = 100 ball (86+→5, 66–85→4, 30–65→3, 0–29→2)',
  },
  '5-ballik': {
    label: '5 ballik ekvivalent',
    shortLabel: '5 ballik',
    description: 'eMaktab BSB/CHSB foizining 5 ballik chorak bahoga ekvivalenti (2, 3, 4, 5)',
  },
  '100-ballik': {
    label: '100 ballik (foiz)',
    shortLabel: '100 ballik',
    description: 'Umumiy o‘zlashtirish foizi (0 – 100%)',
  },
  harfli: {
    label: 'Harfli tizim (A–F)',
    shortLabel: 'Harfli (A–F)',
    description: 'Xalqaro mezon bo‘yicha daraja (A+, A, B, C, D, F)',
  },
};

export interface AssessmentTypeMeta {
  label: string;
  shortLabel: string;
  weightPct: number;
  minScore: number;
  defaultMaxScore: number;
  description: string;
}

export const ASSESSMENT_TYPE_META: Record<AssessmentType, AssessmentTypeMeta> = {
  fb: {
    label: 'Kunlik / FB (1–10 ball)',
    shortLabel: 'Kunlik (FB)',
    weightPct: 10,
    minScore: 1,
    defaultMaxScore: 10,
    description: 'Kunlik dars faolligi va formatif baholash (1 dan 10 ballgacha · 10% ulush)',
  },
  bsb: {
    label: 'BSB (Bob summativ · 50%)',
    shortLabel: 'BSB',
    weightPct: 50,
    minScore: 0,
    defaultMaxScore: 50,
    description: 'Bob bo‘yicha summativ baholash (25 yoki 50 ball · 50% ulush)',
  },
  chsb: {
    label: 'CHSB (Choraklik · 40%)',
    shortLabel: 'CHSB',
    weightPct: 40,
    minScore: 0,
    defaultMaxScore: 40,
    description: 'Choraklik summativ baholash (40 ball · 40% ulush)',
  },
};

export const ASSESSMENT_TYPE_LABELS: Record<AssessmentType, string> = {
  fb: 'Kunlik / FB (1–10)',
  bsb: 'BSB',
  chsb: 'CHSB',
};

export function normalizeAssessmentType(raw: string | undefined): AssessmentType {
  if (raw === 'fb' || raw === 'bsb' || raw === 'chsb') return raw;
  if (raw === 'nazorat') return 'bsb';
  if (raw === 'yakuniy') return 'chsb';
  return 'fb';
}

export function getAssessmentStageOrder(
  record: Pick<GradeRecord, 'assessmentType' | 'bsbNumber'>
): number {
  const t = normalizeAssessmentType(record.assessmentType);
  if (t === 'fb') return 0;
  if (t === 'bsb') return 10 + Math.max(1, record.bsbNumber ?? 1);
  return 100;
}

export function compareGradesRealOrder(a: GradeRecord, b: GradeRecord): number {
  const qA = a.quarter ?? 2;
  const qB = b.quarter ?? 2;
  if (qA !== qB) return qA - qB;

  const stageA = getAssessmentStageOrder(a);
  const stageB = getAssessmentStageOrder(b);

  const dateCmp = a.date.localeCompare(b.date);
  if (dateCmp !== 0) return dateCmp;

  if (stageA !== stageB) return stageA - stageB;

  const subCmp = a.subject.localeCompare(b.subject);
  if (subCmp !== 0) return subCmp;
  return a.id.localeCompare(b.id);
}

export function validateBsbChsbSequence(
  candidate: Pick<GradeRecord, 'studentId' | 'subject' | 'assessmentType' | 'quarter' | 'bsbNumber' | 'date'>,
  existingGrades: GradeRecord[],
  ignoreGradeId?: string
): string | null {
  const normType = normalizeAssessmentType(candidate.assessmentType);
  if (normType === 'fb') return null;

  const targetQuarter = candidate.quarter ?? 2;
  const targetSubject = candidate.subject.trim().toLowerCase();
  const sameScope = existingGrades.filter((g) => {
    if (ignoreGradeId && g.id === ignoreGradeId) return false;
    return (
      g.studentId === candidate.studentId &&
      g.subject.trim().toLowerCase() === targetSubject &&
      (g.quarter ?? 2) === targetQuarter
    );
  });

  const bsbs = sameScope.filter((g) => normalizeAssessmentType(g.assessmentType) === 'bsb');
  const chsbs = sameScope.filter((g) => normalizeAssessmentType(g.assessmentType) === 'chsb');

  if (normType === 'chsb') {
    if (bsbs.length === 0) {
      return `Haqiqiy tartib bo‘yicha ${candidate.subject} (${targetQuarter}-chorak) uchun CHSBdan oldin kamida bitta BSB bahosi kiritilishi shart.`;
    }
    const latestBsbDate = bsbs.reduce((max, g) => (g.date > max ? g.date : max), bsbs[0].date);
    if (candidate.date < latestBsbDate) {
      return `Haqiqiy tartib bo‘yicha CHSB sanasi (${candidate.date}) BSB sanasidan (${latestBsbDate}) oldin bo‘lishi mumkin emas.`;
    }
  }

  if (normType === 'bsb') {
    if (chsbs.length > 0) {
      const earliestChsbDate = chsbs.reduce((min, g) => (g.date < min ? g.date : min), chsbs[0].date);
      if (candidate.date > earliestChsbDate) {
        return `Haqiqiy tartib bo‘yicha BSB sanasi (${candidate.date}) shu chorakdagi CHSB sanasidan (${earliestChsbDate}) oldin bo‘lishi kerak.`;
      }
    }
    const num = candidate.bsbNumber ?? 1;
    if (num > 1) {
      const prevBsbs = bsbs.filter((g) => (g.bsbNumber ?? 1) < num);
      if (prevBsbs.length > 0) {
        const latestPrevDate = prevBsbs.reduce((max, g) => (g.date > max ? g.date : max), prevBsbs[0].date);
        if (candidate.date < latestPrevDate) {
          return `${num}-BSB sanasi (${candidate.date}) oldingi BSB sanasidan (${latestPrevDate}) keyin bo‘lishi kerak.`;
        }
      }
    }
  }

  return null;
}

export const ACADEMIC_LEVEL_META: Record<
  AcademicLevel,
  {
    label: string;
    shortDesc: string;
    textColor: string;
    borderColor: string;
    bgColor: string;
    minPercent: number;
    grade5: 5 | 4 | 3 | 2;
  }
> = {
  alochi: {
    label: '5 (A’lo)',
    shortDesc: '86% – 100% · Yuqori o‘zlashtirish',
    textColor: 'text-emerald-700',
    borderColor: 'border-emerald-200',
    bgColor: 'bg-emerald-50/70',
    minPercent: 86,
    grade5: 5,
  },
  yaxshi: {
    label: '4 (Yaxshi)',
    shortDesc: '66% – 85% · Barqaror o‘zlashtirish',
    textColor: 'text-blue-700',
    borderColor: 'border-blue-200',
    bgColor: 'bg-blue-50/70',
    minPercent: 66,
    grade5: 4,
  },
  qoniqarli: {
    label: '3 (Qoniqarli)',
    shortDesc: '30% – 65% · O‘rta daraja',
    textColor: 'text-amber-700',
    borderColor: 'border-amber-200',
    bgColor: 'bg-amber-50/70',
    minPercent: 30,
    grade5: 3,
  },
  'yordam-kerak': {
    label: '2 (Qoniqarsiz)',
    shortDesc: '0% – 29% · Qo‘shimcha yordam zarur',
    textColor: 'text-red-700',
    borderColor: 'border-red-200',
    bgColor: 'bg-red-50/70',
    minPercent: 0,
    grade5: 2,
  },
};

export function percentToLetter(percent: number): string {
  if (percent >= 95) return 'A+';
  if (percent >= 86) return 'A';
  if (percent >= 76) return 'B+';
  if (percent >= 66) return 'B';
  if (percent >= 50) return 'C+';
  if (percent >= 30) return 'C';
  if (percent >= 20) return 'D';
  return 'F';
}

export function percentToBsbGrade5(percent: number): 5 | 4 | 3 | 2 {
  const clamped = Math.max(0, Math.min(100, percent));
  if (clamped >= 86) return 5;
  if (clamped >= 66) return 4;
  if (clamped >= 30) return 3;
  return 2;
}

export function percentToFivePoint(percent: number): number {
  const clamped = Math.max(0, Math.min(100, percent));
  if (clamped >= 86) {
    return Number((4.6 + ((clamped - 86) / 14) * 0.4).toFixed(1));
  }
  if (clamped >= 66) {
    return Number((3.6 + ((clamped - 66) / 20) * 0.9).toFixed(1));
  }
  if (clamped >= 30) {
    return Number((2.6 + ((clamped - 30) / 36) * 0.9).toFixed(1));
  }
  return Number((2.0 + (clamped / 30) * 0.5).toFixed(1));
}

export function formatScoreInScale(percent: number, scale: GradingScale): string {
  const rounded = Math.round(Math.max(0, Math.min(100, percent)));
  const grade5 = percentToBsbGrade5(rounded);
  if (scale === 'bsb-chsb') {
    return `${rounded} ball (${grade5})`;
  }
  if (scale === '100-ballik') {
    return `${rounded}%`;
  }
  if (scale === 'harfli') {
    return `${percentToLetter(rounded)} (${rounded}%)`;
  }
  return `${grade5} / 5 (${rounded}%)`;
}

export function getAcademicLevelFromPercent(percent: number): AcademicLevel {
  if (percent >= 86) return 'alochi';
  if (percent >= 66) return 'yaxshi';
  if (percent >= 30) return 'qoniqarli';
  return 'yordam-kerak';
}

export interface BsbChsbBreakdown {
  fbScore: number | null; // out of 10 (kunlik 1-10)
  fbMax: 10;
  fbCount: number;
  bsbScore: number | null; // out of 50
  bsbMax: 50;
  bsbCount: number;
  chsbScore: number | null; // out of 40
  chsbMax: 40;
  chsbCount: number;
  earnedBall: number;
  possibleBall: number;
  projectedTotal100: number;
  percent: number;
  grade5: 5 | 4 | 3 | 2;
  level: AcademicLevel;
}

export function computeBsbChsbBreakdown(
  studentGrades: GradeRecord[],
  studentHomeworks: Homework[] = [],
  studentId?: string,
  subjectFilter?: string,
  quarterFilter?: number
): BsbChsbBreakdown {
  const subLower = subjectFilter?.trim().toLowerCase();
  const scopedGrades = studentGrades.filter((g) => {
    if (g.maxScore <= 0) return false;
    if (subLower && g.subject.trim().toLowerCase() !== subLower) return false;
    if (quarterFilter && (g.quarter ?? 2) !== quarterFilter) return false;
    return true;
  });

  const fbPcts: number[] = [];
  const bsbPcts: number[] = [];
  const chsbPcts: number[] = [];

  for (const g of scopedGrades) {
    const t = normalizeAssessmentType(g.assessmentType);
    const pct = Math.max(0, Math.min(100, (g.score / g.maxScore) * 100));
    if (t === 'fb') fbPcts.push(pct);
    else if (t === 'bsb') bsbPcts.push(pct);
    else chsbPcts.push(pct);
  }

  // If no explicit Kunlik/FB records exist for the scope, derive FB from scored homeworks (1-10)
  let hwFbCount = 0;
  if (studentId) {
    for (const hw of studentHomeworks) {
      if (subLower && hw.subject.trim().toLowerCase() !== subLower) continue;
      const sub = hw.submissions[studentId];
      if (sub && typeof sub.score === 'number' && hw.maxScore > 0) {
        hwFbCount += 1;
        if (fbPcts.length === 0) {
          fbPcts.push(Math.max(0, Math.min(100, (sub.score / hw.maxScore) * 100)));
        }
      }
    }
  }

  const fbScore =
    fbPcts.length > 0
      ? Number(((fbPcts.reduce((a, b) => a + b, 0) / fbPcts.length / 100) * 10).toFixed(1))
      : null;
  const bsbScore =
    bsbPcts.length > 0
      ? Number(((bsbPcts.reduce((a, b) => a + b, 0) / bsbPcts.length / 100) * 50).toFixed(1))
      : null;
  const chsbScore =
    chsbPcts.length > 0
      ? Number(((chsbPcts.reduce((a, b) => a + b, 0) / chsbPcts.length / 100) * 40).toFixed(1))
      : null;

  let earnedBall = 0;
  let possibleBall = 0;
  if (fbScore !== null) {
    earnedBall += fbScore;
    possibleBall += 10;
  }
  if (bsbScore !== null) {
    earnedBall += bsbScore;
    possibleBall += 50;
  }
  if (chsbScore !== null) {
    earnedBall += chsbScore;
    possibleBall += 40;
  }

  const percent =
    possibleBall > 0 ? Math.round(Math.max(0, Math.min(100, (earnedBall / possibleBall) * 100))) : 0;

  return {
    fbScore,
    fbMax: 10,
    fbCount: scopedGrades.filter((g) => normalizeAssessmentType(g.assessmentType) === 'fb').length || hwFbCount,
    bsbScore,
    bsbMax: 50,
    bsbCount: bsbPcts.length,
    chsbScore,
    chsbMax: 40,
    chsbCount: chsbPcts.length,
    earnedBall: Number(earnedBall.toFixed(1)),
    possibleBall,
    projectedTotal100: percent,
    percent,
    grade5: percentToBsbGrade5(percent),
    level: getAcademicLevelFromPercent(percent),
  };
}

export interface StudentPerformance {
  percent: number;
  grade5: 5 | 4 | 3 | 2;
  fivePoint: number;
  letter: string;
  level: AcademicLevel;
  gradeCount: number;
  homeworkScoredCount: number;
  formattedScore: string;
  bsb: BsbChsbBreakdown;
}

export function computeStudentPerformance(
  student: Student,
  studentGrades: GradeRecord[],
  homeworks: Homework[],
  scale: GradingScale = 'bsb-chsb'
): StudentPerformance {
  let homeworkScoredCount = 0;
  for (const hw of homeworks) {
    const sub = hw.submissions[student.id];
    if (sub && typeof sub.score === 'number' && hw.maxScore > 0) {
      homeworkScoredCount += 1;
    }
  }

  const bsb = computeBsbChsbBreakdown(studentGrades, homeworks, student.id);

  let roundedPercent: number;
  if (bsb.possibleBall > 0) {
    roundedPercent = bsb.percent;
  } else {
    // Fallback to baseline averageGrade (1..5 -> 0..100)
    const fallbackPct = ((Math.max(1, Math.min(5, student.averageGrade)) - 1) / 4) * 100;
    roundedPercent = Math.round(Math.max(0, Math.min(100, fallbackPct)));
  }

  return {
    percent: roundedPercent,
    grade5: percentToBsbGrade5(roundedPercent),
    fivePoint: percentToFivePoint(roundedPercent),
    letter: percentToLetter(roundedPercent),
    level: getAcademicLevelFromPercent(roundedPercent),
    gradeCount: studentGrades.filter((g) => g.maxScore > 0).length,
    homeworkScoredCount,
    formattedScore: formatScoreInScale(roundedPercent, scale),
    bsb:
      bsb.possibleBall > 0
        ? bsb
        : {
            ...bsb,
            percent: roundedPercent,
            projectedTotal100: roundedPercent,
            grade5: percentToBsbGrade5(roundedPercent),
            level: getAcademicLevelFromPercent(roundedPercent),
          },
  };
}

export function getEffectiveHomeworksForStudent(
  student: Student,
  allHomeworks: Homework[]
): Homework[] {
  if (student.historyPreserved === false) {
    return allHomeworks.filter((hw) => hw.classroomId === student.classroomId);
  }
  return allHomeworks.filter((hw) => {
    if (hw.classroomId === student.classroomId) return true;
    const sub = hw.submissions[student.id];
    return Boolean(sub && (sub.status === 'topshirdi' || typeof sub.score === 'number'));
  });
}

export interface DetailedQuarterBsbChsb {
  quarter: 1 | 2 | 3 | 4;
  fbRecords: GradeRecord[];
  bsb1: GradeRecord | null;
  bsb2: GradeRecord | null;
  extraBsbs: GradeRecord[];
  chsbRecord: GradeRecord | null;
  breakdown: BsbChsbBreakdown;
  hasAnyRecord: boolean;
  isQuarterComplete: boolean;
}

export function computeDetailedQuarterBsbChsb(
  studentGrades: GradeRecord[],
  studentHomeworks: Homework[] = [],
  studentId: string,
  subject: string,
  quarter: 1 | 2 | 3 | 4
): DetailedQuarterBsbChsb {
  const subLower = subject.trim().toLowerCase();
  const scoped = studentGrades
    .filter(
      (g) =>
        g.studentId === studentId &&
        g.subject.trim().toLowerCase() === subLower &&
        (g.quarter ?? 2) === quarter &&
        g.maxScore > 0
    )
    .sort(compareGradesRealOrder);

  const fbRecords = scoped.filter((g) => normalizeAssessmentType(g.assessmentType) === 'fb');
  const bsbRecords = scoped.filter((g) => normalizeAssessmentType(g.assessmentType) === 'bsb');
  const chsbRecords = scoped.filter((g) => normalizeAssessmentType(g.assessmentType) === 'chsb');

  const bsb1 = bsbRecords.find((g) => (g.bsbNumber ?? 1) === 1) ?? bsbRecords[0] ?? null;
  const bsb2 =
    bsbRecords.find((g) => g.id !== bsb1?.id && (g.bsbNumber ?? 2) === 2) ??
    bsbRecords.find((g) => g.id !== bsb1?.id) ??
    null;
  const extraBsbs = bsbRecords.filter((g) => g.id !== bsb1?.id && g.id !== bsb2?.id);
  const chsbRecord = chsbRecords[chsbRecords.length - 1] ?? null;

  const breakdown = computeBsbChsbBreakdown(
    studentGrades,
    studentHomeworks,
    studentId,
    subject,
    quarter
  );

  return {
    quarter,
    fbRecords,
    bsb1,
    bsb2,
    extraBsbs,
    chsbRecord,
    breakdown,
    hasAnyRecord: scoped.length > 0,
    isQuarterComplete: bsbRecords.length > 0 && chsbRecord !== null,
  };
}

export interface SubjectAnnualSummary {
  subject: string;
  quarters: Record<1 | 2 | 3 | 4, DetailedQuarterBsbChsb>;
  completedQuarters: number;
  annualGrade5: 5 | 4 | 3 | 2 | null;
  annualPercent: number | null;
}

export function computeSubjectAnnualSummary(
  studentGrades: GradeRecord[],
  studentHomeworks: Homework[] = [],
  studentId: string,
  subject: string
): SubjectAnnualSummary {
  const q1 = computeDetailedQuarterBsbChsb(studentGrades, studentHomeworks, studentId, subject, 1);
  const q2 = computeDetailedQuarterBsbChsb(studentGrades, studentHomeworks, studentId, subject, 2);
  const q3 = computeDetailedQuarterBsbChsb(studentGrades, studentHomeworks, studentId, subject, 3);
  const q4 = computeDetailedQuarterBsbChsb(studentGrades, studentHomeworks, studentId, subject, 4);

  const quarters: Record<1 | 2 | 3 | 4, DetailedQuarterBsbChsb> = {
    1: q1,
    2: q2,
    3: q3,
    4: q4,
  };

  const activeQuarters = ([q1, q2, q3, q4] as DetailedQuarterBsbChsb[]).filter(
    (q) => q.hasAnyRecord && q.breakdown.possibleBall > 0
  );

  let annualGrade5: 5 | 4 | 3 | 2 | null = null;
  let annualPercent: number | null = null;
  if (activeQuarters.length > 0) {
    const avgGrade =
      activeQuarters.reduce((sum, q) => sum + q.breakdown.grade5, 0) / activeQuarters.length;
    const rounded = Math.max(2, Math.min(5, Math.round(avgGrade))) as 5 | 4 | 3 | 2;
    annualGrade5 = rounded;
    annualPercent = Math.round(
      activeQuarters.reduce((sum, q) => sum + q.breakdown.percent, 0) / activeQuarters.length
    );
  }

  return {
    subject,
    quarters,
    completedQuarters: activeQuarters.length,
    annualGrade5,
    annualPercent,
  };
}

export function getEmaktabGrade5Colors(grade5: 5 | 4 | 3 | 2): string {
  if (grade5 === 5) return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  if (grade5 === 4) return 'border-blue-200 bg-blue-50 text-blue-800';
  if (grade5 === 3) return 'border-amber-200 bg-amber-50 text-amber-800';
  return 'border-red-200 bg-red-50 text-red-800';
}
