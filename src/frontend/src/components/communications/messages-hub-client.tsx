'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Megaphone, MessageSquare } from 'lucide-react';
import type {
  AnnouncementDTO,
  ChatThreadDetailDTO,
  ChatThreadSummaryDTO,
} from '@/modules/notifications/contracts/notification-contract';
import {
  AnnouncementsBoardClient,
  type AnnouncementClassOption,
} from './announcements-board-client';
import { ChatWorkspaceClient } from './chat-workspace-client';

interface MessagesHubClientProps {
  locale: 'vi' | 'en';
  isTutor: boolean;
  currentUserId: string;
  initialThreads: ChatThreadSummaryDTO[];
  initialActiveThread: ChatThreadDetailDTO | null;
  initialAnnouncements: AnnouncementDTO[];
  classes?: AnnouncementClassOption[];
}

export function MessagesHubClient({
  locale,
  isTutor,
  currentUserId,
  initialThreads,
  initialActiveThread,
  initialAnnouncements,
  classes,
}: MessagesHubClientProps) {
  const tHub = useTranslations('communications.hub');
  const [tab, setTab] = React.useState<'CHAT' | 'ANNOUNCEMENTS'>('CHAT');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
          {tHub('pageTitle')}
        </h1>
        <p className="mt-1 text-xs text-slate-400 max-w-2xl">
          {tHub('pageSubtitle')}
        </p>
      </div>

      <div className="flex flex-wrap gap-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-2">
        <button
          type="button"
          onClick={() => setTab('CHAT')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'CHAT'
              ? 'bg-sky-500 text-slate-950'
              : 'bg-[#0B131E] text-slate-300 hover:text-white'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>{tHub('tabChat')}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('ANNOUNCEMENTS')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'ANNOUNCEMENTS'
              ? 'bg-sky-500 text-slate-950'
              : 'bg-[#0B131E] text-slate-300 hover:text-white'
          }`}
        >
          <Megaphone className="h-3.5 w-3.5" />
          <span>
            {tHub('tabAnnouncements', { count: initialAnnouncements.length })}
          </span>
        </button>
      </div>

      {tab === 'CHAT' ? (
        <ChatWorkspaceClient
          locale={locale}
          currentUserId={currentUserId}
          initialThreads={initialThreads}
          initialActiveThread={initialActiveThread}
        />
      ) : (
        <AnnouncementsBoardClient
          locale={locale}
          isTutor={isTutor}
          initialAnnouncements={initialAnnouncements}
          classes={classes}
        />
      )}
    </div>
  );
}
