import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ExternalLink,
  GripHorizontal,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { aiApi } from '../../api/aiApi';
import type { AiCitationSource } from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';
import { MarkdownMessage } from './MarkdownMessage';

interface BubblePosition {
  x: number;
  y: number;
}

interface ChatMessageItem {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  citations?: AiCitationSource[];
  isError?: boolean;
  retryPrompt?: string;
}

const BUBBLE_SIZE = 56;
const EDGE_MARGIN = 16;
const DEFAULT_OFFSET = 20;
const STORAGE_KEY = 'ai_chat_bubble_pos';
const CONV_STORAGE_KEY = 'ai_chat_bubble_conv_id';

const clampPosition = (x: number, y: number): BubblePosition => {
  if (typeof window === 'undefined') return { x, y };
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - BUBBLE_SIZE - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - BUBBLE_SIZE - EDGE_MARGIN);
  return {
    x: Math.min(Math.max(EDGE_MARGIN, x), maxX),
    y: Math.min(Math.max(EDGE_MARGIN, y), maxY),
  };
};

const getInitialPosition = (): BubblePosition => {
  if (typeof window === 'undefined') {
    return { x: 20, y: 20 };
  }

  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<BubblePosition>;
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return clampPosition(parsed.x, parsed.y);
      }
    }
  } catch {
    // Ignore storage read errors
  }

  return clampPosition(
    window.innerWidth - BUBBLE_SIZE - DEFAULT_OFFSET,
    window.innerHeight - BUBBLE_SIZE - DEFAULT_OFFSET
  );
};

const QUICK_PROMPTS = [
  'Tuần này mình có những buổi học trên trường nào?',
  'Môn nào cần ưu tiên ôn tập?',
  'Mình còn nhiệm vụ hoặc deadline nào sắp tới?',
];

export const AiChatBubble: React.FC = () => {
  const [position, setPosition] = useState<BubblePosition>(getInitialPosition);
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(CONV_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [isSending, setIsSending] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Xin chào! Mình là Trợ lý AI học tập. Bạn có thể hỏi nhanh về lịch học trên trường, nhiệm vụ, điểm số hoặc mở Trung tâm Trợ lý AI.',
    },
  ]);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleResize = () => {
      setPosition((prev) => clampPosition(prev.x, prev.y));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(position));
    } catch {
      // Ignore storage write errors
    }
  }, [position]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, streamingText, isOpen]);

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
      moved: false,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 5) {
      drag.moved = true;
    }

    if (drag.moved) {
      setPosition(clampPosition(drag.originX + dx, drag.originY + dy));
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const wasClick = !drag.moved;
    dragRef.current = null;
    if (wasClick) {
      setIsOpen((prev) => !prev);
    }
  };

  const handlePointerCancel = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
  };

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || isSending) return;

    const userMsg: ChatMessageItem = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: content,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');

    setIsSending(true);
    setStatusLabel('Đang kết nối trợ lý AI...');
    setStreamingText('');

    try {
      let activeConvId = conversationId;
      if (!activeConvId) {
        const created = await aiApi.createConversation({ title: content.slice(0, 72) });
        if (created.data?.id) {
          activeConvId = created.data.id;
          setConversationId(activeConvId);
          try {
            sessionStorage.setItem(CONV_STORAGE_KEY, activeConvId);
          } catch {
            // ignore
          }
        }
      }

      if (!activeConvId) {
        throw new Error('Không khởi tạo được cuộc hội thoại AI.');
      }

      let accText = '';
      let accCitations: AiCitationSource[] = [];

      await aiApi.streamMessage(
        activeConvId,
        { content },
        {
          onStatus: (s) => setStatusLabel(s.message),
          onToken: (delta) => {
            accText += delta;
            setStreamingText(accText);
          },
          onCitations: (sources) => {
            accCitations = sources;
          },
          onDone: (payload) => {
            setMessages((prev) => [
              ...prev,
              {
                id: payload.assistantMessage.id,
                sender: 'assistant',
                text: payload.assistantMessage.content || accText,
                citations: payload.assistantMessage.citations || accCitations,
              },
            ]);
          },
          onError: (err) => {
            const errMsg = err.message || 'Không thể xử lý câu hỏi lúc này.';
            toast.error(errMsg, { duration: 5000 });
            setMessages((prev) => [
              ...prev,
              {
                id: `err-${Date.now()}`,
                sender: 'assistant',
                text: errMsg,
                isError: true,
                retryPrompt: content,
              },
            ]);
          },
        }
      );
    } catch (error: unknown) {
      const errStatus = (error as any)?.response?.status;
      const errCode = (error as any)?.response?.data?.error?.code;
      const errMsg = getApiErrorMessage(error, 'Trợ lý AI tạm thời chưa phản hồi. Bạn thử lại nhé.');
      const isConvNotFound =
        errStatus === 404 ||
        errCode === 'ERR_AI_CONVERSATION_NOT_FOUND' ||
        /không tìm thấy cuộc hội thoại/i.test(errMsg);

      if (isConvNotFound) {
        setConversationId(null);
        try {
          sessionStorage.removeItem(CONV_STORAGE_KEY);
        } catch {
          // ignore
        }
      }

      toast.error(errMsg, { duration: 5000 });
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'assistant',
          text: errMsg,
          isError: true,
          retryPrompt: content,
        },
      ]);
    } finally {
      setIsSending(false);
      setStatusLabel('');
      setStreamingText('');
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void sendMessage();
  };

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 768;
  const panelWidth = Math.min(370, viewportW - EDGE_MARGIN * 2);
  const openToLeft = position.x + BUBBLE_SIZE / 2 > viewportW / 2;
  const openAbove = position.y + BUBBLE_SIZE / 2 > viewportH / 2;

  const panelLeft = Math.min(
    Math.max(EDGE_MARGIN, openToLeft ? position.x + BUBBLE_SIZE - panelWidth : position.x),
    Math.max(EDGE_MARGIN, viewportW - panelWidth - EDGE_MARGIN)
  );

  const panelStyle: React.CSSProperties = {
    width: `${panelWidth}px`,
    left: `${panelLeft}px`,
    ...(openAbove
      ? { bottom: `${Math.max(EDGE_MARGIN, viewportH - position.y + 12)}px` }
      : { top: `${Math.min(viewportH - 120, position.y + BUBBLE_SIZE + 12)}px` }),
  };

  return (
    <>
      {isOpen && (
        <section
          role="dialog"
          aria-label="Trợ lý AI"
          style={panelStyle}
          className="fixed z-[55] flex max-h-[min(480px,calc(100vh-110px))] flex-col overflow-hidden rounded-2xl border border-[#D5E6F6] bg-white shadow-2xl shadow-slate-950/15"
        >
          <header className="flex items-center justify-between border-b border-[#E2EDF7] bg-sky-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
                <Bot className="h-4 w-4 text-sky-100" />
              </div>
              <div>
                <h3 className="text-xs font-bold leading-tight">Trợ lý AI</h3>
                <p className="text-[11px] text-sky-200">Cố vấn học tập thông minh</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Link
                to="/ai-chat"
                onClick={() => setIsOpen(false)}
                title="Mở Trung tâm Trợ lý AI"
                className="rounded-lg p-1.5 text-sky-200 transition hover:bg-white/10 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Đóng hộp thoại Trợ lý AI"
                className="rounded-lg p-1.5 text-sky-200 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8FAFC] p-3.5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-5 ${
                    msg.sender === 'user'
                      ? 'rounded-br-sm bg-sky-800 text-white whitespace-pre-wrap break-words'
                      : msg.isError
                        ? 'rounded-bl-sm border border-rose-200 bg-rose-50 text-rose-800 shadow-2xs whitespace-pre-wrap break-words'
                        : 'rounded-bl-sm border border-[#E2EDF7] bg-white text-slate-700 shadow-2xs'
                  }`}
                >
                  {msg.isError && (
                    <div className="mb-1 flex items-center gap-1.5 font-bold text-rose-900">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                      <span>Lỗi xử lý AI</span>
                    </div>
                  )}
                  {msg.sender === 'assistant' && !msg.isError ? (
                    <MarkdownMessage content={msg.text} compact />
                  ) : (
                    msg.text
                  )}
                  {msg.isError && msg.retryPrompt && !isSending && (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() => void sendMessage(msg.retryPrompt)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-800 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Thử lại
                      </button>
                    </div>
                  )}
                  {msg.citations && msg.citations.length > 0 && (
                    <p className="mt-1.5 border-t border-slate-100 pt-1 text-[10px] font-medium text-sky-800">
                      Trích dẫn: {msg.citations.map((c) => c.title).join(', ')}
                    </p>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-[#E2EDF7] bg-white px-3.5 py-2.5 text-xs leading-5 text-slate-700 shadow-2xs">
                  {statusLabel && (
                    <p className="mb-1 flex items-center gap-1.5 text-[11px] text-sky-700">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      {statusLabel}
                    </p>
                  )}
                  {streamingText && <MarkdownMessage content={streamingText} compact />}
                </div>
              </div>
            )}

            {messages.length <= 1 && !isSending && (
              <div className="space-y-1.5 pt-1">
                <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                  <Sparkles className="h-3 w-3 text-sky-700" />
                  Gợi ý nhanh
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-xl border border-sky-200 bg-white px-2.5 py-1 text-left text-[11px] font-medium text-sky-900 transition hover:bg-sky-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-[#E2EDF7] bg-white p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isSending}
              placeholder="Nhập câu hỏi cho Trợ lý AI..."
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              aria-label="Gửi tin nhắn"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-800 text-white transition hover:bg-sky-900 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      )}

      {/* Draggable Floating Bubble */}
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
          width: `${BUBBLE_SIZE}px`,
          height: `${BUBBLE_SIZE}px`,
        }}
        aria-label={isOpen ? 'Thu gọn Trợ lý AI' : 'Mở Trợ lý AI (kéo để di chuyển)'}
        title="Trợ lý AI — Kéo để di chuyển"
        className="fixed z-[56] flex touch-none select-none items-center justify-center rounded-full border-2 border-white bg-sky-800 text-white shadow-xl shadow-sky-950/25 transition-transform hover:scale-105 hover:bg-sky-900 active:scale-95 cursor-grab active:cursor-grabbing"
      >
        {isOpen ? (
          <X className="h-5 w-5" />
        ) : (
          <div className="relative flex items-center justify-center">
            <Bot className="h-6 w-6" />
            <GripHorizontal className="absolute -bottom-3 h-3 w-3 opacity-60" />
          </div>
        )}
      </button>
    </>
  );
};
