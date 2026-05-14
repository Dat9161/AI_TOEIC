'use client';

import { useEffect, useRef, useState } from 'react';
import { Send, Loader2, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse } from '@/lib/types';
import { cn } from '@/lib/utils';

interface ChatMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  createdAt: string;
}

interface ChatSession {
  id: string;
  questionId: string;
}

interface ChatInterfaceProps {
  questionId: string;
  className?: string;
}

export function ChatInterface({ questionId, className }: ChatInterfaceProps) {
  const { t } = useLanguageStore();
  const [chatSession, setChatSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const initSession = async () => {
    if (chatSession) return;
    setIsInitializing(true);
    try {
      const res = await api.post<ApiResponse<ChatSession>>('/ai/chat/sessions', { questionId });
      setChatSession(res.data.data);

      // Load existing messages
      const msgRes = await api.get<ApiResponse<ChatMessage[]>>(
        `/ai/chat/sessions/${res.data.data.id}/messages`,
      );
      setMessages(msgRes.data.data);
    } catch {
      // Session creation failed — will retry on next open
    } finally {
      setIsInitializing(false);
    }
  };

  const handleOpen = async () => {
    setIsOpen(true);
    await initSession();
  };

  const handleSend = async () => {
    if (!input.trim() || !chatSession || isSending) return;

    const userMessage = input.trim();
    setInput('');

    // Optimistic update
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        role: 'USER',
        content: userMessage,
        createdAt: new Date().toISOString(),
      },
    ]);

    setIsSending(true);
    try {
      const res = await api.post<ApiResponse<{ userMessage: ChatMessage; assistantMessage: ChatMessage }>>(
        `/ai/chat/sessions/${chatSession.id}/messages`,
        { content: userMessage },
      );

      // Replace temp message and add assistant response
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.data.data.userMessage,
        res.data.data.assistantMessage,
      ]);
    } catch {
      // Remove temp message on error
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!isOpen) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={handleOpen}
        className={cn('gap-1.5', className)}
      >
        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
        {t('Hỏi AI về câu này', 'Ask AI about this question')}
      </Button>
    );
  }

  return (
    <div className={cn('rounded-lg border border-border bg-card overflow-hidden', className)}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" />
          {t('Chat với AI', 'Chat with AI')}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 text-xs"
          onClick={() => setIsOpen(false)}
        >
          {t('Thu gọn', 'Collapse')}
        </Button>
      </div>

      {/* Messages */}
      <div
        className="h-64 overflow-y-auto p-4 space-y-3"
        role="log"
        aria-label={t('Lịch sử chat', 'Chat history')}
        aria-live="polite"
      >
        {isInitializing && (
          <div className="flex items-center justify-center gap-2 py-4 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span className="text-sm">{t('Đang khởi tạo...', 'Initializing...')}</span>
          </div>
        )}

        {messages.length === 0 && !isInitializing && (
          <p className="text-center text-sm text-muted-foreground py-4">
            {t('Hỏi bất kỳ điều gì về câu hỏi này', 'Ask anything about this question')}
          </p>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={cn(
              'flex',
              msg.role === 'USER' ? 'justify-end' : 'justify-start',
            )}
          >
            <div
              className={cn(
                'max-w-[85%] rounded-lg px-3 py-2 text-sm leading-relaxed',
                msg.role === 'USER'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-foreground',
              )}
            >
              {msg.content}
            </div>
          </div>
        ))}

        {isSending && (
          <div className="flex justify-start">
            <div className="bg-muted rounded-lg px-3 py-2">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border p-3 flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('Nhập câu hỏi...', 'Type your question...')}
          disabled={isSending || isInitializing}
          aria-label={t('Nhập tin nhắn', 'Type a message')}
          className="flex-1 text-sm"
        />
        <Button
          size="icon"
          onClick={handleSend}
          disabled={!input.trim() || isSending || isInitializing}
          aria-label={t('Gửi', 'Send')}
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
