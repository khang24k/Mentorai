import React from 'react';
import dayjs from 'dayjs';

interface ChatMessageProps {
  sender: 'user' | 'ai';
  content: string;
  createdAt?: string;
  isStreaming?: boolean;
}

export const ChatMessage: React.FC<ChatMessageProps> = ({ sender, content, createdAt, isStreaming }) => {
  const isUser = sender === 'user';

  // Basic markdown rendering to handle bold and code blocks
  const renderContent = (text: string) => {
    if (!text && isStreaming) {
      return (
        <div className="flex space-x-1 items-center h-5">
          <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
          <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
          <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
        </div>
      );
    }
    
    // Escape HTML to prevent XSS attacks before applying safe markdown styling
    const escapeHtml = (str: string) => {
      return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    };

    const safeText = escapeHtml(text);

    // Safe formatting for display
    let formattedText = safeText
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/\n/g, '<br />');
    
    // Handle code blocks safely
    formattedText = formattedText.replace(/```([\s\S]*?)```/g, '<pre class="bg-slate-800 text-slate-100 p-3 rounded-md my-2 overflow-x-auto text-sm font-mono"><code>$1</code></pre>');
    formattedText = formattedText.replace(/`([^`]+)`/g, '<code class="bg-slate-200 text-slate-800 px-1.5 py-0.5 rounded text-sm font-mono">$1</code>');

    return <div dangerouslySetInnerHTML={{ __html: formattedText }} className="prose prose-sm max-w-none text-current" />;
  };

  return (
    <div className={`flex w-full mb-6 ${isUser ? 'justify-end' : 'justify-start'}`}>
      {!isUser && (
        <div className="flex-shrink-0 mr-3 mt-1">
          <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center border border-blue-200 shadow-sm">
            <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
        </div>
      )}
      
      <div className={`flex flex-col max-w-[80%] ${isUser ? 'items-end' : 'items-start'}`}>
        <div 
          className={`px-4 py-3 shadow-sm ${
            isUser 
              ? 'bg-blue-500 text-white rounded-2xl rounded-tr-sm' 
              : 'bg-white border border-slate-200 text-slate-800 rounded-2xl rounded-tl-sm'
          }`}
        >
          {renderContent(content)}
        </div>
        
        {createdAt && (
          <span className="text-[11px] text-slate-400 mt-1 px-1">
            {dayjs(createdAt).format('HH:mm')}
          </span>
        )}
      </div>
    </div>
  );
};
