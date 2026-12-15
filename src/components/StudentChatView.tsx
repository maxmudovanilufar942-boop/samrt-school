import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CornerUpLeft,
  Lock,
  MessageSquare,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ChatMessage, Classroom, Student } from '../types';

export interface ChatClassmate {
  id: string;
  fullName: string;
  studentCode: string;
  classroomId: string;
}

interface StudentChatViewProps {
  authToken: string | null;
  isAdminPreview: boolean;
  classroom: Classroom;
  allClassrooms: Classroom[];
  activeStudent: Student | null;
  allStudents: Student[];
  onSelectStudentId?: (studentId: string) => void;
  fallbackClassmates: Student[];
  fallbackMessages: ChatMessage[];
}

const QUICK_QUESTION_PROMPTS = [
  'Bugungi uy vazifasi nechanchi betdan berilgan?',
  'Ertaga qaysi fandan BSB yoki nazorat bo‘ladi?',
  'Shu mavzudagi misolni yechishda yordam bera olasizmi?',
];

function buildDmChannelId(idA: string, idB: string): string {
  const [first, second] = [idA, idB].sort();
  return `dm:${first}__${second}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'O';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function filterSameClassMessages(
  rawMessages: ChatMessage[],
  classroomId: string,
  studentId: string,
  classmateIds: Set<string>
): ChatMessage[] {
  return rawMessages.filter((m) => {
    if (m.classroomId !== classroomId) return false;
    if (m.channelId === `class:${classroomId}`) return true;
    if (m.channelId.startsWith('dm:')) {
      if (!studentId) return false;
      const isParticipant =
        m.senderStudentId === studentId || m.recipientStudentId === studentId;
      return (
        isParticipant &&
        classmateIds.has(m.senderStudentId) &&
        Boolean(m.recipientStudentId && classmateIds.has(m.recipientStudentId))
      );
    }
    return false;
  });
}

export function StudentChatView({
  authToken,
  isAdminPreview,
  classroom,
  allClassrooms,
  activeStudent,
  allStudents,
  onSelectStudentId,
  fallbackClassmates,
  fallbackMessages,
}: StudentChatViewProps) {
  const effectiveClassroomId = activeStudent?.classroomId ?? classroom.id;
  const classChannelId = `class:${effectiveClassroomId}`;
  const activeStudentId = activeStudent?.id ?? '';

  const scopedClassmates = useMemo(
    () =>
      fallbackClassmates
        .filter((s) => s.status !== 'archived' && s.classroomId === effectiveClassroomId)
        .map((s) => ({
          id: s.id,
          fullName: s.fullName,
          studentCode: s.studentCode,
          classroomId: s.classroomId,
        })),
    [fallbackClassmates, effectiveClassroomId]
  );

  const scopedClassmateIds = useMemo(
    () => new Set(scopedClassmates.map((c) => c.id)),
    [scopedClassmates]
  );

  const scopedFallbackMessages = useMemo(
    () =>
      filterSameClassMessages(
        fallbackMessages,
        effectiveClassroomId,
        activeStudentId,
        scopedClassmateIds
      ),
    [fallbackMessages, effectiveClassroomId, activeStudentId, scopedClassmateIds]
  );

  const [messages, setMessages] = useState<ChatMessage[]>(scopedFallbackMessages);
  const [classmates, setClassmates] = useState<ChatClassmate[]>(scopedClassmates);
  const [onlineStudentIds, setOnlineStudentIds] = useState<string[]>([]);
  const [actorStudentId, setActorStudentId] = useState<string>(activeStudentId);

  const [selectedChannelId, setSelectedChannelId] = useState<string>(classChannelId);
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [composerSubject, setComposerSubject] = useState<string>('Umumiy savol');
  const [draftText, setDraftText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [typingByChannel, setTypingByChannel] = useState<
    Record<string, { studentId: string; fullName: string }>
  >({});
  const [lastSeenByChannel, setLastSeenByChannel] = useState<Record<string, number>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Immediately clear and re-scope local state when student/classroom switches
  useEffect(() => {
    setSelectedChannelId(`class:${effectiveClassroomId}`);
    setActorStudentId(activeStudentId);
    setClassmates(scopedClassmates);
    setMessages(scopedFallbackMessages);
    setOnlineStudentIds([]);
    setTypingByChannel({});
    setReplyTo(null);
    setErrorBanner(null);
  }, [effectiveClassroomId, activeStudentId, scopedClassmates, scopedFallbackMessages]);

  const appendIdempotentMessage = useCallback(
    (incoming: ChatMessage, currentSelfId: string, activeMateIds: Set<string>) => {
      if (incoming.classroomId !== effectiveClassroomId) return;
      if (incoming.channelId.startsWith('class:')) {
        if (incoming.channelId !== `class:${effectiveClassroomId}`) return;
      } else if (incoming.channelId.startsWith('dm:')) {
        const isParticipant =
          incoming.senderStudentId === currentSelfId ||
          incoming.recipientStudentId === currentSelfId;
        if (
          !isParticipant ||
          !activeMateIds.has(incoming.senderStudentId) ||
          !incoming.recipientStudentId ||
          !activeMateIds.has(incoming.recipientStudentId)
        ) {
          return;
        }
      } else {
        return;
      }

      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [...prev, incoming];
      });
    },
    [effectiveClassroomId]
  );

  // Load initial REST snapshot & establish WebSocket connection strictly for active student's classroom
  useEffect(() => {
    if (!authToken) {
      setWsConnected(false);
      setMessages(scopedFallbackMessages);
      return;
    }

    let isUnmounted = false;
    let attempt = 0;
    let knownSelfId = activeStudentId;
    let knownMateIds = new Set(scopedClassmateIds);

    const loadRestSnapshot = async () => {
      try {
        const params = new URLSearchParams();
        if (isAdminPreview && activeStudentId) {
          params.set('studentId', activeStudentId);
        }
        const query = params.toString();
        const res = await fetch(`/api/chat${query ? `?${query}` : ''}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok || isUnmounted) return;
        const data = (await res.json()) as {
          actor?: { studentId: string; classroomId: string };
          messages?: ChatMessage[];
          classmates?: ChatClassmate[];
          onlineStudentIds?: string[];
        };
        if (isUnmounted) return;
        if (data.actor?.classroomId && data.actor.classroomId !== effectiveClassroomId) return;
        if (data.actor?.studentId) {
          knownSelfId = data.actor.studentId;
          setActorStudentId(data.actor.studentId);
        }
        if (Array.isArray(data.classmates)) {
          const sameClassMates = data.classmates.filter(
            (c) => c.classroomId === effectiveClassroomId
          );
          knownMateIds = new Set(sameClassMates.map((c) => c.id));
          setClassmates(sameClassMates);
        }
        if (Array.isArray(data.messages)) {
          setMessages(
            filterSameClassMessages(
              data.messages,
              effectiveClassroomId,
              knownSelfId,
              knownMateIds
            )
          );
        }
        if (Array.isArray(data.onlineStudentIds)) setOnlineStudentIds(data.onlineStudentIds);
      } catch {
        // WebSocket reconnect handles recovery
      }
    };

    const connectWs = () => {
      if (isUnmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/chat`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (isUnmounted) {
          ws.close();
          return;
        }
        attempt = 0;
        setWsConnected(true);
        setErrorBanner(null);
        ws.send(
          JSON.stringify({
            type: 'auth',
            token: authToken,
            actingStudentId: isAdminPreview ? activeStudentId : undefined,
          })
        );
      };

      ws.onmessage = (event) => {
        if (isUnmounted) return;
        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }

        if (payload.type === 'chat:init') {
          const actor = payload.actor as { studentId?: string; classroomId?: string } | undefined;
          if (actor?.classroomId && actor.classroomId !== effectiveClassroomId) return;
          if (actor?.studentId) {
            knownSelfId = actor.studentId;
            setActorStudentId(actor.studentId);
          }
          if (Array.isArray(payload.classmates)) {
            const sameClassMates = (payload.classmates as ChatClassmate[]).filter(
              (c) => c.classroomId === effectiveClassroomId
            );
            knownMateIds = new Set(sameClassMates.map((c) => c.id));
            setClassmates(sameClassMates);
          }
          if (Array.isArray(payload.messages)) {
            setMessages(
              filterSameClassMessages(
                payload.messages as ChatMessage[],
                effectiveClassroomId,
                knownSelfId,
                knownMateIds
              )
            );
          }
          if (Array.isArray(payload.onlineStudentIds)) {
            setOnlineStudentIds(payload.onlineStudentIds as string[]);
          }
          return;
        }

        if (payload.type === 'presence:update' && Array.isArray(payload.onlineStudentIds)) {
          if (payload.classroomId && payload.classroomId !== effectiveClassroomId) return;
          setOnlineStudentIds(payload.onlineStudentIds as string[]);
          return;
        }

        if (payload.type === 'chat:message' && payload.message) {
          const msg = payload.message as ChatMessage;
          appendIdempotentMessage(msg, knownSelfId, knownMateIds);
          setTypingByChannel((prev) => {
            if (!prev[msg.channelId]) return prev;
            const copy = { ...prev };
            delete copy[msg.channelId];
            return copy;
          });
          return;
        }

        if (payload.type === 'chat:deleted' && typeof payload.messageId === 'string') {
          setMessages((prev) => prev.filter((m) => m.id !== payload.messageId));
          return;
        }

        if (payload.type === 'chat:typing') {
          const channelId = typeof payload.channelId === 'string' ? payload.channelId : '';
          const stuId = typeof payload.studentId === 'string' ? payload.studentId : '';
          const fullName = typeof payload.fullName === 'string' ? payload.fullName : 'Sinfdosh';
          const isTyping = Boolean(payload.isTyping);
          if (!channelId || !knownMateIds.has(stuId)) return;
          setTypingByChannel((prev) => {
            if (!isTyping) {
              const copy = { ...prev };
              delete copy[channelId];
              return copy;
            }
            return { ...prev, [channelId]: { studentId: stuId, fullName } };
          });
          return;
        }

        if (payload.type === 'chat:error' && typeof payload.error === 'string') {
          setErrorBanner(payload.error);
        }
      };

      ws.onclose = () => {
        if (isUnmounted) return;
        setWsConnected(false);
        wsRef.current = null;
        const delay = Math.min(8000, 1000 * Math.pow(2, attempt));
        attempt += 1;
        reconnectTimerRef.current = window.setTimeout(connectWs, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    void loadRestSnapshot();
    connectWs();

    return () => {
      isUnmounted = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [
    authToken,
    isAdminPreview,
    activeStudentId,
    effectiveClassroomId,
    appendIdempotentMessage,
    scopedFallbackMessages,
    scopedClassmateIds,
  ]);

  const selfId = actorStudentId || activeStudentId;

  const visibleClassmates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classmates.filter((c) => {
      if (c.classroomId !== effectiveClassroomId) return false;
      if (c.id === selfId) return false;
      if (!q) return true;
      return c.fullName.toLowerCase().includes(q) || c.studentCode.toLowerCase().includes(q);
    });
  }, [classmates, effectiveClassroomId, selfId, searchQuery]);

  const subjectOptions = useMemo(() => {
    const base = new Set<string>(['Umumiy savol', 'Uy vazifasi', 'BSB / CHSB']);
    for (const st of classroom.subjectTeachers ?? []) {
      if (st.subject.trim()) base.add(st.subject.trim());
    }
    return Array.from(base);
  }, [classroom.subjectTeachers]);

  const channelMessages = useMemo(() => {
    return messages.filter((m) => {
      if (m.classroomId !== effectiveClassroomId) return false;
      if (m.channelId !== selectedChannelId) return false;
      if (subjectFilter !== 'all' && m.subjectTag !== subjectFilter) return false;
      return true;
    });
  }, [messages, effectiveClassroomId, selectedChannelId, subjectFilter]);

  useEffect(() => {
    setLastSeenByChannel((prev) => ({
      ...prev,
      [selectedChannelId]: messages.filter(
        (m) => m.classroomId === effectiveClassroomId && m.channelId === selectedChannelId
      ).length,
    }));
  }, [selectedChannelId, messages, effectiveClassroomId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [channelMessages.length, selectedChannelId]);

  const getLastMessageForChannel = (channelId: string) => {
    const list = messages.filter(
      (m) => m.classroomId === effectiveClassroomId && m.channelId === channelId
    );
    return list.length > 0 ? list[list.length - 1] : null;
  };

  const getUnreadCountForChannel = (channelId: string) => {
    if (channelId === selectedChannelId) return 0;
    const total = messages.filter(
      (m) => m.classroomId === effectiveClassroomId && m.channelId === channelId
    ).length;
    const seen = lastSeenByChannel[channelId];
    if (typeof seen !== 'number') return 0;
    return Math.max(0, total - seen);
  };

  const activePartner = useMemo(() => {
    if (!selectedChannelId.startsWith('dm:')) return null;
    const parts = selectedChannelId.slice('dm:'.length).split('__');
    const partnerId = parts.find((id) => id !== selfId);
    return (
      classmates.find((c) => c.id === partnerId && c.classroomId === effectiveClassroomId) ??
      null
    );
  }, [selectedChannelId, selfId, classmates, effectiveClassroomId]);

  const emitTyping = (typing: boolean) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: 'chat:typing',
        channelId: selectedChannelId,
        isTyping: typing,
      })
    );
  };

  const handleDraftChange = (value: string) => {
    setDraftText(value);
    setErrorBanner(null);
    emitTyping(value.trim().length > 0);
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      emitTyping(false);
    }, 1800);
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanText = draftText.trim();
    if (!cleanText || isSending) return;

    const msgId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      id: msgId,
      channelId: selectedChannelId,
      text: cleanText,
      subjectTag: composerSubject,
      replyToId: replyTo?.id,
    };

    emitTyping(false);
    setDraftText('');
    setReplyTo(null);
    setErrorBanner(null);

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:send', ...payload }));
      return;
    }

    if (!authToken) {
      setErrorBanner('Xabar yuborish uchun tizimga server orqali kiring.');
      return;
    }

    setIsSending(true);
    try {
      const res = await fetch('/api/chat/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          ...payload,
          actingStudentId: isAdminPreview ? activeStudentId : undefined,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        message?: ChatMessage;
        error?: string;
      };
      if (!res.ok) {
        setErrorBanner(body.error || 'Xabar yuborishda xatolik yuz berdi.');
        setDraftText(cleanText);
        return;
      }
      if (body.message) {
        appendIdempotentMessage(body.message, selfId, new Set(classmates.map((c) => c.id)));
      }
    } catch {
      setErrorBanner('Server bilan aloqa uzildi. Qayta urinib ko‘ring.');
      setDraftText(cleanText);
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:delete', messageId }));
      return;
    }
    if (!authToken) return;
    const params = isAdminPreview && activeStudentId ? `?studentId=${activeStudentId}` : '';
    const res = await fetch(`/api/chat/messages/${encodeURIComponent(messageId)}${params}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    }
  };

  const onlineCount = onlineStudentIds.filter((id) => id !== selfId).length;
  const activeTyping = typingByChannel[selectedChannelId];
  const classRoomLast = getLastMessageForChannel(classChannelId);
  const activeStudentsList = useMemo(
    () => allStudents.filter((s) => s.status !== 'archived'),
    [allStudents]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-slate-900">
            {classroom.name} — Sinfdoshlar bilan savol-javob chati
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
            <span>
              Faqat {classroom.name} sinfi o‘quvchilari uchun yopiq chat — boshqa sinflar, o‘qituvchi va ota-onalar ko‘ra olmaydi
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {isAdminPreview && onSelectStudentId && activeStudentsList.length > 1 && (
            <select
              value={activeStudentId}
              onChange={(e) => onSelectStudentId(e.target.value)}
              aria-label="O‘quvchi ko‘rinishini tanlash"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {activeStudentsList.map((s) => {
                const clsName =
                  allClassrooms.find((c) => c.id === s.classroomId)?.name ?? s.classroomId;
                return (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({clsName})
                  </option>
                );
              })}
            </select>
          )}
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 whitespace-nowrap">
            {wsConnected ? (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                <Wifi className="h-3.5 w-3.5 text-emerald-700" />
                Jonli aloqa faol
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                Qayta ulanmoqda...
              </>
            )}
          </span>
          <span className="font-mono text-slate-500 tabular-nums whitespace-nowrap">
            {onlineCount} nafar sinfdosh onlayn
          </span>
        </div>
      </div>

      {errorBanner && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="rounded p-1 hover:bg-red-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Pane: Same-Class Group Chat + Same-Classmates DM Roster */}
        <aside className="flex h-[640px] flex-col rounded-xl border border-slate-200 bg-white lg:col-span-4">
          <div className="border-b border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                {classroom.name} sinf kanallari
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                {classmates.length} sinfdosh
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedChannelId(classChannelId);
                setReplyTo(null);
              }}
              className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                selectedChannelId === classChannelId
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
              }`}
            >
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white">
                <Users className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-slate-900">
                    {classroom.name} umumiy chati
                  </span>
                  {getUnreadCountForChannel(classChannelId) > 0 && (
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-blue-700">
                      +{getUnreadCountForChannel(classChannelId)}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">
                  {classRoomLast
                    ? `${classRoomLast.senderName.split(' ')[0]}: ${classRoomLast.text}`
                    : 'Faqat shu sinf o‘quvchilari uchun umumiy savol-javob'}
                </p>
              </div>
            </button>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Sinfdoshni qidirish..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {visibleClassmates.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-slate-500">
                Qidiruv bo‘yicha {classroom.name} sinfidan sinfdosh topilmadi.
              </div>
            ) : (
              <>
                <div className="px-2 pb-1 text-[11px] font-medium text-slate-400">
                  {classroom.name} sinfdoshiga shaxsiy savol yuborish
                </div>
                {visibleClassmates.map((mate) => {
                  const dmId = buildDmChannelId(selfId, mate.id);
                  const isActive = selectedChannelId === dmId;
                  const isOnline = onlineStudentIds.includes(mate.id);
                  const lastMsg = getLastMessageForChannel(dmId);
                  const unread = getUnreadCountForChannel(dmId);

                  return (
                    <button
                      key={mate.id}
                      type="button"
                      onClick={() => {
                        setSelectedChannelId(dmId);
                        setReplyTo(null);
                      }}
                      className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 font-mono text-xs font-semibold text-slate-800">
                        {getInitials(mate.fullName)}
                        {isOnline && (
                          <span
                            title="Hozir onlayn"
                            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-600"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold">{mate.fullName}</span>
                          <span
                            className={`font-mono text-[10px] tabular-nums ${
                              isActive ? 'text-slate-300' : 'text-slate-400'
                            }`}
                          >
                            {unread > 0 ? `+${unread}` : mate.studentCode}
                          </span>
                        </div>
                        <p
                          className={`truncate text-[11px] ${
                            isActive ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {lastMsg
                            ? lastMsg.text
                            : isOnline
                              ? 'Onlayn · Savol yozishingiz mumkin'
                              : 'Shaxsiy suhbatni boshlash'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </aside>

        {/* Right Pane: Active Chat Thread & Composer */}
        <section className="flex h-[640px] flex-col rounded-xl border border-slate-200 bg-white lg:col-span-8">
          {/* Chat Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                {activePartner ? (
                  <UserCheck className="h-4 w-4 text-blue-700" />
                ) : (
                  <MessageSquare className="h-4 w-4 text-blue-700" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-slate-900">
                  {activePartner ? activePartner.fullName : `${classroom.name} umumiy chati`}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {activePartner
                    ? `${classroom.name} · ${activePartner.studentCode} · ${
                        onlineStudentIds.includes(activePartner.id)
                          ? 'Hozir tarmoqda'
                          : 'Shaxsiy savol-javob'
                      }`
                    : `Faqat ${classroom.name} (${classmates.length} nafar sinfdosh) · Yopiq sinf suhbati`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Mavzu bo‘yicha filtrlash"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="all">Barcha mavzular</option>
                {subjectOptions.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-slate-50/40">
            {channelMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center px-4">
                <MessageSquare className="h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm font-medium text-slate-800">
                  Hali xabarlar yo‘q
                </p>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  {activePartner
                    ? `${activePartner.fullName}ga uy vazifasi, dars jadvali yoki BSB tayyorgarligi haqida savol bering.`
                    : `${classroom.name} sinfdoshlaridan birinchi bo‘lib savol so‘rang yoki tezkor savol namunasidan foydalaning.`}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {QUICK_QUESTION_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setDraftText(q)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 hover:border-blue-300 hover:text-blue-700 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              channelMessages.map((msg) => {
                const isOwn = msg.senderStudentId === selfId;
                const canDelete = isOwn || isAdminPreview;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`group max-w-[85%] sm:max-w-[75%] rounded-xl border px-4 py-2.5 ${
                        isOwn
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-200 bg-white text-slate-900'
                      }`}
                    >
                      <div
                        className={`mb-1 flex flex-wrap items-center gap-1.5 text-[11px] ${
                          isOwn ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        <span className={`font-semibold ${isOwn ? 'text-white' : 'text-slate-800'}`}>
                          {isOwn ? 'Siz' : msg.senderName}
                        </span>
                        {msg.senderCode && (
                          <span className="font-mono tabular-nums">· {msg.senderCode}</span>
                        )}
                        {msg.subjectTag && <span>· {msg.subjectTag}</span>}
                        <span className="font-mono tabular-nums">· {msg.createdAt.slice(-5)}</span>
                      </div>

                      {msg.replyToPreview && (
                        <div
                          className={`mb-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                            isOwn
                              ? 'border-blue-500/70 bg-blue-800/60 text-blue-100'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          <div className="font-semibold">{msg.replyToPreview.senderName}</div>
                          <div className="truncate">{msg.replyToPreview.text}</div>
                        </div>
                      )}

                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.text}</p>

                      <div
                        className={`mt-1.5 flex items-center justify-end gap-2 text-[11px] opacity-80 group-hover:opacity-100 ${
                          isOwn ? 'text-blue-100' : 'text-slate-400'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setReplyTo(msg)}
                          className={`inline-flex items-center gap-1 hover:underline ${
                            isOwn ? 'hover:text-white' : 'hover:text-slate-700'
                          }`}
                        >
                          <CornerUpLeft className="h-3 w-3" />
                          Javob berish
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(msg.id)}
                            className={`inline-flex items-center gap-1 hover:underline ${
                              isOwn ? 'hover:text-red-200' : 'hover:text-red-600'
                            }`}
                          >
                            <Trash2 className="h-3 w-3" />
                            O‘chirish
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {activeTyping && activeTyping.studentId !== selfId && (
              <div className="text-xs italic text-slate-500">
                {activeTyping.fullName} yozmoqda...
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <form onSubmit={handleSend} className="border-t border-slate-200 bg-white p-4 space-y-2.5">
            {replyTo && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-blue-900">
                    Javob: {replyTo.senderName}
                  </span>
                  <p className="truncate text-blue-800/80">{replyTo.text}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="rounded p-1 text-blue-700 hover:bg-blue-100"
                  aria-label="Javobni bekor qilish"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-medium text-slate-500">Mavzu:</label>
                <select
                  value={composerSubject}
                  onChange={(e) => setComposerSubject(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                >
                  {subjectOptions.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {draftText.length}/1000
              </span>
            </div>

            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                maxLength={1000}
                value={draftText}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={
                  activePartner
                    ? `${activePartner.fullName}ga savol yozing...`
                    : `${classroom.name} sinfdoshlariga savol yozing (Enter — yuborish)...`
                }
                className="flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="submit"
                disabled={!draftText.trim() || isSending}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" />
                Yuborish
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
