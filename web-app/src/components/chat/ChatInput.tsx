import React, { useState, useRef, useEffect } from 'react';

interface ChatInputProps {
  onSend: (message: string) => void;
  disabled: boolean;
}

export const ChatInput: React.FC<ChatInputProps> = ({ onSend, disabled }) => {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const maxLength = 1000;

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [text]);

  const handleSend = () => {
    if (text.trim() && !disabled) {
      onSend(text.trim());
      setText('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="bg-white border-t border-slate-200 p-4">
      <div className="max-w-4xl mx-auto">
        <div className="relative flex items-end bg-slate-50 border border-slate-300 rounded-2xl overflow-hidden focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-shadow">
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, maxLength))}
            onKeyDown={handleKeyDown}
            placeholder="Hỏi MentorAI bất kỳ điều gì về học tập..."
            disabled={disabled}
            className="w-full max-h-[120px] py-3 pl-4 pr-12 bg-transparent text-slate-800 placeholder-slate-400 outline-none resize-none disabled:opacity-50 text-sm sm:text-base leading-relaxed"
            rows={1}
          />
          <div className="absolute right-2 bottom-2">
            <button
              onClick={handleSend}
              disabled={disabled || !text.trim()}
              className="p-2 rounded-xl bg-blue-500 text-white disabled:bg-slate-200 disabled:text-slate-400 hover:bg-blue-600 transition-colors focus:outline-none"
              title="Gửi"
            >
              <svg className="w-5 h-5 transform rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>
        </div>
        <div className="text-right mt-1.5 px-1">
          <span className={`text-xs ${text.length >= maxLength ? 'text-red-500' : 'text-slate-400'}`}>
            {text.length}/{maxLength}
          </span>
        </div>
      </div>
    </div>
  );
};
