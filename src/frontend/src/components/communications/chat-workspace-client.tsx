'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Check,
  CheckCheck,
  ExternalLink,
  FileText,
  MessageSquare,
  Mic,
  Paperclip,
  Pencil,
  Pin,
  Reply,
  Search,
  Send,
  Square,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ChatMessageDTO,
  ChatThreadDetailDTO,
  ChatThreadSummaryDTO,
  NotificationErrorCode,
} from '@/modules/notifications/contracts/notification-contract';
import {
  editChatMessageAction,
  revokeChatMessageAction,
  sendChatMessageAction,
  togglePinChatMessageAction,
  updateChatThreadStateAction,
} from '@/modules/notifications/actions';
import {
  KNOWN_NOTIFICATION_ERRORS,
  formatCommTime,
  isSafeCallUrl,
} from './comm-utils';

interface ChatWorkspaceClientProps {
  locale: 'vi' | 'en';
  currentUserId: string;
  initialThreads: ChatThreadSummaryDTO[];
  initialActiveThread: ChatThreadDetailDTO | null;
}

export function ChatWorkspaceClient({
  locale,
  currentUserId,
  initialThreads,
  initialActiveThread,
}: ChatWorkspaceClientProps) {
  const router = useRouter();
  const t = useTranslations('communications');
  const tChat = useTranslations('communications.chat');

  const [threads, setThreads] =
    React.useState<ChatThreadSummaryDTO[]>(initialThreads);
  const [activeThread, setActiveThread] =
    React.useState<ChatThreadDetailDTO | null>(initialActiveThread);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [body, setBody] = React.useState('');
  const [replyTo, setReplyTo] = React.useState<ChatMessageDTO | null>(null);
  const [editingMsg, setEditingMsg] = React.useState<ChatMessageDTO | null>(
    null,
  );
  const [editText, setEditText] = React.useState('');

  // Call room modal
  const [callOpen, setCallOpen] = React.useState(false);
  const [callUrl, setCallUrl] = React.useState('');

  // Voice recording (MediaRecorder)
  const [recording, setRecording] = React.useState(false);
  const [recordSeconds, setRecordSeconds] = React.useState(0);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);

  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const mapErr = (code: NotificationErrorCode) => {
    const safe = KNOWN_NOTIFICATION_ERRORS.includes(code)
      ? code
      : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  // Incremental 5s polling while tab is visible (09-005)
  React.useEffect(() => {
    if (!activeThread) return;
    const timer = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible'
      ) {
        router.refresh();
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [activeThread, router]);

  React.useEffect(() => {
    if (!recording) return;
    const iv = setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(iv);
  }, [recording]);

  const handleSelectThread = (threadId: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('threadId', threadId);
    router.push(url.pathname + url.search);
  };

  const handleToggleMute = async () => {
    if (!activeThread) return;
    const nextMuted = !activeThread.isMuted;
    const res = await updateChatThreadStateAction(activeThread.id, {
      isMuted: nextMuted,
    });
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setActiveThread((prev) => (prev ? { ...prev, isMuted: nextMuted } : prev));
    setThreads((prev) =>
      prev.map((th) =>
        th.id === activeThread.id ? { ...th, isMuted: nextMuted } : th,
      ),
    );
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !body.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    const res = await sendChatMessageAction(activeThread.id, {
      messageType: 'TEXT',
      body: body.trim(),
      replyToMessageId: replyTo?.id ?? null,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setActiveThread((prev) =>
      prev ? { ...prev, messages: [...prev.messages, res.data] } : prev,
    );
    setBody('');
    setReplyTo(null);
  };

  const handleSendCallLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !isSafeCallUrl(callUrl)) {
      setErrorMsg(t('errors.UNSAFE_CALL_URL'));
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    const res = await sendChatMessageAction(activeThread.id, {
      messageType: 'CALL_LINK',
      callRoomUrl: callUrl.trim(),
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setActiveThread((prev) =>
      prev ? { ...prev, messages: [...prev.messages, res.data] } : prev,
    );
    setCallUrl('');
    setCallOpen(false);
  };

  const handleFileUpload = async (file: File) => {
    if (!activeThread) return;
    setBusy(true);
    setErrorMsg(null);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('purpose', 'CHAT_ATTACHMENT');

    try {
      const upRes = await fetch('/api/v1/notifications/attachments/upload', {
        method: 'POST',
        body: formData,
      });
      const upJson = (await upRes.json()) as {
        success?: boolean;
        data?: { id: string; mimeType: string };
        errorCode?: NotificationErrorCode;
      };
      if (!upRes.ok || !upJson.success || !upJson.data?.id) {
        setErrorMsg(mapErr(upJson.errorCode ?? 'INTERNAL_ERROR'));
        setBusy(false);
        return;
      }

      const isImage = upJson.data.mimeType.startsWith('image/');
      const res = await sendChatMessageAction(activeThread.id, {
        messageType: isImage ? 'IMAGE' : 'FILE',
        attachmentId: upJson.data.id,
      });
      setBusy(false);
      if (!res.success) {
        setErrorMsg(mapErr(res.errorCode));
        return;
      }
      setActiveThread((prev) =>
        prev ? { ...prev, messages: [...prev.messages, res.data] } : prev,
      );
    } catch {
      setErrorMsg(t('errors.INTERNAL_ERROR'));
      setBusy(false);
    }
  };

  const handleToggleVoice = async () => {
    if (!activeThread) return;
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setErrorMsg(t('errors.UNSUPPORTED_FILE_TYPE'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      setRecordSeconds(0);
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const formData = new FormData();
        formData.append('file', blob, `voice-${Date.now()}.webm`);
        formData.append('purpose', 'VOICE_NOTE');

        setBusy(true);
        try {
          const upRes = await fetch('/api/v1/notifications/attachments/upload', {
            method: 'POST',
            body: formData,
          });
          const upJson = (await upRes.json()) as {
            success?: boolean;
            data?: { id: string };
            errorCode?: NotificationErrorCode;
          };
          if (upRes.ok && upJson.success && upJson.data?.id) {
            const msgRes = await sendChatMessageAction(activeThread.id, {
              messageType: 'VOICE_NOTE',
              attachmentId: upJson.data.id,
              durationSeconds: Math.max(1, recordSeconds),
            });
            if (msgRes.success) {
              setActiveThread((prev) =>
                prev
                  ? { ...prev, messages: [...prev.messages, msgRes.data] }
                  : prev,
              );
            }
          }
        } finally {
          setBusy(false);
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      setErrorMsg(t('errors.INTERNAL_ERROR'));
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMsg || !editText.trim()) return;
    const res = await editChatMessageAction(editingMsg.id, {
      body: editText.trim(),
    });
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setActiveThread((prev) =>
      prev
        ? {
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === editingMsg.id ? res.data : m,
            ),
          }
        : prev,
    );
    setEditingMsg(null);
  };

  const handleRevoke = async (messageId: string) => {
    const res = await revokeChatMessageAction(messageId);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setActiveThread((prev) =>
      prev
        ? {
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === messageId ? res.data : m,
            ),
          }
        : prev,
    );
  };

  const handleTogglePin = async (messageId: string) => {
    const res = await togglePinChatMessageAction(messageId);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setActiveThread((prev) =>
      prev
        ? {
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === messageId ? res.data : m,
            ),
          }
        : prev,
    );
  };

  const displayedMessages = React.useMemo(() => {
    if (!activeThread) return [];
    if (!searchQuery.trim()) return activeThread.messages;
    const q = searchQuery.toLowerCase();
    return activeThread.messages.filter((m) =>
      (m.body ?? '').toLowerCase().includes(q),
    );
  }, [activeThread, searchQuery]);

  const typingUsers =
    activeThread?.participants.filter(
      (p) => p.userId !== currentUserId && p.isTyping,
    ) ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-3 min-h-[540px]">
      {/* Left: Thread List */}
      <aside className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-3 space-y-2">
        <p className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">
          {tChat('threadsTitle')}
        </p>
        {threads.length === 0 ? (
          <p className="p-4 text-xs text-slate-400 text-center">
            {tChat('threadsEmpty')}
          </p>
        ) : (
          <div className="space-y-1.5">
            {threads.map((th) => {
              const isSelected = activeThread?.id === th.id;
              const onlineOther = th.participants.some(
                (p) => p.userId !== currentUserId && p.isOnline,
              );
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => handleSelectThread(th.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-sky-500/50 bg-sky-500/10'
                      : 'border-[#1E293B] bg-[#0B131E] hover:border-[#334155]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-sky-300">
                      {t(`threadTypes.${th.threadType}`)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {onlineOther && (
                        <span
                          title={t('common.online')}
                          className="h-2 w-2 rounded-full bg-emerald-400"
                        />
                      )}
                      {th.unreadCount > 0 && (
                        <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {th.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-xs font-bold text-white truncate">
                    {th.title}
                  </p>
                  {th.lastMessagePreview && (
                    <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                      {th.lastMessagePreview}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Right: Active Thread */}
      <section className="lg:col-span-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] flex flex-col justify-between overflow-hidden">
        {!activeThread ? (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-xs text-slate-400 space-y-2">
            <MessageSquare className="h-8 w-8 text-slate-500" />
            <p>{tChat('selectThreadPrompt')}</p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <div className="border-b border-[#1E293B] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    {activeThread.title}
                  </h2>
                  {typingUsers.length > 0 && (
                    <p className="text-[11px] text-emerald-300">
                      {typingUsers.map((u) => u.displayName).join(', ')}{' '}
                      {t('common.typing')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCallOpen(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 text-[11px] font-semibold text-sky-300"
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>{tChat('callRoomBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 text-[11px] font-semibold text-slate-300"
                  >
                    {activeThread.isMuted ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5 text-amber-300" />
                        <span>{tChat('unmuteBtn')}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                        <span>{tChat('muteBtn')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Search & Pinned Banner */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('common.searchPlaceholder')}
                    className="h-8 w-full rounded-lg border border-[#243244] bg-[#0B131E] pl-8 pr-3 text-xs text-white"
                  />
                </div>
                {activeThread.pinnedMessages.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                    <Pin className="h-3 w-3" />
                    <span>
                      {tChat('pinnedBanner', {
                        count: activeThread.pinnedMessages.length,
                      })}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mx-4 mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
              >
                {errorMsg}
              </div>
            )}

            {/* Message Feed */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[420px]">
              {displayedMessages.map((msg) => {
                const isMine = msg.senderUserId === currentUserId;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-2xl border p-3 text-xs space-y-1.5 ${
                        isMine
                          ? 'border-sky-500/30 bg-sky-500/10 text-white'
                          : 'border-[#1E293B] bg-[#0B131E] text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 text-[10px] text-slate-400">
                        <span className="font-bold text-slate-300">
                          {msg.senderName}
                        </span>
                        <span>{formatCommTime(msg.createdAt, locale)}</span>
                      </div>

                      {msg.replyTo && (
                        <div className="rounded-lg border-l-2 border-sky-400 bg-black/25 px-2 py-1 text-[11px] text-slate-300">
                          <span className="font-semibold">
                            {msg.replyTo.senderName}:{' '}
                          </span>
                          <span>
                            {msg.replyTo.isRevoked
                              ? tChat('revokedPlaceholder')
                              : msg.replyTo.bodyPreview}
                          </span>
                        </div>
                      )}

                      {msg.isRevoked ? (
                        <p className="italic text-slate-400">
                          {tChat('revokedPlaceholder')}
                        </p>
                      ) : (
                        <>
                          {msg.messageType === 'TEXT' && msg.body && (
                            <p className="whitespace-pre-line">{msg.body}</p>
                          )}

                          {msg.messageType === 'IMAGE' && msg.attachment && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={msg.attachment.downloadUrl}
                              alt={msg.attachment.fileName}
                              className="max-h-48 rounded-lg object-contain"
                            />
                          )}

                          {msg.messageType === 'FILE' && msg.attachment && (
                            <a
                              href={msg.attachment.downloadUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-sky-300 underline"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>{msg.attachment.fileName}</span>
                            </a>
                          )}

                          {msg.messageType === 'VOICE_NOTE' &&
                            msg.attachment && (
                              <audio
                                controls
                                src={msg.attachment.downloadUrl}
                                className="h-8 max-w-full"
                              />
                            )}

                          {msg.messageType === 'CALL_LINK' &&
                            isSafeCallUrl(msg.callRoomUrl) && (
                              <a
                                href={msg.callRoomUrl!}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950"
                              >
                                <Video className="h-3.5 w-3.5" />
                                <span>{tChat('joinCallBtn')}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                        </>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-slate-400">
                        <div className="flex items-center gap-2">
                          {msg.editedAt && <span>{tChat('editedLabel')}</span>}
                          {isMine && (
                            <span className="inline-flex items-center gap-0.5 text-sky-300">
                              {msg.readByUserIds.length > 1 ? (
                                <>
                                  <CheckCheck className="h-3 w-3" />
                                  <span>
                                    {tChat('readByCount', {
                                      count: msg.readByUserIds.length - 1,
                                    })}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>{tChat('sentLabel')}</span>
                                </>
                              )}
                            </span>
                          )}
                        </div>

                        {!msg.isRevoked && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setReplyTo(msg)}
                              aria-label={tChat('replyBtn')}
                              className="hover:text-white"
                            >
                              <Reply className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTogglePin(msg.id)}
                              aria-label={
                                msg.isPinned ? tChat('unpinBtn') : tChat('pinBtn')
                              }
                              className="hover:text-amber-300"
                            >
                              <Pin className="h-3 w-3" />
                            </button>
                            {isMine && msg.messageType === 'TEXT' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsg(msg);
                                  setEditText(msg.body ?? '');
                                }}
                                aria-label={tChat('editBtn')}
                                className="hover:text-sky-300"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                            {isMine && (
                              <button
                                type="button"
                                onClick={() => handleRevoke(msg.id)}
                                aria-label={tChat('revokeBtn')}
                                className="hover:text-rose-300"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Reply / Edit Bar & Composer */}
            <div className="border-t border-[#1E293B] p-3 space-y-2">
              {replyTo && (
                <div className="flex items-center justify-between rounded-lg bg-[#0B131E] px-3 py-1.5 text-[11px] text-slate-300">
                  <span>
                    {tChat('replyingTo', { name: replyTo.senderName })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    aria-label={t('common.close')}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {editingMsg ? (
                <form onSubmit={handleSaveEdit} className="flex gap-2">
                  <input
                    type="text"
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    className="h-9 flex-1 rounded-xl border border-sky-500/40 bg-[#0B131E] px-3 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="h-9 rounded-xl bg-sky-500 px-3 text-xs font-bold text-slate-950"
                  >
                    {t('common.save')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingMsg(null)}
                    className="h-9 rounded-xl border border-[#243244] px-3 text-xs text-slate-300"
                  >
                    {t('common.cancel')}
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={handleSendText}
                  className="flex flex-wrap items-center gap-2"
                >
                  <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#243244] bg-[#0B131E] px-2.5 text-xs text-slate-300 hover:text-white">
                    <Paperclip className="h-3.5 w-3.5" />
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileUpload(f);
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold ${
                      recording
                        ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                        : 'border-[#243244] bg-[#0B131E] text-slate-300'
                    }`}
                  >
                    {recording ? (
                      <>
                        <Square className="h-3 w-3" />
                        <span>
                          {tChat('stopVoiceBtn', { seconds: recordSeconds })}
                        </span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">
                          {tChat('recordVoiceBtn')}
                        </span>
                      </>
                    )}
                  </button>

                  <input
                    type="text"
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={tChat('messagePlaceholder')}
                    className="h-9 flex-1 min-w-[140px] rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
                  />

                  <button
                    type="submit"
                    disabled={busy || !body.trim()}
                    className="inline-flex h-9 items-center gap-1 rounded-xl bg-sky-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{t('common.send')}</span>
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </section>

      {/* Share Call Link Modal */}
      {callOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-sm font-bold text-white">
                {tChat('callRoomBtn')}
              </h2>
              <button
                type="button"
                onClick={() => setCallOpen(false)}
                aria-label={t('common.close')}
              >
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSendCallLink} className="space-y-3">
              <input
                type="url"
                required
                value={callUrl}
                onChange={(e) => setCallUrl(e.target.value)}
                placeholder={tChat('callRoomPrompt')}
                className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCallOpen(false)}
                  className="h-9 rounded-xl border border-[#243244] px-4 text-xs text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950"
                >
                  {tChat('sendCallLinkBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
