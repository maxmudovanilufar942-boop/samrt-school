import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { PERIOD_TIMES, WEEK_DAYS } from '../data/seedData';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { Classroom, Homework, LessonSlot, WeekDay } from '../types';

interface TimetableViewProps {
  classroom: Classroom;
  lessons: LessonSlot[];
  allLessons: LessonSlot[];
  homeworks?: Homework[];
  canEdit?: boolean;
  onAddLesson: (data: Omit<LessonSlot, 'id'>) => void;
  onAddLessonsBatch: (items: Omit<LessonSlot, 'id'>[]) => void;
  onUpdateLesson: (id: string, patch: Partial<Omit<LessonSlot, 'id'>>) => void;
  onDeleteLesson: (id: string) => void;
  onAddSubjectTeacher: (classroomId: string, subject: string, teacher: string) => void;
}

const DEFAULT_CURRICULUM: Array<{
  day: WeekDay;
  period: number;
  subject: string;
  teacher: string;
  topic: string;
  textbookPage: string;
  dailyHomework: string;
}> = [
  { day: 'Du', period: 1, subject: 'Matematika', teacher: 'Olimjon Rahimov', topic: 'Kvadrat tenglamalar va diskriminant', textbookPage: '142-bet, 14–19 mashq', dailyHomework: '143-bet, 20–23 misollarni yechish' },
  { day: 'Du', period: 2, subject: 'Ona tili', teacher: 'Dilnoza Karimova', topic: 'Qo‘shma gap turlari', textbookPage: '96-bet, 45–48 mashq', dailyHomework: '5 ta bog‘langan qo‘shma gap yozish' },
  { day: 'Du', period: 3, subject: 'Fizika', teacher: 'Shuhrat Azimov', topic: 'Nyutonning ikkinchi qonuni', textbookPage: '112-bet, 1–5 masala', dailyHomework: '113-betdagi 6–8 masalalarni yechish' },
  { day: 'Du', period: 4, subject: 'Ingliz tili', teacher: 'Malika Usmonova', topic: 'Present Perfect vs Past Simple', textbookPage: 'Workbook p.48–49', dailyHomework: 'Unit 6 Vocabulary matnini tarjima qilish' },
  { day: 'Se', period: 1, subject: 'Ingliz tili', teacher: 'Malika Usmonova', topic: 'Academic Writing & Essay', textbookPage: 'Student Book p.62', dailyHomework: '120 so‘zli insho yozish' },
  { day: 'Se', period: 2, subject: 'Informatika', teacher: 'Javohir Saidov', topic: 'Massivlar va sikl operatorlari', textbookPage: '74-bet, 1–4 topshiriq', dailyHomework: 'Massiv elementlari yig‘indisi algoritmi' },
  { day: 'Se', period: 3, subject: 'Algebra', teacher: 'Olimjon Rahimov', topic: 'Viyet teoremasi tatbiqi', textbookPage: '148-bet, 1–8 misol', dailyHomework: '149-bet, 9–12 misollar' },
  { day: 'Se', period: 4, subject: 'Biologiya', teacher: 'Saida Xolmatova', topic: 'Hujayra tuzilishi va mitoz', textbookPage: '88-bet, §22', dailyHomework: 'Mitoz bosqichlarini chizish' },
  { day: 'Ch', period: 1, subject: 'Matematika', teacher: 'Olimjon Rahimov', topic: 'Ratsional tengsizliklar', textbookPage: '152-bet, 1–6 misol', dailyHomework: '153-bet, 7–10 misollar' },
  { day: 'Ch', period: 2, subject: 'Kimyo', teacher: 'Gulnora Xasanova', topic: 'Kislota va asoslar reaksiyasi', textbookPage: '104-bet, §19', dailyHomework: '105-bet, 1–4 reaksiya tenglamalari' },
  { day: 'Ch', period: 3, subject: 'Adabiyot', teacher: 'Dilnoza Karimova', topic: 'Alisher Navoiy g‘azaliyoti', textbookPage: '118-bet', dailyHomework: 'G‘azallardan birini yod olish' },
  { day: 'Ch', period: 4, subject: 'Geografiya', teacher: 'Akmal Nurmatov', topic: 'Markaziy Osiyo iqlim mintaqalari', textbookPage: '82-bet, xarita ishi', dailyHomework: 'Kontur xaritani to‘ldirish' },
  { day: 'Pa', period: 1, subject: 'Tarix', teacher: 'Anvar Mirzayev', topic: 'Temuriylar davri madaniyati', textbookPage: '134-bet, §25', dailyHomework: 'Asosiy sanalar jadvalini tuzish' },
  { day: 'Pa', period: 2, subject: 'Geometriya', teacher: 'Olimjon Rahimov', topic: 'Uchburchaklar o‘xshashligi', textbookPage: '101-bet, 1–5 masala', dailyHomework: '102-bet, 6–8 masalalar' },
  { day: 'Pa', period: 3, subject: 'Biologiya', teacher: 'Saida Xolmatova', topic: 'Genetika asoslari', textbookPage: '94-bet, §24', dailyHomework: '95-betdagi test savollarini ishlash' },
  { day: 'Pa', period: 4, subject: 'Ona tili', teacher: 'Dilnoza Karimova', topic: 'Ergash gapli qo‘shma gaplar', textbookPage: '102-bet, 52–56 mashq', dailyHomework: '57-mashqni daftarga bajarish' },
  { day: 'Ju', period: 1, subject: 'Kimyo', teacher: 'Gulnora Xasanova', topic: 'Oksidlanish-qaytarilish reaksiyalari', textbookPage: '110-bet, §21', dailyHomework: '111-bet, 1–3 tenglamalarni tenglashtirish' },
  { day: 'Ju', period: 2, subject: 'Fizika', teacher: 'Shuhrat Azimov', topic: 'Mexanik ish va quvvat', textbookPage: '120-bet, 1–4 masala', dailyHomework: '121-bet, 5–7 masalalar' },
  { day: 'Ju', period: 3, subject: 'Ingliz tili', teacher: 'Malika Usmonova', topic: 'Listening & Speaking Practice', textbookPage: 'Student Book p.68', dailyHomework: 'Yangi 15 ta iborani yodlash' },
  { day: 'Ju', period: 4, subject: 'Huquq asoslari', teacher: 'Anvar Mirzayev', topic: 'Konstitutsiya va fuqarolik huquqlari', textbookPage: '64-bet, §12', dailyHomework: '66-betdagi vaziyatli savollarga javob' },
  { day: 'Sha', period: 1, subject: 'Adabiyot', teacher: 'Dilnoza Karimova', topic: 'Badiiy tahlil va obrazlar', textbookPage: '124-bet', dailyHomework: 'Asar qahramonlariga tavsif yozish' },
  { day: 'Sha', period: 2, subject: 'Geografiya', teacher: 'Akmal Nurmatov', topic: 'Foydali qazilmalar va ekologiya', textbookPage: '89-bet', dailyHomework: 'Mintaqaviy resurslar ro‘yxati' },
  { day: 'Sha', period: 3, subject: 'Jismoniy tarbiya', teacher: 'Bobur Toshmatov', topic: 'Chidamlilik va estafeta mashqlari', textbookPage: 'Sport zali mashg‘uloti', dailyHomework: 'Ertalabki badantarbiya majmuasi' },
  { day: 'Sha', period: 4, subject: 'Sinf soati', teacher: 'Sinf rahbari', topic: 'Haftalik xulosa va odob-axloq', textbookPage: 'Sinf jurnali', dailyHomework: 'Kelgusi hafta maqsadlarini belgilash' },
];

export function TimetableView({
  classroom,
  lessons,
  allLessons,
  homeworks = [],
  canEdit = true,
  onAddLesson,
  onAddLessonsBatch,
  onUpdateLesson,
  onDeleteLesson,
  onAddSubjectTeacher,
}: TimetableViewProps) {
  const [selectedDay, setSelectedDay] = useState<'all' | WeekDay>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<LessonSlot | null>(null);

  const [day, setDay] = useState<WeekDay>('Du');
  const [selectedDays, setSelectedDays] = useState<WeekDay[]>(['Du']);
  const [period, setPeriod] = useState(1);
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('09:15');
  const [subject, setSubject] = useState('');
  const [teacher, setTeacher] = useState('');
  const [room, setRoom] = useState(classroom.roomNumber);
  const [topic, setTopic] = useState('');
  const [textbookPage, setTextbookPage] = useState('');
  const [dailyHomework, setDailyHomework] = useState('');
  const [savePairToClassroom, setSavePairToClassroom] = useState(false);

  const subjectTeachers = classroom.subjectTeachers ?? [];

  useEscapeKey(modalOpen, () => setModalOpen(false));

  const openAddModal = (presetDay: WeekDay = 'Du', presetPeriod = 1) => {
    if (!canEdit) return;
    const slotTime = PERIOD_TIMES.find((p) => p.period === presetPeriod) ?? PERIOD_TIMES[0];
    setEditingLesson(null);
    setDay(presetDay);
    setSelectedDays([presetDay]);
    setPeriod(presetPeriod);
    setStartTime(slotTime.start);
    setEndTime(slotTime.end);
    setSubject('');
    setTeacher('');
    setRoom(classroom.roomNumber);
    setTopic('');
    setTextbookPage('');
    setDailyHomework('');
    setSavePairToClassroom(false);
    setModalOpen(true);
  };

  const openEditModal = (lesson: LessonSlot) => {
    if (!canEdit) return;
    setEditingLesson(lesson);
    setDay(lesson.day);
    setSelectedDays([lesson.day]);
    setPeriod(lesson.period);
    setStartTime(lesson.startTime);
    setEndTime(lesson.endTime);
    setSubject(lesson.subject);
    setTeacher(lesson.teacher);
    setRoom(lesson.room);
    setTopic(lesson.topic ?? '');
    setTextbookPage(lesson.textbookPage ?? '');
    setDailyHomework(lesson.dailyHomework ?? '');
    setSavePairToClassroom(false);
    setModalOpen(true);
  };

  const handlePeriodChange = (newPeriod: number) => {
    setPeriod(newPeriod);
    const match = PERIOD_TIMES.find((p) => p.period === newPeriod);
    if (match) {
      setStartTime(match.start);
      setEndTime(match.end);
    }
  };

  const toggleMultiDay = (d: WeekDay) => {
    setSelectedDays((prev) => {
      if (prev.includes(d)) {
        return prev.length > 1 ? prev.filter((item) => item !== d) : prev;
      }
      return [...prev, d];
    });
  };

  const handleFillWeeklyTemplate = () => {
    const occupied = new Set(lessons.map((l) => `${l.day}-${l.period}`));
    const itemsToAdd: Omit<LessonSlot, 'id'>[] = [];

    for (const item of DEFAULT_CURRICULUM) {
      if (occupied.has(`${item.day}-${item.period}`)) continue;
      const slot = PERIOD_TIMES.find((p) => p.period === item.period) ?? PERIOD_TIMES[0];
      itemsToAdd.push({
        classroomId: classroom.id,
        day: item.day,
        period: item.period,
        startTime: slot.start,
        endTime: slot.end,
        subject: item.subject,
        teacher: item.teacher === 'Sinf rahbari' ? classroom.curator : item.teacher,
        room: classroom.roomNumber,
        topic: item.topic,
        textbookPage: item.textbookPage,
        dailyHomework: item.dailyHomework,
      });
    }

    if (itemsToAdd.length > 0) {
      onAddLessonsBatch(itemsToAdd);
    }
  };

  const roomConflict = useMemo(() => {
    const targetDays = editingLesson ? [day] : selectedDays;
    return allLessons.find(
      (l) =>
        l.id !== editingLesson?.id &&
        targetDays.includes(l.day) &&
        l.period === period &&
        l.room.trim().toLowerCase() === room.trim().toLowerCase()
    );
  }, [allLessons, editingLesson, day, selectedDays, period, room]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !teacher.trim()) return;

    const cleanSubject = subject.trim();
    const cleanTeacher = teacher.trim();
    const cleanTopic = topic.trim() || undefined;
    const cleanPage = textbookPage.trim() || undefined;
    const cleanHomework = dailyHomework.trim() || undefined;

    const alreadyExists = subjectTeachers.some(
      (st) =>
        st.subject.trim().toLowerCase() === cleanSubject.toLowerCase() &&
        st.teacher.trim().toLowerCase() === cleanTeacher.toLowerCase()
    );
    if (savePairToClassroom && !alreadyExists) {
      onAddSubjectTeacher(classroom.id, cleanSubject, cleanTeacher);
    }

    if (editingLesson) {
      onUpdateLesson(editingLesson.id, {
        classroomId: classroom.id,
        day,
        period,
        startTime,
        endTime,
        subject: cleanSubject,
        teacher: cleanTeacher,
        room: room.trim() || classroom.roomNumber,
        topic: cleanTopic,
        textbookPage: cleanPage,
        dailyHomework: cleanHomework,
      });
    } else if (selectedDays.length > 1) {
      onAddLessonsBatch(
        selectedDays.map((d) => ({
          classroomId: classroom.id,
          day: d,
          period,
          startTime,
          endTime,
          subject: cleanSubject,
          teacher: cleanTeacher,
          room: room.trim() || classroom.roomNumber,
          topic: cleanTopic,
          textbookPage: cleanPage,
          dailyHomework: cleanHomework,
        }))
      );
    } else {
      onAddLesson({
        classroomId: classroom.id,
        day: selectedDays[0] ?? day,
        period,
        startTime,
        endTime,
        subject: cleanSubject,
        teacher: cleanTeacher,
        room: room.trim() || classroom.roomNumber,
        topic: cleanTopic,
        textbookPage: cleanPage,
        dailyHomework: cleanHomework,
      });
    }
    setModalOpen(false);
  };

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return lessons;
    return lessons.filter(
      (l) =>
        l.subject.toLowerCase().includes(q) ||
        l.teacher.toLowerCase().includes(q) ||
        l.room.toLowerCase().includes(q) ||
        (l.topic ?? '').toLowerCase().includes(q) ||
        (l.textbookPage ?? '').toLowerCase().includes(q) ||
        (l.dailyHomework ?? '').toLowerCase().includes(q)
    );
  }, [lessons, searchQuery]);

  const visibleDays =
    selectedDay === 'all' ? WEEK_DAYS : WEEK_DAYS.filter((d) => d.key === selectedDay);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {classroom.name} — Haftalik dars jadvali
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Asosiy xona: {classroom.roomNumber} · Har bir kunlik dars mavzusi, kitob beti va uyga
            vazifalar
          </p>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleFillWeeklyTemplate}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ListChecks className="h-4 w-4" />
              Namuna jadvalni to‘ldirish
            </button>
            <button
              type="button"
              onClick={() => openAddModal('Du', 1)}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="h-4 w-4" />
              Dars qo‘shish
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setSelectedDay('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedDay === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Butun hafta
          </button>
          {WEEK_DAYS.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => setSelectedDay(d.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedDay === d.key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Fan, o‘qituvchi, xona..."
              className="rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <p className="font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
            Jami: {filteredLessons.length} ta dars
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[780px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
              <th className="w-32 px-4 py-3">Para va vaqt</th>
              {visibleDays.map((d) => (
                <th key={d.key} className="px-4 py-3">
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {PERIOD_TIMES.map((slot) => (
              <tr key={slot.period} className="align-top">
                <td className="border-r border-slate-100 px-4 py-3">
                  <div className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                    {slot.period}-para
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                    {slot.start}–{slot.end}
                  </div>
                </td>
                {visibleDays.map((d) => {
                  const slotLessons = filteredLessons.filter(
                    (l) => l.day === d.key && l.period === slot.period
                  );
                  return (
                    <td
                      key={d.key}
                      className="min-w-[150px] border-r border-slate-100 p-2 last:border-r-0"
                    >
                      {slotLessons.length === 0 ? (
                        canEdit ? (
                          <button
                            type="button"
                            onClick={() => openAddModal(d.key, slot.period)}
                            className="group flex h-20 w-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400 transition-colors hover:border-blue-400 hover:bg-blue-50/50 hover:text-blue-700"
                          >
                            <Plus className="mr-1 h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
                            Qo‘shish
                          </button>
                        ) : (
                          <div className="flex h-20 w-full items-center justify-center rounded-lg border border-slate-100 text-[11px] text-slate-300">
                            —
                          </div>
                        )
                      ) : (
                        <div className="space-y-2">
                          {slotLessons.map((lesson) => {
                            const hasConflict = allLessons.some(
                              (other) =>
                                other.id !== lesson.id &&
                                other.day === lesson.day &&
                                other.period === lesson.period &&
                                other.room.trim().toLowerCase() ===
                                  lesson.room.trim().toLowerCase()
                            );
                            const matchedHw = homeworks.find(
                              (hw) =>
                                hw.subject.trim().toLowerCase() ===
                                lesson.subject.trim().toLowerCase()
                            );
                            const effectiveHomework =
                              lesson.dailyHomework?.trim() ||
                              (matchedHw ? `${matchedHw.title} (${matchedHw.dueDate})` : '');
                            return (
                              <div
                                key={lesson.id}
                                className={`rounded-lg border p-2.5 transition-colors ${
                                  hasConflict
                                    ? 'border-amber-300 bg-amber-50/50'
                                    : 'border-slate-200 bg-slate-50/70 hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <span className="text-xs font-semibold text-slate-900">
                                    {lesson.subject}
                                  </span>
                                  {canEdit && (
                                    <div className="flex items-center gap-0.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => openEditModal(lesson)}
                                        className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-900"
                                        aria-label="Tahrirlash"
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onDeleteLesson(lesson.id)}
                                        className="rounded p-1 text-slate-400 hover:bg-white hover:text-red-700"
                                        aria-label="O‘chirish"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                                <p className="mt-1 truncate text-[11px] text-slate-600">
                                  {lesson.teacher} ·{' '}
                                  <span className="font-mono tabular-nums">{lesson.room}</span>
                                </p>
                                {lesson.topic?.trim() && (
                                  <p className="mt-1.5 text-[11px] leading-snug text-slate-800">
                                    <span className="font-semibold text-slate-600">Mavzu: </span>
                                    {lesson.topic}
                                  </p>
                                )}
                                {lesson.textbookPage?.trim() && (
                                  <p className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-600">
                                    Kitob: {lesson.textbookPage}
                                  </p>
                                )}
                                {effectiveHomework && (
                                  <p className="mt-1 rounded border border-blue-200 bg-blue-50/70 px-1.5 py-1 text-[10px] leading-snug text-blue-900">
                                    <span className="font-semibold">Vazifa: </span>
                                    {effectiveHomework}
                                  </p>
                                )}
                                {hasConflict && (
                                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                                    <AlertTriangle className="h-3 w-3" />
                                    Xona band
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingLesson ? 'Darsni tahrirlash' : 'Yangi dars qo‘shish'}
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
              {editingLesson ? (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Hafta kuni
                    </label>
                    <select
                      value={day}
                      onChange={(e) => setDay(e.target.value as WeekDay)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      {WEEK_DAYS.map((d) => (
                        <option key={d.key} value={d.key}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Dars parasi
                    </label>
                    <select
                      value={period}
                      onChange={(e) => handlePeriodChange(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      {PERIOD_TIMES.map((p) => (
                        <option key={p.period} value={p.period}>
                          {p.period}-para ({p.start})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Hafta kunlari (bir nechta kun tanlash mumkin)
                    </label>
                    <div className="grid grid-cols-6 gap-1.5">
                      {WEEK_DAYS.map((d) => {
                        const active = selectedDays.includes(d.key);
                        return (
                          <button
                            key={d.key}
                            type="button"
                            onClick={() => toggleMultiDay(d.key)}
                            className={`rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                              active
                                ? 'border-blue-600 bg-blue-50 text-blue-800'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {d.short}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Dars parasi
                    </label>
                    <select
                      value={period}
                      onChange={(e) => handlePeriodChange(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      {PERIOD_TIMES.map((p) => (
                        <option key={p.period} value={p.period}>
                          {p.period}-para ({p.start})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Boshlanishi
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Tugashi
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              {subjectTeachers.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Biriktirilgan fan va o‘qituvchini tanlash
                  </label>
                  <select
                    value={
                      subjectTeachers.find(
                        (st) =>
                          st.subject.toLowerCase() === subject.trim().toLowerCase() &&
                          st.teacher.toLowerCase() === teacher.trim().toLowerCase()
                      )?.id ?? ''
                    }
                    onChange={(e) => {
                      const picked = subjectTeachers.find((st) => st.id === e.target.value);
                      if (picked) {
                        setSubject(picked.subject);
                        setTeacher(picked.teacher);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="">Ro‘yxatdan tanlang yoki pastda qo‘lda kiriting...</option>
                    {subjectTeachers.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.subject} — {st.teacher}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Fan nomi
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Masalan: Matematika"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    O‘qituvchi
                  </label>
                  <input
                    type="text"
                    required
                    value={teacher}
                    onChange={(e) => setTeacher(e.target.value)}
                    placeholder="F.I.O."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Xona
                  </label>
                  <input
                    type="text"
                    required
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="204-xona"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Dars mavzusi
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Masalan: Kvadrat tenglamalar va diskriminant"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Kitob beti / bajariladigan mashqlar
                </label>
                <input
                  type="text"
                  value={textbookPage}
                  onChange={(e) => setTextbookPage(e.target.value)}
                  placeholder="Masalan: 142-bet, 14–19 misollar"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Shu kunlik uyga vazifa
                </label>
                <input
                  type="text"
                  value={dailyHomework}
                  onChange={(e) => setDailyHomework(e.target.value)}
                  placeholder="Masalan: 143-bet, 20–23 misollarni daftarga yechish"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {subject.trim() &&
                teacher.trim() &&
                !subjectTeachers.some(
                  (st) =>
                    st.subject.trim().toLowerCase() === subject.trim().toLowerCase() &&
                    st.teacher.trim().toLowerCase() === teacher.trim().toLowerCase()
                ) && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={savePairToClassroom}
                      onChange={(e) => setSavePairToClassroom(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                    />
                    Ushbu fan va o‘qituvchini sinf tarkibiga ham saqlab qo‘yish
                  </label>
                )}

              {roomConflict && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Diqqat: {room} bu vaqtda boshqa sinfda ({roomConflict.subject}) band qilingan.
                  </span>
                </div>
              )}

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
