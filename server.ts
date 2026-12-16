import 'dotenv/config';
import crypto from 'crypto';
import http from 'http';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI, ImageTask, ThinkingLevel, Type } from '@google/genai';
import { INITIAL_STORE_STATE } from './src/data/seedData.ts';
import { hashPassword } from './src/utils/hash.ts';
import {
  formatMonthLabelUz,
  generateMonthlyTestsFromBank,
  getCurrentMonthKey,
  getNextMonthKey,
} from './src/utils/monthlyTests.ts';
import { buildPerClassroomTelegramReports } from './src/utils/telegramReports.ts';
import type {
  AssessmentType,
  ChatMessage,
  ClassroomStoreState,
  GradeRecord,
  GradingScale,
  LessonSlot,
  MonthlyTestConfig,
  PracticeTest,
  PracticeTestQuestion,
  TestAttempt,
  TestDifficulty,
  UserAccount,
  UserRole,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE_PATH = path.resolve(DATA_DIR, 'sinfreja-db.json');

// Session signing key in memory when SESSION_SECRET env var is unset
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

interface AuthTokenPayload {
  userId: string;
  role: UserRole;
  fullName: string;
  linkedStudentId?: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthTokenPayload;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getTashkentClockParts(date = new Date()): {
  dateStr: string;
  timeStr: string;
  minutesOfDay: number;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const year = getPart('year');
  const month = getPart('month');
  const day = getPart('day');
  const hourNum = Number(getPart('hour')) % 24;
  const minNum = Number(getPart('minute')) % 60;
  const hourStr = String(hourNum).padStart(2, '0');
  const minStr = String(minNum).padStart(2, '0');
  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${hourStr}:${minStr}`,
    minutesOfDay: hourNum * 60 + minNum,
  };
}

function backfillLessons(lessons: LessonSlot[] | undefined): LessonSlot[] {
  const base = Array.isArray(lessons) ? lessons : INITIAL_STORE_STATE.lessons;
  const seedById = new Map(INITIAL_STORE_STATE.lessons.map((l) => [l.id, l]));
  const seedBySlot = new Map(
    INITIAL_STORE_STATE.lessons.map((l) => [`${l.classroomId}:${l.day}:${l.period}`, l])
  );
  return base.map((l) => {
    const match = seedById.get(l.id) ?? seedBySlot.get(`${l.classroomId}:${l.day}:${l.period}`);
    if (!match) return l;
    return {
      ...l,
      topic: l.topic?.trim() ? l.topic : match.topic,
      textbookPage: l.textbookPage?.trim() ? l.textbookPage : match.textbookPage,
      dailyHomework: l.dailyHomework?.trim() ? l.dailyHomework : match.dailyHomework,
    };
  });
}

function migrateLegacyGradeRecord(g: GradeRecord): GradeRecord {
  const raw = g.assessmentType as string;
  if (raw === 'fb' || raw === 'bsb' || raw === 'chsb') {
    return g;
  }
  const normalized: AssessmentType =
    raw === 'nazorat' ? 'bsb' : raw === 'yakuniy' ? 'chsb' : 'fb';
  const pct = g.maxScore > 0 ? Math.max(0, Math.min(1, g.score / g.maxScore)) : 0.8;
  if (normalized === 'fb') {
    return {
      ...g,
      assessmentType: 'fb',
      score: Math.max(1, Math.min(10, Math.round(pct * 10))),
      maxScore: 10,
      quarter: g.quarter ?? 2,
    };
  }
  if (normalized === 'bsb') {
    return {
      ...g,
      assessmentType: 'bsb',
      score: Math.round(pct * 50),
      maxScore: 50,
      quarter: g.quarter ?? 2,
      bsbNumber: g.bsbNumber ?? 1,
    };
  }
  return {
    ...g,
    assessmentType: 'chsb',
    score: Math.round(pct * 40),
    maxScore: 40,
    quarter: g.quarter ?? 2,
  };
}

function readDb(): ClassroomStoreState {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE_PATH)) {
    writeDb(INITIAL_STORE_STATE);
    return INITIAL_STORE_STATE;
  }
  try {
    const raw = fs.readFileSync(DB_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ClassroomStoreState> & {
      bsbChsbMigrated?: boolean;
      demoBsbChsbV2Seeded?: boolean;
    };
    if (!parsed || !Array.isArray(parsed.classrooms) || !Array.isArray(parsed.users)) {
      writeDb(INITIAL_STORE_STATE);
      return INITIAL_STORE_STATE;
    }

    const existingGrades = Array.isArray(parsed.grades) ? parsed.grades : INITIAL_STORE_STATE.grades;
    const hasLegacyGrades = existingGrades.some((g) => {
      const t = g.assessmentType as string;
      return t !== 'fb' && t !== 'bsb' && t !== 'chsb';
    });
    const needsBsbMigration = !parsed.bsbChsbMigrated || hasLegacyGrades;
    const needsDemoBsbBackfill = !parsed.demoBsbChsbV2Seeded;

    let nextClassrooms = parsed.classrooms;
    let nextGrades = existingGrades;
    let nextNotifications = Array.isArray(parsed.notifications)
      ? parsed.notifications
      : INITIAL_STORE_STATE.notifications;

    if (needsBsbMigration || needsDemoBsbBackfill) {
      if (needsBsbMigration) {
        nextClassrooms = parsed.classrooms.map((cls) => ({
          ...cls,
          gradingScale: 'bsb-chsb' as GradingScale,
        }));
      }
      const seedGradeIds = new Set(INITIAL_STORE_STATE.grades.map((g) => g.id));
      const customGrades = existingGrades
        .filter((g) => !seedGradeIds.has(g.id))
        .map(migrateLegacyGradeRecord);
      const customIds = new Set(customGrades.map((g) => g.id));
      nextGrades = [
        ...customGrades,
        ...INITIAL_STORE_STATE.grades.filter((g) => !customIds.has(g.id)),
      ];
      if (needsBsbMigration) {
        nextNotifications = nextNotifications.map((n) =>
          n.id === 'ntf-1' ? INITIAL_STORE_STATE.notifications[0] : n
        );
      }
    } else {
      nextGrades = existingGrades.map(migrateLegacyGradeRecord);
    }

    const existingEmails = new Set(parsed.users.map((u) => u.email.trim().toLowerCase()));
    const missingSeedUsers = INITIAL_STORE_STATE.users.filter(
      (u) => !existingEmails.has(u.email.trim().toLowerCase())
    );
    const baseStudents = Array.isArray(parsed.students) ? parsed.students : INITIAL_STORE_STATE.students;
    const nextUsers = ensureStudentLoginAccounts(
      baseStudents,
      missingSeedUsers.length > 0 ? [...parsed.users, ...missingSeedUsers] : parsed.users
    );
    const hasMissingChat = !Array.isArray(parsed.chatMessages);
    const needsMultiClassChatSeed = !(parsed as { classChatMultiSeeded?: boolean }).classChatMultiSeeded;
    const needsSameClassCleanup = !(parsed as { strictSameClassRestored?: boolean }).strictSameClassRestored;
    let nextChatMessages = hasMissingChat
      ? INITIAL_STORE_STATE.chatMessages
      : (parsed.chatMessages as ChatMessage[]);

    if (!hasMissingChat && needsMultiClassChatSeed) {
      const existingChatIds = new Set(nextChatMessages.map((m) => m.id));
      const missingSeeds = INITIAL_STORE_STATE.chatMessages.filter(
        (m) => !existingChatIds.has(m.id)
      );
      if (missingSeeds.length > 0) {
        nextChatMessages = [...nextChatMessages, ...missingSeeds];
      }
    }

    if (needsSameClassCleanup) {
      nextChatMessages = nextChatMessages.filter((m) => m.channelId !== 'all:students');
    }

    const safeMonthlyConfig = sanitizeMonthlyTestConfig(
      parsed.monthlyTestConfig,
      INITIAL_STORE_STATE.monthlyTestConfig
    );

    const needsMorning8Migration = !(parsed as { telegramMorning8Migration?: boolean })
      .telegramMorning8Migration;
    const baseTelegramConfig = parsed.telegramConfig ?? INITIAL_STORE_STATE.telegramConfig;
    const nextTelegramConfig = needsMorning8Migration
      ? {
          ...INITIAL_STORE_STATE.telegramConfig,
          ...baseTelegramConfig,
          dispatchTime: '08:00',
          autoDispatchEnabled: true,
          dispatchMode: baseTelegramConfig.dispatchMode ?? 'per_class',
          lastDispatchedDate:
            baseTelegramConfig.dispatchTime !== '08:00'
              ? undefined
              : baseTelegramConfig.lastDispatchedDate,
        }
      : {
          ...INITIAL_STORE_STATE.telegramConfig,
          ...baseTelegramConfig,
        };

    const result: ClassroomStoreState & {
      bsbChsbMigrated?: boolean;
      demoBsbChsbV2Seeded?: boolean;
      classChatMultiSeeded?: boolean;
      strictSameClassRestored?: boolean;
      telegramMorning8Migration?: boolean;
    } = {
      ...INITIAL_STORE_STATE,
      ...parsed,
      users: nextUsers,
      classrooms: nextClassrooms,
      grades: nextGrades,
      notifications: nextNotifications,
      lessons: backfillLessons(parsed.lessons),
      practiceTests:
        Array.isArray(parsed.practiceTests) && parsed.practiceTests.length > 0
          ? parsed.practiceTests
          : INITIAL_STORE_STATE.practiceTests,
      testAttempts: Array.isArray(parsed.testAttempts)
        ? parsed.testAttempts
        : INITIAL_STORE_STATE.testAttempts,
      chatMessages: nextChatMessages,
      telegramConfig: nextTelegramConfig,
      monthlyTestConfig: safeMonthlyConfig,
      bsbChsbMigrated: true,
      demoBsbChsbV2Seeded: true,
      classChatMultiSeeded: true,
      strictSameClassRestored: true,
      telegramMorning8Migration: true,
    };

    const monthlyCheck = ensureMonthlyTestsIfDue(result);

    if (
      monthlyCheck.updated ||
      needsBsbMigration ||
      needsDemoBsbBackfill ||
      missingSeedUsers.length > 0 ||
      nextUsers.length !== parsed.users.length ||
      hasMissingChat ||
      needsMultiClassChatSeed ||
      needsSameClassCleanup ||
      needsMorning8Migration
    ) {
      writeDb(monthlyCheck.db);
    }

    return monthlyCheck.db;
  } catch {
    return INITIAL_STORE_STATE;
  }
}

function sanitizeMonthlyTestConfig(
  raw: Partial<MonthlyTestConfig> | undefined,
  fallback: MonthlyTestConfig
): MonthlyTestConfig {
  const safeDay = Math.max(1, Math.min(28, Math.round(Number(raw?.dayOfMonth ?? fallback.dayOfMonth) || 1)));
  const safeCount = Math.max(
    3,
    Math.min(10, Math.round(Number(raw?.testsPerSubjectCount ?? fallback.testsPerSubjectCount) || 5))
  );
  const lastGeneratedMonth =
    typeof raw?.lastGeneratedMonth === 'string' && /^\d{4}-\d{2}$/.test(raw.lastGeneratedMonth.trim())
      ? raw.lastGeneratedMonth.trim()
      : fallback.lastGeneratedMonth;
  return {
    autoRefreshEnabled:
      typeof raw?.autoRefreshEnabled === 'boolean'
        ? raw.autoRefreshEnabled
        : fallback.autoRefreshEnabled,
    lastGeneratedMonth,
    dayOfMonth: safeDay,
    testsPerSubjectCount: safeCount,
  };
}

function ensureMonthlyTestsIfDue(db: ClassroomStoreState): {
  db: ClassroomStoreState;
  updated: boolean;
} {
  const config = sanitizeMonthlyTestConfig(db.monthlyTestConfig, INITIAL_STORE_STATE.monthlyTestConfig);
  if (!config.autoRefreshEnabled) {
    return { db, updated: false };
  }
  const now = new Date();
  const currentMonthKey = getCurrentMonthKey(now);
  if (now.getDate() < config.dayOfMonth || config.lastGeneratedMonth >= currentMonthKey) {
    return { db, updated: false };
  }

  const alreadyExists = db.practiceTests.some((t) => t.isAutoMonthly && t.monthKey === currentMonthKey);
  const todayStr = now.toISOString().slice(0, 10);
  const newTests = alreadyExists
    ? []
    : generateMonthlyTestsFromBank(currentMonthKey, 'Avtomatik oylik tizim', todayStr);

  return {
    db: {
      ...db,
      practiceTests: [...newTests, ...db.practiceTests],
      monthlyTestConfig: {
        ...config,
        lastGeneratedMonth: currentMonthKey,
      },
    },
    updated: true,
  };
}

function writeDb(nextState: ClassroomStoreState): void {
  ensureDataDir();
  const resolved = path.resolve(DB_FILE_PATH);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid database file path');
  }
  const tmpPath = path.resolve(DATA_DIR, `sinfreja-db.${process.pid}.tmp.json`);
  fs.writeFileSync(tmpPath, JSON.stringify(nextState, null, 2), 'utf-8');
  fs.renameSync(tmpPath, resolved);
}

function base64UrlEncode(value: string): string {
  return Buffer.from(value, 'utf-8').toString('base64url');
}

function base64UrlDecode(value: string): string {
  return Buffer.from(value, 'base64url').toString('utf-8');
}

function signToken(payload: AuthTokenPayload): string {
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf-8');
  const b = Buffer.from(expectedSig, 'utf-8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as AuthTokenPayload;
    if (!parsed || !parsed.userId || !parsed.role || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function safeHashEqual(expectedHash: string, candidateRaw: string): boolean {
  const computed = hashPassword(candidateRaw);
  const a = Buffer.from(computed, 'utf-8');
  const b = Buffer.from(expectedHash, 'utf-8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function ensureStudentLoginAccounts(
  students: ClassroomStoreState['students'],
  existingUsers: UserAccount[]
): UserAccount[] {
  const linkedIds = new Set(
    existingUsers
      .filter((u) => u.role === 'student' && u.linkedStudentId)
      .map((u) => u.linkedStudentId!)
  );
  const usedEmails = new Set(existingUsers.map((u) => u.email.trim().toLowerCase()));
  const additions: UserAccount[] = [];
  const defaultHash = hashPassword('student123');

  for (const stu of students) {
    if (stu.status === 'archived') continue;
    if (linkedIds.has(stu.id)) continue;

    const slugBase =
      stu.fullName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '.')
        .replace(/^\.+|\.+$/g, '') || stu.id.toLowerCase();
    const codeSuffix = stu.studentCode.toLowerCase().replace(/[^a-z0-9]+/g, '') || '001';
    let candidateEmail = `${slugBase}.${codeSuffix}@sinfreja.uz`;
    let counter = 1;
    while (usedEmails.has(candidateEmail)) {
      counter += 1;
      candidateEmail = `${slugBase}.${codeSuffix}.${counter}@sinfreja.uz`;
    }
    usedEmails.add(candidateEmail);
    linkedIds.add(stu.id);
    additions.push({
      id: `usr-${stu.id}`,
      fullName: stu.fullName,
      email: candidateEmail,
      passwordHash: defaultHash,
      role: 'student',
      isActive: true,
      createdAt: new Date().toISOString().slice(0, 10),
      linkedStudentId: stu.id,
    });
  }

  return additions.length > 0 ? [...existingUsers, ...additions] : existingUsers;
}

function sanitizeUser(user: UserAccount): UserAccount {
  return {
    ...user,
    passwordHash: '',
  };
}

function filterStateForUser(db: ClassroomStoreState, auth: AuthTokenPayload): ClassroomStoreState {
  const sanitizedUsers = db.users.map(sanitizeUser);

  if (auth.role === 'admin') {
    return {
      ...db,
      users: sanitizedUsers,
    };
  }

  if (auth.role === 'teacher') {
    // Teachers do not participate in or read peer student chat
    return {
      ...db,
      users: sanitizedUsers,
      chatMessages: [],
    };
  }

  // Student and Parent roles only receive their own / linked child's records
  const linkedId = auth.linkedStudentId;
  const ownStudent = db.students.find((s) => s.id === linkedId) ?? null;
  const ownClassId = ownStudent?.classroomId ?? db.activeClassroomId;
  const activeClassmateIds = new Set(
    db.students
      .filter((s) => s.status !== 'archived' && s.classroomId === ownClassId)
      .map((s) => s.id)
  );

  return {
    users: sanitizedUsers.filter((u) => u.id === auth.userId),
    teachers: db.teachers,
    subjects: db.subjects,
    classSubjects: db.classSubjects.filter((cs) => cs.classId === ownClassId),
    classrooms: db.classrooms.filter((c) => c.id === ownClassId),
    students: ownStudent ? [ownStudent] : [],
    attendanceRecords: ownStudent
      ? db.attendanceRecords.filter((a) => a.studentId === ownStudent.id)
      : [],
    lessons: db.lessons.filter((l) => l.classroomId === ownClassId),
    homeworks: db.homeworks
      .filter((h) => h.classroomId === ownClassId)
      .map((h) => ({
        ...h,
        submissions:
          ownStudent && h.submissions[ownStudent.id]
            ? { [ownStudent.id]: h.submissions[ownStudent.id] }
            : {},
      })),
    grades: ownStudent ? db.grades.filter((g) => g.studentId === ownStudent.id) : [],
    graphics: db.graphics.filter((g) => g.classroomId === ownClassId),
    transfers: ownStudent ? db.transfers.filter((t) => t.studentId === ownStudent.id) : [],
    notifications: ownStudent
      ? db.notifications.filter((n) => n.studentId === ownStudent.id)
      : [],
    practiceTests: db.practiceTests.filter(
      (t) => t.classroomId === 'all' || t.classroomId === ownClassId
    ),
    testAttempts: ownStudent
      ? db.testAttempts.filter((a) => a.studentId === ownStudent.id)
      : [],
    chatMessages:
      auth.role === 'student' && ownStudent && ownStudent.status !== 'archived'
        ? db.chatMessages.filter((m) => {
            if (m.classroomId !== ownClassId) return false;
            if (m.channelId === `class:${ownClassId}`) return true;
            if (m.channelId.startsWith('dm:')) {
              const isParticipant =
                m.senderStudentId === ownStudent.id || m.recipientStudentId === ownStudent.id;
              return (
                isParticipant &&
                activeClassmateIds.has(m.senderStudentId) &&
                Boolean(m.recipientStudentId && activeClassmateIds.has(m.recipientStudentId))
              );
            }
            return false;
          })
        : [],
    telegramLogs: [],
    telegramConfig: {
      ...(db.telegramConfig ?? INITIAL_STORE_STATE.telegramConfig),
      botToken: '',
    },
    monthlyTestConfig: db.monthlyTestConfig ?? INITIAL_STORE_STATE.monthlyTestConfig,
    activeClassroomId: ownClassId,
  };
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Avtorizatsiya talab qilinadi.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sessiya muddati tugagan yoki token yaroqsiz.' });
    return;
  }
  const db = readDb();
  const user = db.users.find((u) => u.id === payload.userId);
  if (!user || !user.isActive) {
    res.status(403).json({ error: 'Foydalanuvchi faol emas.' });
    return;
  }
  req.authUser = {
    userId: user.id,
    role: user.role,
    fullName: user.fullName,
    linkedStudentId: user.linkedStudentId,
    exp: payload.exp,
  };
  next();
}

const imageBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    apiVersion: 'v1beta',
    timeout: 300_000,
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  const resolvePublicOrigin = (req: Request): string => {
    const envUrl = process.env.APP_URL?.trim();
    if (envUrl && /^https?:\/\//i.test(envUrl)) {
      return envUrl.replace(/\/+$/, '');
    }
    const rawProto = req.headers['x-forwarded-proto'];
    const proto = typeof rawProto === 'string' && rawProto.split(',')[0].trim() === 'https'
      ? 'https'
      : req.protocol === 'https'
        ? 'https'
        : 'http';
    const rawHost = req.get('host') || `localhost:${PORT}`;
    const safeHost = rawHost.replace(/[^a-zA-Z0-9.\-:]/g, '');
    return `${proto}://${safeHost}`;
  };

  app.get('/robots.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        '',
        `Sitemap: ${origin}/sitemap.xml`,
        '',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolvePublicOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const escapeXml = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${escapeXml(origin)}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`
    );
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storage: 'file-json',
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = (req.body ?? {}) as { email?: string; password?: string };
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      res.status(400).json({ error: 'Elektron pochta va parol kiritilishi shart.' });
      return;
    }

    const db = readDb();
    const cleanEmail = email.trim().toLowerCase();
    const matched = db.users.find((u) => u.email.trim().toLowerCase() === cleanEmail);
    if (!matched) {
      res.status(401).json({ error: 'Bunday elektron pochta tizimda topilmadi.' });
      return;
    }
    if (!matched.isActive) {
      res.status(403).json({ error: 'Ushbu foydalanuvchi akkaunti vaqtincha faolsizlantirilgan.' });
      return;
    }
    if (!safeHashEqual(matched.passwordHash, password)) {
      res.status(401).json({ error: 'Parol noto‘g‘ri kiritildi.' });
      return;
    }

    const token = signToken({
      userId: matched.id,
      role: matched.role,
      fullName: matched.fullName,
      linkedStudentId: matched.linkedStudentId,
      exp: Date.now() + TOKEN_TTL_MS,
    });

    res.json({
      token,
      user: sanitizeUser(matched),
    });
  });

  app.get('/api/store', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    res.json({
      state: filterStateForUser(db, req.authUser!),
      syncedAt: new Date().toISOString(),
    });
  });

function scoreAttemptServerSide(
  rawAttempt: Partial<TestAttempt>,
  test: PracticeTest,
  studentInfo?: { id: string; fullName: string; classroomId: string }
): TestAttempt | null {
  if (!test || !Array.isArray(test.questions) || test.questions.length === 0) return null;
  const id = typeof rawAttempt.id === 'string' && rawAttempt.id.trim() ? rawAttempt.id.trim().slice(0, 64) : '';
  if (!id) return null;

  const rawAnswers = Array.isArray(rawAttempt.answers) ? rawAttempt.answers : [];
  const normalizedAnswers = test.questions.map((_, idx) => {
    const val = Number(rawAnswers[idx]);
    return Number.isInteger(val) && val >= 0 && val <= 3 ? val : -1;
  });

  let score = 0;
  test.questions.forEach((q, idx) => {
    if (normalizedAnswers[idx] === q.correctIndex) {
      score += 1;
    }
  });
  const total = test.questions.length;
  const percent = total > 0 ? Math.round((score / total) * 100) : 0;

  return {
    id,
    testId: test.id,
    studentId: studentInfo?.id ?? String(rawAttempt.studentId ?? '').slice(0, 64),
    studentName: studentInfo?.fullName ?? String(rawAttempt.studentName ?? 'O‘quvchi').slice(0, 120),
    classroomId: studentInfo?.classroomId ?? String(rawAttempt.classroomId ?? test.classroomId).slice(0, 64),
    answers: normalizedAnswers,
    score,
    total,
    percent,
    submittedAt:
      typeof rawAttempt.submittedAt === 'string' && rawAttempt.submittedAt.trim()
        ? rawAttempt.submittedAt.trim().slice(0, 32)
        : new Date().toISOString().slice(0, 16).replace('T', ' '),
  };
}

function sanitizePracticeTest(
  raw: Partial<PracticeTest>,
  fallbackCreator: string
): PracticeTest | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 64) : '';
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 140) : '';
  const subject = typeof raw.subject === 'string' ? raw.subject.trim().slice(0, 80) : '';
  const classroomId = typeof raw.classroomId === 'string' ? raw.classroomId.trim().slice(0, 64) : 'all';
  if (!id || !title || !subject || !classroomId) return null;

  const allowedDiff = new Set<TestDifficulty>(['boshlangich', 'orta', 'yuqori']);
  const difficulty: TestDifficulty = allowedDiff.has(raw.difficulty as TestDifficulty)
    ? (raw.difficulty as TestDifficulty)
    : 'orta';

  const durationMinutes = Math.max(1, Math.min(120, Math.round(Number(raw.durationMinutes) || 10)));
  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
  const questions: PracticeTestQuestion[] = [];
  for (const rq of rawQuestions) {
    if (!rq || typeof rq !== 'object') continue;
    const qId = typeof rq.id === 'string' && rq.id.trim() ? rq.id.trim().slice(0, 64) : `q-${questions.length + 1}`;
    const qText = typeof rq.question === 'string' ? rq.question.trim().slice(0, 500) : '';
    const opts = Array.isArray(rq.options) ? rq.options.slice(0, 4).map((o) => String(o ?? '').trim().slice(0, 240)) : [];
    if (!qText || opts.length !== 4 || opts.some((o) => !o)) continue;
    const correctIndex = Number.isInteger(rq.correctIndex) && rq.correctIndex >= 0 && rq.correctIndex <= 3 ? rq.correctIndex : 0;
    const explanation = typeof rq.explanation === 'string' ? rq.explanation.trim().slice(0, 600) : '';
    questions.push({
      id: qId,
      question: qText,
      options: [opts[0], opts[1], opts[2], opts[3]],
      correctIndex,
      explanation,
    });
  }
  if (questions.length === 0) return null;

  let endsAt: string | undefined;
  if (typeof raw.endsAt === 'string' && raw.endsAt.trim()) {
    const parsedEnd = new Date(raw.endsAt.trim());
    if (!Number.isNaN(parsedEnd.getTime())) {
      endsAt = parsedEnd.toISOString();
    }
  }

  return {
    id,
    title,
    subject,
    classroomId,
    difficulty,
    durationMinutes,
    createdBy:
      typeof raw.createdBy === 'string' && raw.createdBy.trim()
        ? raw.createdBy.trim().slice(0, 120)
        : fallbackCreator,
    createdAt:
      typeof raw.createdAt === 'string' && raw.createdAt.trim()
        ? raw.createdAt.trim().slice(0, 20)
        : new Date().toISOString().slice(0, 10),
    endsAt,
    monthKey:
      typeof raw.monthKey === 'string' && /^\d{4}-\d{2}$/.test(raw.monthKey.trim())
        ? raw.monthKey.trim()
        : undefined,
    isAutoMonthly: typeof raw.isAutoMonthly === 'boolean' ? raw.isAutoMonthly : undefined,
    questions,
  };
}

function sanitizeLessonSlot(raw: Partial<LessonSlot>): LessonSlot | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 64) : '';
  const classroomId = typeof raw.classroomId === 'string' ? raw.classroomId.trim().slice(0, 64) : '';
  const subject = typeof raw.subject === 'string' ? raw.subject.trim().slice(0, 80) : '';
  const teacher = typeof raw.teacher === 'string' ? raw.teacher.trim().slice(0, 120) : '';
  if (!id || !classroomId || !subject || !teacher) return null;

  const allowedDays = new Set(['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sha']);
  if (!raw.day || !allowedDays.has(raw.day)) return null;
  const period = Math.max(1, Math.min(8, Math.round(Number(raw.period) || 1)));

  return {
    id,
    classroomId,
    day: raw.day,
    period,
    startTime: typeof raw.startTime === 'string' ? raw.startTime.trim().slice(0, 10) : '08:30',
    endTime: typeof raw.endTime === 'string' ? raw.endTime.trim().slice(0, 10) : '09:15',
    subject,
    teacher,
    room: typeof raw.room === 'string' && raw.room.trim() ? raw.room.trim().slice(0, 40) : '204-xona',
    topic: typeof raw.topic === 'string' && raw.topic.trim() ? raw.topic.trim().slice(0, 200) : undefined,
    textbookPage:
      typeof raw.textbookPage === 'string' && raw.textbookPage.trim()
        ? raw.textbookPage.trim().slice(0, 120)
        : undefined,
    dailyHomework:
      typeof raw.dailyHomework === 'string' && raw.dailyHomework.trim()
        ? raw.dailyHomework.trim().slice(0, 240)
        : undefined,
  };
}

  app.put('/api/store', requireAuth, (req: AuthenticatedRequest, res) => {
    const auth = req.authUser!;
    const incoming = req.body as Partial<ClassroomStoreState> | undefined;
    if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.classrooms)) {
      res.status(400).json({ error: 'Yuborilgan ma’lumotlar tuzilmasi noto‘g‘ri.' });
      return;
    }

    const currentDb = readDb();
    const testById = new Map(currentDb.practiceTests.map((t) => [t.id, t]));

    if (auth.role === 'student' || auth.role === 'parent') {
      // Students and parents may mark their own notifications as read;
      // Students may also submit new practice test attempts (score calculated server-side).
      const incomingNotifList = Array.isArray(incoming.notifications) ? incoming.notifications : [];
      const readSet = new Set(
        incomingNotifList
          .filter((n) => n.studentId === auth.linkedStudentId && n.read)
          .map((n) => n.id)
      );

      let nextTestAttempts = currentDb.testAttempts;
      if (auth.role === 'student' && auth.linkedStudentId && Array.isArray(incoming.testAttempts)) {
        const ownStudent = currentDb.students.find((s) => s.id === auth.linkedStudentId);
        if (ownStudent) {
          const existingAttemptIds = new Set(currentDb.testAttempts.map((a) => a.id));
          const newValidAttempts: TestAttempt[] = [];
          for (const rawAttempt of incoming.testAttempts) {
            if (!rawAttempt || typeof rawAttempt !== 'object') continue;
            if (!rawAttempt.id || existingAttemptIds.has(rawAttempt.id)) continue;
            const test = testById.get(rawAttempt.testId);
            if (!test) continue;
            if (test.classroomId !== 'all' && test.classroomId !== ownStudent.classroomId) continue;
            if (test.endsAt) {
              const endMs = new Date(test.endsAt).getTime();
              if (!Number.isNaN(endMs) && Date.now() > endMs + 15_000) {
                res.status(400).json({
                  error: 'Test tugash vaqti o‘tib ketgan — javoblar qabul qilinmadi.',
                });
                return;
              }
            }
            const scored = scoreAttemptServerSide(rawAttempt, test, {
              id: ownStudent.id,
              fullName: ownStudent.fullName,
              classroomId: ownStudent.classroomId,
            });
            if (scored) {
              existingAttemptIds.add(scored.id);
              newValidAttempts.push(scored);
            }
          }
          if (newValidAttempts.length > 0) {
            nextTestAttempts = [...newValidAttempts, ...currentDb.testAttempts];
          }
        }
      }

      const updatedDb: ClassroomStoreState = {
        ...currentDb,
        notifications: currentDb.notifications.map((n) =>
          n.studentId === auth.linkedStudentId && readSet.has(n.id) ? { ...n, read: true } : n
        ),
        testAttempts: nextTestAttempts,
        chatMessages: currentDb.chatMessages,
      };
      writeDb(updatedDb);
      res.json({
        state: filterStateForUser(updatedDb, auth),
        syncedAt: new Date().toISOString(),
      });
      return;
    }

    if (auth.role === 'teacher') {
      // Teachers can manage students, attendance, grades, homeworks, lessons, notifications, and graphics
      // only for classrooms/subjects assigned to them; structural tables stay server-controlled.
      const teacherNameLower = auth.fullName.trim().toLowerCase();
      const allowedClassroomIds = new Set(
        currentDb.classrooms
          .filter(
            (cls) =>
              cls.curator.trim().toLowerCase() === teacherNameLower ||
              (cls.subjectTeachers ?? []).some(
                (st) => st.teacher.trim().toLowerCase() === teacherNameLower
              )
          )
          .map((c) => c.id)
      );

      const allowedSubjectPairs = new Set<string>();
      for (const cls of currentDb.classrooms) {
        for (const st of cls.subjectTeachers ?? []) {
          if (st.teacher.trim().toLowerCase() === teacherNameLower) {
            allowedSubjectPairs.add(`${cls.id}::${st.subject.trim().toLowerCase()}`);
          }
        }
      }

      const incomingGrades = Array.isArray(incoming.grades)
        ? incoming.grades.map(migrateLegacyGradeRecord)
        : currentDb.grades;
      for (const g of incomingGrades) {
        if (g.assessmentType === 'fb') {
          if (g.maxScore <= 0 || g.maxScore > 10 || g.score < 1 || g.score > g.maxScore) {
            res.status(400).json({
              error: 'Kunlik baho (FB) 1 dan 10 ballgacha bo‘lishi shart.',
            });
            return;
          }
        } else if (g.maxScore <= 0 || g.score < 0 || g.score > g.maxScore) {
          res.status(400).json({ error: 'Baholash qiymati ruxsat etilgan diapazondan tashqarida.' });
          return;
        }
      }

      const untouchedGrades = currentDb.grades.filter(
        (g) => !allowedSubjectPairs.has(`${g.classroomId}::${g.subject.trim().toLowerCase()}`)
      );
      const ownedIncomingGrades = incomingGrades.filter((g) =>
        allowedSubjectPairs.has(`${g.classroomId}::${g.subject.trim().toLowerCase()}`)
      );
      const combinedTeacherGrades = [...ownedIncomingGrades, ...untouchedGrades];
      const existingGradeIdSet = new Set(currentDb.grades.map((g) => g.id));
      const addedOrEditedOwned = ownedIncomingGrades.filter((g) => {
        const prev = currentDb.grades.find((c) => c.id === g.id);
        return !prev || prev.date !== g.date || prev.assessmentType !== g.assessmentType;
      });
      if (addedOrEditedOwned.length > 0) {
        const byScope = new Map<string, GradeRecord[]>();
        for (const g of combinedTeacherGrades) {
          const k = `${g.studentId}::${g.subject.trim().toLowerCase()}::${g.quarter ?? 2}`;
          const arr = byScope.get(k) ?? [];
          arr.push(g);
          byScope.set(k, arr);
        }
        for (const g of addedOrEditedOwned) {
          const k = `${g.studentId}::${g.subject.trim().toLowerCase()}::${g.quarter ?? 2}`;
          const scope = byScope.get(k) ?? [];
          const bsbs = scope.filter((x) => x.assessmentType === 'bsb');
          const chsbs = scope.filter((x) => x.assessmentType === 'chsb');
          if (g.assessmentType === 'chsb') {
            if (bsbs.length === 0) {
              res.status(400).json({
                error: `Haqiqiy tartib bo‘yicha ${g.subject} (${g.quarter ?? 2}-chorak) uchun CHSBdan oldin BSB kiritilishi shart.`,
              });
              return;
            }
            const latestBsbDate = bsbs.reduce((m, x) => (x.date > m ? x.date : m), bsbs[0].date);
            if (g.date < latestBsbDate) {
              res.status(400).json({
                error: `CHSB sanasi (${g.date}) BSB sanasidan (${latestBsbDate}) oldin bo‘lishi mumkin emas.`,
              });
              return;
            }
          } else if (g.assessmentType === 'bsb' && chsbs.length > 0 && !existingGradeIdSet.has(g.id)) {
            const earliestChsbDate = chsbs.reduce((m, x) => (x.date < m ? x.date : m), chsbs[0].date);
            if (g.date > earliestChsbDate) {
              res.status(400).json({
                error: `BSB sanasi (${g.date}) CHSB sanasidan (${earliestChsbDate}) oldin bo‘lishi kerak.`,
              });
              return;
            }
          }
        }
      }

      const allowedAttendanceStatuses = new Set(['keldi', 'kechikdi', 'sababli', 'kelmadi']);
      const incomingAttendance = Array.isArray(incoming.attendanceRecords)
        ? incoming.attendanceRecords
        : currentDb.attendanceRecords;
      const untouchedAttendance = currentDb.attendanceRecords.filter(
        (a) => !allowedClassroomIds.has(a.classId)
      );
      const ownedIncomingAttendance = incomingAttendance.filter(
        (a) => allowedClassroomIds.has(a.classId) && allowedAttendanceStatuses.has(a.status)
      );

      // Enforce unique (studentId, lessonDate)
      const dedupedAttendanceMap = new Map<string, typeof ownedIncomingAttendance[number]>();
      for (const rec of [...untouchedAttendance, ...ownedIncomingAttendance]) {
        dedupedAttendanceMap.set(`${rec.studentId}::${rec.lessonDate}`, rec);
      }

      // Students: preserve students outside teacher's classrooms; allow add/edit/archive inside allowedClassroomIds
      const existingStudentsById = new Map(currentDb.students.map((s) => [s.id, s]));
      const untouchedStudents = currentDb.students.filter(
        (s) => !allowedClassroomIds.has(s.classroomId)
      );

      let nextStudents = currentDb.students;
      if (Array.isArray(incoming.students)) {
        const seenIds = new Set(untouchedStudents.map((s) => s.id));
        const managedIncoming: typeof currentDb.students = [];

        for (const rawStu of incoming.students) {
          if (!rawStu || typeof rawStu !== 'object') continue;
          const id = typeof rawStu.id === 'string' ? rawStu.id.trim() : '';
          const fullName = typeof rawStu.fullName === 'string' ? rawStu.fullName.trim().slice(0, 120) : '';
          const classroomId = typeof rawStu.classroomId === 'string' ? rawStu.classroomId : '';
          if (!id || !fullName || !allowedClassroomIds.has(classroomId)) continue;
          if (seenIds.has(id)) continue;

          const existingStu = existingStudentsById.get(id);
          if (existingStu && !allowedClassroomIds.has(existingStu.classroomId)) {
            continue;
          }

          seenIds.add(id);
          const safeAttendance = allowedAttendanceStatuses.has(rawStu.attendance)
            ? rawStu.attendance
            : existingStu?.attendance ?? 'keldi';
          const safeStatus = rawStu.status === 'archived' ? 'archived' : 'active';
          const safeBirthYear = Math.max(2000, Math.min(2022, Math.round(Number(rawStu.birthYear) || 2011)));
          const safeAvgGrade = Math.max(1, Math.min(5, Number(rawStu.averageGrade) || 4));
          const safeSeatRow = Math.max(1, Math.min(6, Math.round(Number(rawStu.seatRow) || 1)));
          const safeSeatCol = Math.max(1, Math.min(4, Math.round(Number(rawStu.seatCol) || 1)));

          managedIncoming.push({
            id,
            userId: existingStu?.userId,
            classroomId,
            fullName,
            studentCode:
              typeof rawStu.studentCode === 'string' && rawStu.studentCode.trim()
                ? rawStu.studentCode.trim().slice(0, 24)
                : existingStu?.studentCode ?? 'O-001',
            birthYear: safeBirthYear,
            status: safeStatus,
            parentPhone:
              typeof rawStu.parentPhone === 'string' && rawStu.parentPhone.trim()
                ? rawStu.parentPhone.trim().slice(0, 40)
                : 'Kiritilmagan',
            attendance: safeAttendance,
            averageGrade: safeAvgGrade,
            seatRow: safeSeatRow,
            seatCol: safeSeatCol,
            notes: typeof rawStu.notes === 'string' ? rawStu.notes.trim().slice(0, 400) : '',
            historyPreserved:
              typeof rawStu.historyPreserved === 'boolean'
                ? rawStu.historyPreserved
                : existingStu?.historyPreserved ?? true,
          });
        }

        nextStudents = [...untouchedStudents, ...managedIncoming];
      }

      const untouchedTransfers = currentDb.transfers.filter(
        (t) => !allowedClassroomIds.has(t.fromClassroomId) || !allowedClassroomIds.has(t.toClassroomId)
      );
      const allowedIncomingTransfers = Array.isArray(incoming.transfers)
        ? incoming.transfers.filter(
            (t) => allowedClassroomIds.has(t.fromClassroomId) && allowedClassroomIds.has(t.toClassroomId)
          )
        : currentDb.transfers.filter(
            (t) => allowedClassroomIds.has(t.fromClassroomId) && allowedClassroomIds.has(t.toClassroomId)
          );

      // Lessons: scope to allowedClassroomIds while sanitizing topic/textbookPage/dailyHomework
      const untouchedLessons = currentDb.lessons.filter(
        (l) => !allowedClassroomIds.has(l.classroomId)
      );
      const ownedLessons = Array.isArray(incoming.lessons)
        ? incoming.lessons
            .map(sanitizeLessonSlot)
            .filter((l): l is LessonSlot => l !== null && allowedClassroomIds.has(l.classroomId))
        : currentDb.lessons.filter((l) => allowedClassroomIds.has(l.classroomId));

      // Practice tests & attempts scoped cleanly
      const untouchedTests = currentDb.practiceTests.filter(
        (t) => t.classroomId !== 'all' && !allowedClassroomIds.has(t.classroomId)
      );
      const managedTests = Array.isArray(incoming.practiceTests)
        ? incoming.practiceTests
            .map((t) => sanitizePracticeTest(t, auth.fullName))
            .filter(
              (t): t is PracticeTest =>
                t !== null && (t.classroomId === 'all' || allowedClassroomIds.has(t.classroomId))
            )
        : currentDb.practiceTests.filter(
            (t) => t.classroomId === 'all' || allowedClassroomIds.has(t.classroomId)
          );
      const nextPracticeTests = [...managedTests, ...untouchedTests];
      const nextTestMap = new Map(nextPracticeTests.map((t) => [t.id, t]));

      const untouchedAttempts = currentDb.testAttempts.filter(
        (a) => !allowedClassroomIds.has(a.classroomId)
      );
      const ownedAttempts = Array.isArray(incoming.testAttempts)
        ? incoming.testAttempts
            .filter((a) => a && allowedClassroomIds.has(a.classroomId))
            .map((a) => {
              const matchedTest = nextTestMap.get(a.testId);
              return matchedTest ? scoreAttemptServerSide(a, matchedTest) : null;
            })
            .filter((a): a is TestAttempt => a !== null)
        : currentDb.testAttempts.filter((a) => allowedClassroomIds.has(a.classroomId));

      const updatedDb: ClassroomStoreState = {
        ...currentDb,
        users: ensureStudentLoginAccounts(nextStudents, currentDb.users),
        attendanceRecords: Array.from(dedupedAttendanceMap.values()),
        grades: [...ownedIncomingGrades, ...untouchedGrades],
        homeworks: Array.isArray(incoming.homeworks) ? incoming.homeworks : currentDb.homeworks,
        lessons: [...ownedLessons, ...untouchedLessons],
        graphics: Array.isArray(incoming.graphics) ? incoming.graphics : currentDb.graphics,
        notifications: Array.isArray(incoming.notifications)
          ? incoming.notifications
          : currentDb.notifications,
        students: nextStudents,
        transfers: [...allowedIncomingTransfers, ...untouchedTransfers],
        practiceTests: nextPracticeTests,
        testAttempts: [...ownedAttempts, ...untouchedAttempts],
        chatMessages: currentDb.chatMessages,
        telegramLogs: Array.isArray(incoming.telegramLogs)
          ? incoming.telegramLogs
          : currentDb.telegramLogs,
        telegramConfig: incoming.telegramConfig
          ? {
              ...currentDb.telegramConfig,
              ...incoming.telegramConfig,
              ...(incoming.telegramConfig.dispatchTime &&
              incoming.telegramConfig.dispatchTime !== currentDb.telegramConfig?.dispatchTime
                ? { lastDispatchedDate: undefined }
                : {}),
            }
          : currentDb.telegramConfig,
        monthlyTestConfig: incoming.monthlyTestConfig
          ? sanitizeMonthlyTestConfig(
              incoming.monthlyTestConfig,
              currentDb.monthlyTestConfig ?? INITIAL_STORE_STATE.monthlyTestConfig
            )
          : currentDb.monthlyTestConfig ?? INITIAL_STORE_STATE.monthlyTestConfig,
        classrooms: Array.isArray(incoming.classrooms)
          ? currentDb.classrooms.map((existingCls) => {
              if (!allowedClassroomIds.has(existingCls.id)) return existingCls;
              const updatedCls = incoming.classrooms?.find((c) => c.id === existingCls.id);
              return updatedCls?.gradingScale
                ? { ...existingCls, gradingScale: updatedCls.gradingScale }
                : existingCls;
            })
          : currentDb.classrooms,
        activeClassroomId: incoming.activeClassroomId ?? currentDb.activeClassroomId,
      };

      writeDb(updatedDb);
      res.json({
        state: filterStateForUser(updatedDb, auth),
        syncedAt: new Date().toISOString(),
      });
      return;
    }

    // Admin: preserve stored password hashes if client omitted them, and recompute attempt scores server-side
    const existingHashById = new Map(currentDb.users.map((u) => [u.id, u.passwordHash]));
    const incomingUsers = Array.isArray(incoming.users) ? incoming.users : currentDb.users;
    const mergedUsers = incomingUsers.map((u) => ({
      ...u,
      passwordHash:
        u.passwordHash && u.passwordHash.trim()
          ? u.passwordHash
          : existingHashById.get(u.id) ?? hashPassword('teacher123'),
    }));

    const nextPracticeTests = Array.isArray(incoming.practiceTests)
      ? incoming.practiceTests
          .map((t) => sanitizePracticeTest(t, auth.fullName))
          .filter((t): t is PracticeTest => t !== null)
      : currentDb.practiceTests;
    const adminTestMap = new Map(nextPracticeTests.map((t) => [t.id, t]));
    const nextTestAttempts = Array.isArray(incoming.testAttempts)
      ? incoming.testAttempts
          .map((a) => {
            const matchedTest = a ? adminTestMap.get(a.testId) : undefined;
            return matchedTest ? scoreAttemptServerSide(a, matchedTest) : null;
          })
          .filter((a): a is TestAttempt => a !== null)
      : currentDb.testAttempts;

    const incomingAdminGrades = Array.isArray(incoming.grades)
      ? incoming.grades.map(migrateLegacyGradeRecord)
      : currentDb.grades;
    for (const g of incomingAdminGrades) {
      if (g.assessmentType === 'fb') {
        if (g.maxScore <= 0 || g.maxScore > 10 || g.score < 1 || g.score > g.maxScore) {
          res.status(400).json({
            error: 'Kunlik baho (FB) 1 dan 10 ballgacha bo‘lishi shart.',
          });
          return;
        }
      } else if (g.maxScore <= 0 || g.score < 0 || g.score > g.maxScore) {
        res.status(400).json({ error: 'Baholash qiymati ruxsat etilgan diapazondan tashqarida.' });
        return;
      }
    }

    const nextAdminStudents = Array.isArray(incoming.students)
      ? incoming.students
      : currentDb.students;

    const updatedDb: ClassroomStoreState & {
      bsbChsbMigrated?: boolean;
      demoBsbChsbV2Seeded?: boolean;
      classChatMultiSeeded?: boolean;
      strictSameClassRestored?: boolean;
      allStudentsChatSeeded?: boolean;
      telegramMorning8Migration?: boolean;
    } = {
      ...currentDb,
      ...incoming,
      students: nextAdminStudents,
      grades: incomingAdminGrades,
      lessons: Array.isArray(incoming.lessons)
        ? incoming.lessons.map(sanitizeLessonSlot).filter((l): l is LessonSlot => l !== null)
        : currentDb.lessons,
      practiceTests: nextPracticeTests,
      testAttempts: nextTestAttempts,
      chatMessages: currentDb.chatMessages,
      telegramLogs: Array.isArray(incoming.telegramLogs)
        ? incoming.telegramLogs
        : currentDb.telegramLogs,
      telegramConfig: incoming.telegramConfig
        ? {
            ...currentDb.telegramConfig,
            ...incoming.telegramConfig,
            ...(incoming.telegramConfig.dispatchTime &&
            incoming.telegramConfig.dispatchTime !== currentDb.telegramConfig?.dispatchTime
              ? { lastDispatchedDate: undefined }
              : {}),
          }
        : currentDb.telegramConfig,
      monthlyTestConfig: incoming.monthlyTestConfig
        ? sanitizeMonthlyTestConfig(
            incoming.monthlyTestConfig,
            currentDb.monthlyTestConfig ?? INITIAL_STORE_STATE.monthlyTestConfig
          )
        : currentDb.monthlyTestConfig ?? INITIAL_STORE_STATE.monthlyTestConfig,
      users: ensureStudentLoginAccounts(nextAdminStudents, mergedUsers),
      bsbChsbMigrated: true,
      demoBsbChsbV2Seeded: true,
      classChatMultiSeeded: true,
      strictSameClassRestored: true,
      allStudentsChatSeeded: true,
      telegramMorning8Migration: true,
    };

    writeDb(updatedDb);
    res.json({
      state: filterStateForUser(updatedDb, auth),
      syncedAt: new Date().toISOString(),
    });
  });

  app.post('/api/layers/generate', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(400).json({
          error:
            "GEMINI_API_KEY sozlanmagan. Qatlamli SVG generatsiyasi uchun Settings > Secrets bo'limida pullik API kalitini kiriting.",
        });
        return;
      }

      const { prompt, aspectRatio, thinkingLevel } = req.body as {
        prompt?: string;
        aspectRatio?: string;
        thinkingLevel?: 'MEDIUM' | 'HIGH';
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: "Grafika tavsifi (prompt) kiritilishi shart." });
        return;
      }

      const allowedRatios = new Set([
        '1:1',
        '2:3',
        '3:2',
        '3:4',
        '4:3',
        '4:5',
        '5:4',
        '9:16',
        '16:9',
        '21:9',
      ]);

      const safeRatio = aspectRatio && allowedRatios.has(aspectRatio) ? aspectRatio : '4:3';

      const response = await imageBetaAi.models.generateContent({
        model: 'gemini-nano-banana-3',
        contents: {
          parts: [
            {
              text: prompt.trim(),
            },
          ],
        },
        config: {
          imageConfig: {
            task: ImageTask.SVG_LAYERING,
            aspectRatio: safeRatio,
          },
          thinkingConfig: {
            thinkingLevel: thinkingLevel === 'HIGH' ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM,
          },
        },
      });

      let svg = '';
      let previewUrl = '';

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? '';
          if (mime === 'image/svg+xml') {
            svg = Buffer.from(part.inlineData.data, 'base64').toString('utf-8');
          } else if (mime.startsWith('image/')) {
            previewUrl = `data:${mime};base64,${part.inlineData.data}`;
          }
        }
      }

      if (!svg) {
        res.status(502).json({
          error: "Model qatlamli SVG qaytarmadi. Iltimos, so'rovni aniqlashtirib qayta urinib ko'ring.",
        });
        return;
      }

      res.json({ svg, previewUrl });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      const status =
        message.includes('PERMISSION_DENIED') || message.includes('403')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
            ? 429
            : message.includes('API_KEY_INVALID') || message.includes('400')
              ? 400
              : 500;
      res.status(status).json({ error: message });
    }
  });

  // --- Real-Time Student Peer Chat (Strict Same-Class Isolation for All Students: REST + WebSocket) ---
  interface ChatActor {
    userId: string;
    role: UserRole;
    studentId: string;
    fullName: string;
    studentCode?: string;
    classroomId: string;
  }

  interface ChatWsSession {
    ws: WebSocket & { isAlive?: boolean };
    actor: ChatActor | null;
  }

  const chatClients = new Set<ChatWsSession>();

  const resolveChatActor = (
    db: ClassroomStoreState,
    auth: AuthTokenPayload,
    requestedStudentId?: string
  ): ChatActor | null => {
    // Available to every active student in the school, strictly scoped to their own classroom.
    // Teachers and parents are excluded from student peer chat.
    if (auth.role === 'teacher' || auth.role === 'parent') return null;

    if (auth.role === 'student') {
      const stu = db.students.find(
        (s) => s.id === auth.linkedStudentId && s.status !== 'archived'
      );
      if (!stu) return null;
      return {
        userId: auth.userId,
        role: 'student',
        studentId: stu.id,
        fullName: stu.fullName,
        studentCode: stu.studentCode,
        classroomId: stu.classroomId,
      };
    }

    const activeStudents = db.students.filter((s) => s.status !== 'archived');
    const targetStu =
      (requestedStudentId
        ? activeStudents.find((s) => s.id === requestedStudentId)
        : undefined) ?? activeStudents[0];
    if (!targetStu) return null;
    return {
      userId: auth.userId,
      role: 'admin',
      studentId: targetStu.id,
      fullName: targetStu.fullName,
      studentCode: targetStu.studentCode,
      classroomId: targetStu.classroomId,
    };
  };

  const getOnlineStudentIdsForClass = (classroomId: string): string[] => {
    const ids = new Set<string>();
    for (const c of chatClients) {
      if (c.actor && c.ws.readyState === WebSocket.OPEN && c.actor.classroomId === classroomId) {
        ids.add(c.actor.studentId);
      }
    }
    return Array.from(ids);
  };

  const canActorAccessChannel = (
    db: ClassroomStoreState,
    actor: ChatActor,
    channelId: string
  ): { ok: boolean; classroomId?: string; recipientStudentId?: string } => {
    if (channelId.startsWith('class:')) {
      const clsId = channelId.slice('class:'.length);
      if (!clsId || clsId !== actor.classroomId) return { ok: false };
      if (!db.classrooms.some((c) => c.id === clsId)) return { ok: false };
      return { ok: true, classroomId: clsId };
    }

    if (channelId.startsWith('dm:')) {
      const pair = channelId.slice('dm:'.length).split('__');
      if (pair.length !== 2) return { ok: false };
      const [a, b] = pair;
      if (!a || !b || a === b) return { ok: false };
      const expectedSorted = [a, b].sort().join('__');
      if (`dm:${expectedSorted}` !== channelId) return { ok: false };
      if (actor.studentId !== a && actor.studentId !== b) return { ok: false };
      const selfStu = db.students.find(
        (s) => s.id === actor.studentId && s.status !== 'archived' && s.classroomId === actor.classroomId
      );
      const otherId = actor.studentId === a ? b : a;
      const otherStu = db.students.find(
        (s) => s.id === otherId && s.status !== 'archived' && s.classroomId === actor.classroomId
      );
      if (!selfStu || !otherStu) return { ok: false };
      return { ok: true, classroomId: actor.classroomId, recipientStudentId: otherId };
    }

    return { ok: false };
  };

  const getMessagesForActor = (db: ClassroomStoreState, actor: ChatActor): ChatMessage[] => {
    const activeClassmateIds = new Set(
      db.students
        .filter((s) => s.status !== 'archived' && s.classroomId === actor.classroomId)
        .map((s) => s.id)
    );
    return db.chatMessages.filter((m) => {
      if (m.classroomId !== actor.classroomId) return false;
      if (m.channelId.startsWith('class:')) {
        const clsId = m.channelId.slice('class:'.length);
        return clsId === actor.classroomId;
      }
      if (m.channelId.startsWith('dm:')) {
        const isParticipant =
          m.senderStudentId === actor.studentId || m.recipientStudentId === actor.studentId;
        return (
          isParticipant &&
          activeClassmateIds.has(m.senderStudentId) &&
          Boolean(m.recipientStudentId && activeClassmateIds.has(m.recipientStudentId))
        );
      }
      return false;
    });
  };

  const getClassmatesForActor = (db: ClassroomStoreState, actor: ChatActor) => {
    return db.students
      .filter((s) => s.status !== 'archived' && s.classroomId === actor.classroomId)
      .map((s) => ({
        id: s.id,
        fullName: s.fullName,
        studentCode: s.studentCode,
        classroomId: s.classroomId,
      }));
  };

  const broadcastPresence = (classroomId: string) => {
    const onlineStudentIds = getOnlineStudentIdsForClass(classroomId);
    const payload = JSON.stringify({
      type: 'presence:update',
      classroomId,
      onlineStudentIds,
    });
    for (const c of chatClients) {
      if (c.actor && c.ws.readyState === WebSocket.OPEN && c.actor.classroomId === classroomId) {
        c.ws.send(payload);
      }
    }
  };

  const broadcastChatEvent = (
    db: ClassroomStoreState,
    channelId: string,
    payloadObj: Record<string, unknown>,
    skipClient?: ChatWsSession
  ) => {
    const payload = JSON.stringify(payloadObj);
    for (const c of chatClients) {
      if (skipClient && c === skipClient) continue;
      if (!c.actor || c.ws.readyState !== WebSocket.OPEN) continue;
      if (canActorAccessChannel(db, c.actor, channelId).ok) {
        c.ws.send(payload);
      }
    }
  };

  const createChatMessageInDb = (
    actor: ChatActor,
    raw: {
      id?: unknown;
      channelId?: unknown;
      text?: unknown;
      subjectTag?: unknown;
      replyToId?: unknown;
    }
  ): { status: number; error?: string; message?: ChatMessage; duplicate?: boolean; db?: ClassroomStoreState } => {
    const db = readDb();
    const channelId = typeof raw.channelId === 'string' ? raw.channelId.trim() : '';
    const text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!channelId || !text) {
      return { status: 400, error: 'Xabar matni bo‘sh bo‘lmasligi kerak.' };
    }
    if (text.length > 1000) {
      return { status: 400, error: 'Xabar uzunligi 1000 belgidan oshmasligi kerak.' };
    }

    const access = canActorAccessChannel(db, actor, channelId);
    if (!access.ok || !access.classroomId) {
      return { status: 403, error: 'Ushbu chat kanaliga xabar yuborish ruxsati yo‘q.' };
    }

    const msgId =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().slice(0, 80)
        : `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const existing = db.chatMessages.find((m) => m.id === msgId);
    if (existing) {
      return { status: 200, message: existing, duplicate: true, db };
    }

    let replyToPreview: ChatMessage['replyToPreview'];
    const replyToId =
      typeof raw.replyToId === 'string' && raw.replyToId.trim()
        ? raw.replyToId.trim().slice(0, 80)
        : undefined;
    if (replyToId) {
      const parentMsg = db.chatMessages.find(
        (m) => m.id === replyToId && m.channelId === channelId
      );
      if (parentMsg) {
        replyToPreview = {
          senderName: parentMsg.senderName,
          text: parentMsg.text.slice(0, 120),
        };
      }
    }

    const now = new Date();
    const createdAt = `${now.toISOString().slice(0, 10)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const message: ChatMessage = {
      id: msgId,
      classroomId: access.classroomId,
      channelId,
      senderStudentId: actor.studentId,
      senderName: actor.fullName,
      senderCode: actor.studentCode,
      recipientStudentId: access.recipientStudentId,
      subjectTag:
        typeof raw.subjectTag === 'string' && raw.subjectTag.trim()
          ? raw.subjectTag.trim().slice(0, 60)
          : undefined,
      text,
      replyToId: replyToPreview ? replyToId : undefined,
      replyToPreview,
      createdAt,
    };

    const nextDb: ClassroomStoreState = {
      ...db,
      chatMessages: [...db.chatMessages, message].slice(-500),
    };
    writeDb(nextDb);
    return { status: 201, message, db: nextDb };
  };

  app.get('/api/chat', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const reqStudentId = typeof req.query.studentId === 'string' ? req.query.studentId : undefined;
    const actor = resolveChatActor(db, req.authUser!, reqStudentId);
    if (!actor) {
      res.status(403).json({ error: 'Chatni faqat bir xil sinf o‘quvchilari ko‘ra oladi.' });
      return;
    }

    res.json({
      actor: {
        studentId: actor.studentId,
        fullName: actor.fullName,
        classroomId: actor.classroomId,
        role: actor.role,
      },
      messages: getMessagesForActor(db, actor),
      classmates: getClassmatesForActor(db, actor),
      onlineStudentIds: getOnlineStudentIdsForClass(actor.classroomId),
    });
  });

  app.post('/api/chat/messages', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const reqStudentId =
      typeof req.body?.actingStudentId === 'string' ? req.body.actingStudentId : undefined;
    const actor = resolveChatActor(db, req.authUser!, reqStudentId);
    if (!actor) {
      res.status(403).json({ error: 'Chatga faqat bir xil sinf o‘quvchilari xabar yubora oladi.' });
      return;
    }

    const result = createChatMessageInDb(actor, req.body ?? {});
    if (result.error || !result.message || !result.db) {
      res.status(result.status).json({ error: result.error || 'Xabar yuborilmadi.' });
      return;
    }

    if (!result.duplicate) {
      broadcastChatEvent(result.db, result.message.channelId, {
        type: 'chat:message',
        message: result.message,
      });
    }

    res.status(result.status).json({ message: result.message });
  });

  app.delete('/api/chat/messages/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = readDb();
    const reqStudentId =
      typeof req.query.studentId === 'string' ? req.query.studentId : undefined;
    const actor = resolveChatActor(db, req.authUser!, reqStudentId);
    if (!actor) {
      res.status(403).json({ error: 'Ruxsat yo‘q.' });
      return;
    }
    const target = db.chatMessages.find((m) => m.id === req.params.id);
    if (!target) {
      res.json({ ok: true });
      return;
    }
    if (
      target.classroomId !== actor.classroomId ||
      !canActorAccessChannel(db, actor, target.channelId).ok
    ) {
      res.status(403).json({ error: 'Boshqa sinf xabariga kirish ruxsati yo‘q.' });
      return;
    }
    if (target.senderStudentId !== actor.studentId && req.authUser!.role !== 'admin') {
      res.status(403).json({ error: 'Faqat o‘zingiz yuborgan xabarni o‘chirishingiz mumkin.' });
      return;
    }

    const nextDb: ClassroomStoreState = {
      ...db,
      chatMessages: db.chatMessages.filter((m) => m.id !== target.id),
    };
    writeDb(nextDb);
    broadcastChatEvent(nextDb, target.channelId, {
      type: 'chat:deleted',
      messageId: target.id,
      channelId: target.channelId,
    });
    res.json({ ok: true });
  });

  async function sendTelegramChunkSafe(
    token: string,
    chatId: string,
    chunk: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: chunk,
          parse_mode: 'Markdown',
        }),
      });
      const tgData = (await tgRes.json().catch(() => ({}))) as {
        ok?: boolean;
        description?: string;
      };
      if (tgRes.ok && tgData.ok) {
        return { ok: true };
      }

      const desc = tgData.description || '';
      if (desc.toLowerCase().includes('parse entities') || desc.toLowerCase().includes("can't find end")) {
        const plainRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: chunk,
          }),
        });
        const plainData = (await plainRes.json().catch(() => ({}))) as {
          ok?: boolean;
          description?: string;
        };
        if (plainRes.ok && plainData.ok) {
          return { ok: true };
        }
        return { ok: false, error: plainData.description || 'Telegram Bot API orqali xabar yetkazilmadi' };
      }

      return { ok: false, error: desc || 'Telegram Bot API orqali xabar yetkazilmadi' };
    } catch (err: unknown) {
      return { ok: false, error: err instanceof Error ? err.message : 'Tarmoq xatosi' };
    }
  }

  function splitTelegramMessage(text: string, maxLen = 3900): string[] {
    if (text.length <= maxLen) return [text];
    const chunks: string[] = [];
    let current = '';
    for (const line of text.split('\n')) {
      if (line.length > maxLen) {
        if (current) {
          chunks.push(current);
          current = '';
        }
        for (let idx = 0; idx < line.length; idx += maxLen) {
          chunks.push(line.slice(idx, idx + maxLen));
        }
        continue;
      }
      const candidate = current ? `${current}\n${line}` : line;
      if (candidate.length > maxLen) {
        chunks.push(current);
        current = line;
      } else {
        current = candidate;
      }
    }
    if (current) chunks.push(current);
    return chunks.length > 0 ? chunks : [text.slice(0, maxLen)];
  }

  async function sendTelegramMessageSafe(
    token: string,
    chatId: string,
    text: string
  ): Promise<{ ok: boolean; error?: string }> {
    const chunks = splitTelegramMessage(text, 3900);
    for (let i = 0; i < chunks.length; i += 1) {
      const res = await sendTelegramChunkSafe(token, chatId, chunks[i]);
      if (!res.ok) return res;
      if (i < chunks.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
    return { ok: true };
  }

  function resolveEffectiveTelegramChatId(bodyChatId: unknown, configChatId?: string): string {
    const placeholder = '@sinfreja_maktab_9a';
    const rawBody = typeof bodyChatId === 'string' ? bodyChatId.trim() : '';
    const rawConfig = typeof configChatId === 'string' ? configChatId.trim() : '';
    const rawEnv = (process.env.TELEGRAM_CHAT_ID || '').trim();
    const validEnv = rawEnv && rawEnv !== 'MY_TELEGRAM_CHAT_ID' ? rawEnv : '';

    if (rawBody && rawBody !== placeholder) return rawBody;
    if (rawConfig && rawConfig !== placeholder) return rawConfig;
    if (validEnv) return validEnv;
    return rawBody || rawConfig;
  }

  app.get('/api/telegram/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const role = req.authUser?.role;
    if (role !== 'admin' && role !== 'teacher') {
      res.status(403).json({ error: 'Ruxsat berilmagan.' });
      return;
    }
    const rawToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const rawChat = (process.env.TELEGRAM_CHAT_ID || '').trim();
    const clock = getTashkentClockParts();
    res.json({
      serverBotTokenConfigured: Boolean(rawToken && rawToken !== 'MY_TELEGRAM_BOT_TOKEN'),
      serverChatIdConfigured: Boolean(rawChat && rawChat !== 'MY_TELEGRAM_CHAT_ID'),
      serverTimeZone: 'Asia/Tashkent',
      serverDateStr: clock.dateStr,
      serverTimeStr: clock.timeStr,
    });
  });

  app.post('/api/telegram/detect-chats', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const role = req.authUser?.role;
      if (role !== 'admin' && role !== 'teacher') {
        res.status(403).json({ error: 'Faqat admin yoki o‘qituvchi bot guruhlarini tekshira oladi.' });
        return;
      }

      const db = readDb();
      const config = db.telegramConfig ?? INITIAL_STORE_STATE.telegramConfig;
      const bodyToken = typeof req.body?.botToken === 'string' ? req.body.botToken.trim() : '';
      const effectiveToken = bodyToken || (config.botToken || '').trim() || (process.env.TELEGRAM_BOT_TOKEN || '').trim();

      if (!effectiveToken) {
        res.status(400).json({ error: 'Avval Telegram Bot tokenini kiriting.' });
        return;
      }

      const [meRes, updatesRes] = await Promise.all([
        fetch(`https://api.telegram.org/bot${effectiveToken}/getMe`),
        fetch(`https://api.telegram.org/bot${effectiveToken}/getUpdates?limit=50`),
      ]);
      const meData = (await meRes.json().catch(() => ({}))) as {
        ok?: boolean;
        description?: string;
        result?: { username?: string; first_name?: string };
      };
      if (!meRes.ok || !meData.ok) {
        res.status(400).json({
          error: meData.description || 'Bot token yaroqsiz yoki Telegram API rad etdi.',
        });
        return;
      }

      const updatesData = (await updatesRes.json().catch(() => ({}))) as {
        ok?: boolean;
        result?: Array<{
          message?: { chat?: { id?: number | string; title?: string; username?: string; type?: string } };
          edited_message?: { chat?: { id?: number | string; title?: string; username?: string; type?: string } };
          channel_post?: { chat?: { id?: number | string; title?: string; username?: string; type?: string } };
          my_chat_member?: { chat?: { id?: number | string; title?: string; username?: string; type?: string } };
        }>;
      };

      const chatMap = new Map<string, { id: string; title: string; username?: string; type: string }>();
      for (const upd of updatesData.result ?? []) {
        const chat =
          upd.message?.chat ??
          upd.edited_message?.chat ??
          upd.channel_post?.chat ??
          upd.my_chat_member?.chat;
        if (!chat || chat.id === undefined) continue;
        if (chat.type !== 'group' && chat.type !== 'supergroup' && chat.type !== 'channel') continue;
        const idStr = String(chat.id);
        if (!chatMap.has(idStr)) {
          chatMap.set(idStr, {
            id: idStr,
            title: chat.title || chat.username || idStr,
            username: chat.username,
            type: chat.type,
          });
        }
      }

      res.json({
        ok: true,
        botUsername: meData.result?.username ?? '',
        botName: meData.result?.first_name ?? 'Telegram Bot',
        chats: Array.from(chatMap.values()),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Telegram tekshirishda xatolik.' });
    }
  });

  app.post('/api/telegram/broadcast', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const role = req.authUser?.role;
      if (role !== 'admin' && role !== 'teacher') {
        res.status(403).json({ error: 'Faqat admin yoki o‘qituvchi Telegram hisobotini yuborishi mumkin.' });
        return;
      }

      const { groupLink, message, messages, mode, chatId, botToken } = req.body ?? {};
      const db = readDb();
      const config = db.telegramConfig ?? INITIAL_STORE_STATE.telegramConfig;
      const effectiveToken = (
        (typeof botToken === 'string' ? botToken : '') ||
        config.botToken ||
        (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_TOKEN !== 'MY_TELEGRAM_BOT_TOKEN'
          ? process.env.TELEGRAM_BOT_TOKEN
          : '')
      ).trim();
      const effectiveChatId = resolveEffectiveTelegramChatId(chatId, config.chatId);
      const effectiveGroupLink = (
        (typeof groupLink === 'string' ? groupLink : '') ||
        config.groupLink ||
        'https://t.me/+wdDxU7Cz7rJlMDk6'
      ).trim();

      const { dateStr: todayStr, timeStr: currentTimeStr } = getTashkentClockParts();
      const timeStr = `${todayStr} ${currentTimeStr}`;

      let outboundItems: Array<{ classroomName: string; text: string }> = [];
      if (Array.isArray(messages) && messages.length > 0) {
        outboundItems = messages
          .slice(0, 40)
          .map((item: { classroomName?: unknown; text?: unknown }) => ({
            classroomName:
              typeof item?.classroomName === 'string' && item.classroomName.trim()
                ? item.classroomName.trim().slice(0, 80)
                : 'Sinf hisoboti',
            text: typeof item?.text === 'string' ? item.text.trim().slice(0, 12000) : '',
          }))
          .filter((item) => item.text.length > 0);
      } else if (mode === 'per_class') {
        outboundItems = buildPerClassroomTelegramReports({
          classrooms: db.classrooms,
          students: db.students,
          attendanceRecords: db.attendanceRecords,
          grades: db.grades,
          homeworks: db.homeworks,
          config,
          dateLabel: todayStr,
        }).map((r) => ({ classroomName: r.classroomName, text: r.text }));
      } else if (typeof message === 'string' && message.trim()) {
        outboundItems = [{ classroomName: 'Umumiy hisobot', text: message.trim().slice(0, 12000) }];
      }

      if (outboundItems.length === 0) {
        res.status(400).json({ error: 'Yuboriladigan hisobot matni bo‘sh.' });
        return;
      }

      let directApiSuccess = false;
      let directApiError: string | null = null;
      let sentCount = 0;
      let failedCount = 0;
      const results: Array<{ classroomName: string; ok: boolean; error?: string }> = [];

      if (!effectiveToken) {
        directApiError = 'Telegram Bot tokeni kiritilmagan (Bot & Vaqt sozlamalarida token kiriting).';
      } else if (!effectiveChatId) {
        directApiError = 'Telegram guruh Chat ID kiritilmagan.';
      } else {
        for (let i = 0; i < outboundItems.length; i += 1) {
          const item = outboundItems[i];
          const delivery = await sendTelegramMessageSafe(effectiveToken, effectiveChatId, item.text);
          results.push({ classroomName: item.classroomName, ok: delivery.ok, error: delivery.error });
          if (delivery.ok) {
            sentCount += 1;
          } else {
            failedCount += 1;
            if (!directApiError && delivery.error) {
              directApiError = delivery.error;
            }
          }
          if (i < outboundItems.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 350));
          }
        }
        directApiSuccess = sentCount > 0 && failedCount === 0;
      }

      const createdLogs = outboundItems.map((item, idx) => ({
        id: `tg-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        groupLink: `${effectiveGroupLink} (${item.classroomName})`,
        message: item.text,
        sentAt: timeStr,
        status: (results[idx]?.ok ? 'sent' : effectiveToken && effectiveChatId ? 'pending' : 'sent') as
          | 'sent'
          | 'pending',
      }));

      const nextDb: ClassroomStoreState = {
        ...db,
        telegramLogs: [...createdLogs, ...(db.telegramLogs ?? [])].slice(0, 50),
      };
      writeDb(nextDb);

      res.json({
        ok: true,
        log: createdLogs[0],
        logs: createdLogs,
        sentCount,
        totalCount: outboundItems.length,
        failedCount,
        directApiSuccess,
        directApiError,
        results,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Ichki xatolik yuz berdi' });
    }
  });

  let schedulerRunning = false;
  const telegramScheduler = setInterval(async () => {
    if (schedulerRunning) return;
    schedulerRunning = true;
    try {
      const db = readDb();
      const config = db.telegramConfig;
      if (!config || !config.autoDispatchEnabled || !config.dispatchTime) return;

      const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(config.dispatchTime.trim());
      if (!timeMatch) return;
      const targetHour = Math.min(23, Math.max(0, Number(timeMatch[1])));
      const targetMin = Math.min(59, Math.max(0, Number(timeMatch[2])));
      const targetMinutes = targetHour * 60 + targetMin;

      const { dateStr: todayStr, timeStr: currentTimeStr, minutesOfDay } = getTashkentClockParts();

      if (
        minutesOfDay >= targetMinutes &&
        minutesOfDay <= targetMinutes + 1 &&
        config.lastDispatchedDate !== todayStr
      ) {
        const timeStr = `${todayStr} ${currentTimeStr}`;
        const effectiveToken = (
          config.botToken ||
          (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_TOKEN !== 'MY_TELEGRAM_BOT_TOKEN'
            ? process.env.TELEGRAM_BOT_TOKEN
            : '')
        ).trim();
        const effectiveChatId = resolveEffectiveTelegramChatId('', config.chatId);
        const groupLabel = config.groupLink || 'https://t.me/+wdDxU7Cz7rJlMDk6';

        const perClassReports = buildPerClassroomTelegramReports({
          classrooms: db.classrooms,
          students: db.students,
          attendanceRecords: db.attendanceRecords,
          grades: db.grades,
          homeworks: db.homeworks,
          config,
          dateLabel: todayStr,
        });

        const reports =
          config.dispatchMode === 'single'
            ? [
                {
                  classroomId: 'all',
                  classroomName: 'Barcha sinflar',
                  text: perClassReports.map((r) => r.text).join('\n\n━━━━━━━━━━━━━━\n\n'),
                },
              ]
            : perClassReports;

        const autoLogs: ClassroomStoreState['telegramLogs'] = [];
        for (let i = 0; i < reports.length; i += 1) {
          const rep = reports[i];
          let delivered = false;
          if (effectiveToken && effectiveChatId) {
            const resSend = await sendTelegramMessageSafe(effectiveToken, effectiveChatId, rep.text);
            delivered = resSend.ok;
            if (i < reports.length - 1) {
              await new Promise((resolve) => setTimeout(resolve, 350));
            }
          }
          autoLogs.push({
            id: `tg-auto-${Date.now().toString(36)}-${i}`,
            groupLink: `${groupLabel} (${rep.classroomName})`,
            message: rep.text,
            sentAt: timeStr,
            status: delivered ? 'sent' : 'pending',
          });
        }

        const latestDb = readDb();
        const nextDb: ClassroomStoreState = {
          ...latestDb,
          telegramLogs: [...autoLogs, ...(latestDb.telegramLogs ?? [])].slice(0, 50),
          telegramConfig: {
            ...(latestDb.telegramConfig ?? config),
            lastDispatchedDate: todayStr,
          },
        };
        writeDb(nextDb);
      }
    } catch {
      // ignore
    } finally {
      schedulerRunning = false;
    }
  }, 20000);

  async function generateMonthlyTestsServer(
    targetMonthKey: string,
    existingTests: PracticeTest[],
    createdBy: string,
    questionsPerTest = 5
  ): Promise<{ tests: PracticeTest[]; source: 'gemini' | 'bank' }> {
    const todayStr = new Date().toISOString().slice(0, 10);
    const safeQuestionCount = Math.max(3, Math.min(8, Math.round(questionsPerTest) || 5));
    const apiKey = process.env.GEMINI_API_KEY;

    if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });
        const monthLabel = formatMonthLabelUz(targetMonthKey);
        const existingTitles = existingTests.slice(0, 18).map((t) => t.title).join('; ');
        const prompt = `O'zbekiston umumta'lim maktablari (8–10-sinf) o'quvchilari uchun ${monthLabel} oylik mahorat testlari to'plamini tuzing.
Jami 6 ta fan bo'yicha 6 ta alohida test yarating:
1) Matematika (orta, 15 daqiqa)
2) Fizika (orta, 12 daqiqa)
3) Ingliz tili (boshlangich, 10 daqiqa — savollar va variantlar ingliz tilida, izoh o'zbek tilida)
4) Informatika (yuqori, 15 daqiqa)
5) Ona tili (boshlangich, 10 daqiqa)
6) Kimyo (yuqori, 15 daqiqa)

Talablar:
- Har bir testda aniq ${safeQuestionCount} ta savol bo'lsin.
- Har bir savolda 4 ta mantiqiy variant (A, B, C, D) va aniq 1 ta to'g'ri javob indeksi (0..3) bo'lsin.
- To'g'ri javob indekslarini (0, 1, 2, 3) xilma-xil taqsimlang (hammasini bir xil indeks qilmang).
- Har bir savolga qisqa va tushunarli o'zbekcha yechim/izoh (explanation) yozing.
- Mavzular avvalgi testlardan farq qilsin: ${existingTitles || 'Kvadrat tenglamalar, Nyuton qonunlari'}.
- Har bir test sarlavhasi "${monthLabel}: <Mavzu>" shaklida bo'lsin.`;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                  durationMinutes: { type: Type.INTEGER },
                  questions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        question: { type: Type.STRING },
                        options: { type: Type.ARRAY, items: { type: Type.STRING } },
                        correctIndex: { type: Type.INTEGER },
                        explanation: { type: Type.STRING },
                      },
                      required: ['question', 'options', 'correctIndex', 'explanation'],
                    },
                  },
                },
                required: ['title', 'subject', 'difficulty', 'durationMinutes', 'questions'],
              },
            },
          },
        });

        const rawJson = response.text?.trim();
        if (rawJson) {
          const parsed = JSON.parse(rawJson) as Partial<PracticeTest>[];
          if (Array.isArray(parsed) && parsed.length >= 4) {
            const uniqueSuffix = Date.now().toString(36).slice(-4);
            const sanitized = parsed
              .map((item, idx) =>
                sanitizePracticeTest(
                  {
                    ...item,
                    id: `tst-ai-${targetMonthKey}-${idx + 1}-${uniqueSuffix}`,
                    classroomId: 'all',
                    createdBy: `${createdBy} (AI oylik)`,
                    createdAt: todayStr,
                    monthKey: targetMonthKey,
                    isAutoMonthly: true,
                  },
                  createdBy
                )
              )
              .filter((t): t is PracticeTest => t !== null && t.questions.length >= 3);

            if (sanitized.length >= 4) {
              return { tests: sanitized, source: 'gemini' };
            }
          }
        }
      } catch {
        // Fallback to curriculum bank when Gemini is unavailable or fails
      }
    }

    const bankTests = generateMonthlyTestsFromBank(targetMonthKey, createdBy, todayStr);
    return { tests: bankTests, source: 'bank' };
  }

  app.post('/api/tests/generate-monthly', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const role = req.authUser?.role;
      if (role !== 'admin' && role !== 'teacher') {
        res.status(403).json({
          error: 'Faqat administrator yoki o‘qituvchi yangi oylik testlarni shakllantirishi mumkin.',
        });
        return;
      }

      const db = readDb();
      const config = sanitizeMonthlyTestConfig(
        db.monthlyTestConfig,
        INITIAL_STORE_STATE.monthlyTestConfig
      );
      const currentMonthKey = getCurrentMonthKey();
      const bodyMonth = typeof req.body?.monthKey === 'string' ? req.body.monthKey.trim() : '';
      const targetMonthKey = /^\d{4}-\d{2}$/.test(bodyMonth)
        ? bodyMonth
        : config.lastGeneratedMonth >= currentMonthKey
          ? getNextMonthKey(config.lastGeneratedMonth)
          : currentMonthKey;

      const generated = await generateMonthlyTestsServer(
        targetMonthKey,
        db.practiceTests,
        req.authUser!.fullName || 'Smart School Oylik Tizim',
        config.testsPerSubjectCount
      );

      const remainingTests = db.practiceTests.filter(
        (t) => !(t.isAutoMonthly && t.monthKey === targetMonthKey)
      );
      const nextLastGeneratedMonth =
        targetMonthKey > config.lastGeneratedMonth ? targetMonthKey : config.lastGeneratedMonth;

      const nextDb: ClassroomStoreState = {
        ...db,
        practiceTests: [...generated.tests, ...remainingTests],
        monthlyTestConfig: {
          ...config,
          lastGeneratedMonth: nextLastGeneratedMonth,
        },
      };

      writeDb(nextDb);
      res.json({
        ok: true,
        monthKey: targetMonthKey,
        source: generated.source,
        generatedCount: generated.tests.length,
        tests: generated.tests,
        state: filterStateForUser(nextDb, req.authUser!),
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Oylik testlarni yaratishda xatolik yuz berdi.',
      });
    }
  });

  const monthlyTestScheduler = setInterval(async () => {
    try {
      const db = readDb();
      const config = sanitizeMonthlyTestConfig(
        db.monthlyTestConfig,
        INITIAL_STORE_STATE.monthlyTestConfig
      );
      if (!config.autoRefreshEnabled) return;
      const now = new Date();
      const currentMonthKey = getCurrentMonthKey(now);
      if (now.getDate() >= config.dayOfMonth && config.lastGeneratedMonth < currentMonthKey) {
        const generated = await generateMonthlyTestsServer(
          currentMonthKey,
          db.practiceTests,
          'Avtomatik oylik tizim',
          config.testsPerSubjectCount
        );
        const remaining = db.practiceTests.filter(
          (t) => !(t.isAutoMonthly && t.monthKey === currentMonthKey)
        );
        const nextDb: ClassroomStoreState = {
          ...db,
          practiceTests: [...generated.tests, ...remaining],
          monthlyTestConfig: {
            ...config,
            lastGeneratedMonth: currentMonthKey,
          },
        };
        writeDb(nextDb);
      }
    } catch {
      // ignore scheduler background errors
    }
  }, 60 * 60 * 1000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/chat' });

  const heartbeatInterval = setInterval(() => {
    for (const client of chatClients) {
      if (client.ws.isAlive === false) {
        const clsId = client.actor?.classroomId;
        chatClients.delete(client);
        client.ws.terminate();
        if (clsId) broadcastPresence(clsId);
        continue;
      }
      client.ws.isAlive = false;
      client.ws.ping();
    }
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
    clearInterval(telegramScheduler);
    clearInterval(monthlyTestScheduler);
  });

  wss.on('connection', (rawWs) => {
    const ws = rawWs as WebSocket & { isAlive?: boolean };
    ws.isAlive = true;
    const session: ChatWsSession = { ws, actor: null };
    chatClients.add(session);

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'auth') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        const payload = verifyToken(token);
        if (!payload) {
          ws.send(JSON.stringify({ type: 'chat:error', error: 'Sessiya tokeni yaroqsiz.' }));
          ws.close();
          return;
        }
        const db = readDb();
        const user = db.users.find((u) => u.id === payload.userId);
        if (!user || !user.isActive) {
          ws.send(JSON.stringify({ type: 'chat:error', error: 'Foydalanuvchi faol emas.' }));
          ws.close();
          return;
        }
        const actor = resolveChatActor(
          db,
          {
            userId: user.id,
            role: user.role,
            fullName: user.fullName,
            linkedStudentId: user.linkedStudentId,
            exp: payload.exp,
          },
          typeof msg.actingStudentId === 'string' ? msg.actingStudentId : undefined
        );
        if (!actor) {
          ws.send(
            JSON.stringify({
              type: 'chat:error',
              error: 'Chatni faqat bir xil sinf o‘quvchilari ko‘ra oladi.',
            })
          );
          ws.close();
          return;
        }

        const prevClass = session.actor?.classroomId;
        session.actor = actor;
        ws.send(
          JSON.stringify({
            type: 'chat:init',
            actor: {
              studentId: actor.studentId,
              fullName: actor.fullName,
              classroomId: actor.classroomId,
              role: actor.role,
            },
            messages: getMessagesForActor(db, actor),
            classmates: getClassmatesForActor(db, actor),
            onlineStudentIds: getOnlineStudentIdsForClass(actor.classroomId),
          })
        );
        broadcastPresence(actor.classroomId);
        if (prevClass && prevClass !== actor.classroomId) {
          broadcastPresence(prevClass);
        }
        return;
      }

      if (!session.actor) {
        ws.send(JSON.stringify({ type: 'chat:error', error: 'Avtorizatsiya talab qilinadi.' }));
        return;
      }

      if (msg.type === 'chat:send') {
        const result = createChatMessageInDb(session.actor, msg);
        if (result.error || !result.message || !result.db) {
          ws.send(JSON.stringify({ type: 'chat:error', error: result.error }));
          return;
        }
        if (!result.duplicate) {
          broadcastChatEvent(result.db, result.message.channelId, {
            type: 'chat:message',
            message: result.message,
          });
        } else {
          ws.send(JSON.stringify({ type: 'chat:message', message: result.message }));
        }
        return;
      }

      if (msg.type === 'chat:delete') {
        const messageId = typeof msg.messageId === 'string' ? msg.messageId : '';
        if (!messageId) return;
        const db = readDb();
        const target = db.chatMessages.find((m) => m.id === messageId);
        if (!target) return;
        if (
          target.classroomId !== session.actor.classroomId ||
          !canActorAccessChannel(db, session.actor, target.channelId).ok
        ) {
          ws.send(
            JSON.stringify({
              type: 'chat:error',
              error: 'Boshqa sinf xabariga kirish ruxsati yo‘q.',
            })
          );
          return;
        }
        if (target.senderStudentId !== session.actor.studentId && session.actor.role !== 'admin') {
          ws.send(
            JSON.stringify({
              type: 'chat:error',
              error: 'Faqat o‘zingiz yuborgan xabarni o‘chirishingiz mumkin.',
            })
          );
          return;
        }
        const nextDb: ClassroomStoreState = {
          ...db,
          chatMessages: db.chatMessages.filter((m) => m.id !== messageId),
        };
        writeDb(nextDb);
        broadcastChatEvent(nextDb, target.channelId, {
          type: 'chat:deleted',
          messageId: target.id,
          channelId: target.channelId,
        });
        return;
      }

      if (msg.type === 'chat:typing') {
        const channelId = typeof msg.channelId === 'string' ? msg.channelId : '';
        const isTyping = Boolean(msg.isTyping);
        const db = readDb();
        if (!canActorAccessChannel(db, session.actor, channelId).ok) return;
        broadcastChatEvent(
          db,
          channelId,
          {
            type: 'chat:typing',
            channelId,
            studentId: session.actor.studentId,
            fullName: session.actor.fullName,
            isTyping,
          },
          session
        );
      }
    });

    ws.on('close', () => {
      const clsId = session.actor?.classroomId;
      chatClients.delete(session);
      if (clsId) {
        broadcastPresence(clsId);
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
