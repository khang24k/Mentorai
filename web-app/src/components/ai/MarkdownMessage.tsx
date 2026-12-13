import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownMessageProps {
  content: string;
  compact?: boolean;
  className?: string;
}

const extractText = (node: React.ReactNode): string => {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join('');
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
};

const CodeBlock: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const [copied, setCopied] = useState(false);

  let language = 'code';
  const childArray = React.Children.toArray(children);
  const firstChild = childArray[0];
  if (React.isValidElement<{ className?: string }>(firstChild)) {
    const match = /language-([\w-]+)/.exec(firstChild.props.className || '');
    if (match?.[1]) {
      language = match[1];
    }
  }

  const rawCode = extractText(children).replace(/\n$/, '');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard write errors in restricted contexts
    }
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-slate-800 bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/60 px-3 py-1.5 text-[11px] text-slate-400">
        <span className="font-mono uppercase tracking-wider">{language}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span>Đã chép</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Sao chép</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[0.72rem] leading-relaxed [&_code]:bg-transparent [&_code]:p-0 [&_code]:font-normal [&_code]:text-inherit [&_code]:ring-0">
        {children}
      </pre>
    </div>
  );
};

const createMarkdownComponents = (compact: boolean): Components => ({
  h1: ({ children }) => (
    <h1
      className={`${
        compact ? 'mt-2.5 mb-1 text-[0.86rem]' : 'mt-3.5 mb-1.5 text-[0.95rem]'
      } font-bold leading-snug text-slate-900 first:mt-0`}
    >
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2
      className={`${
        compact ? 'mt-2.5 mb-1 text-[0.82rem]' : 'mt-3.5 mb-1.5 text-[0.88rem]'
      } border-b border-slate-100 pb-1 font-bold leading-snug text-slate-900 first:mt-0`}
    >
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3
      className={`${
        compact ? 'mt-2 mb-1 text-[0.78rem]' : 'mt-3 mb-1.5 text-[0.83rem]'
      } font-bold leading-snug text-sky-950 first:mt-0`}
    >
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4
      className={`${
        compact ? 'mt-1.5 mb-0.5 text-[0.74rem]' : 'mt-2.5 mb-1 text-[0.78rem]'
      } font-semibold leading-snug text-slate-800 first:mt-0`}
    >
      {children}
    </h4>
  ),
  p: ({ children }) => (
    <p
      className={`${
        compact ? 'my-1.5' : 'my-2'
      } leading-relaxed text-slate-700 first:mt-0 last:mb-0`}
    >
      {children}
    </p>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-slate-900">{children}</strong>
  ),
  em: ({ children }) => <em className="italic text-slate-700">{children}</em>,
  ul: ({ children }) => (
    <ul
      className={`${
        compact ? 'my-1 space-y-0.5 pl-4' : 'my-1.5 space-y-1 pl-5'
      } list-disc marker:text-sky-600 [&_ul]:mt-1 [&_ul]:mb-0.5 [&_ul]:list-[circle] [&_ul]:marker:text-slate-400`}
    >
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol
      className={`${
        compact ? 'my-1 space-y-0.5 pl-4' : 'my-1.5 space-y-1 pl-5'
      } list-decimal marker:font-semibold marker:text-sky-700`}
    >
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="leading-relaxed text-slate-700 [&>p]:my-0.5">{children}</li>
  ),
  hr: () => (
    <hr
      className={`${
        compact ? 'my-2.5' : 'my-3'
      } border-0 border-t border-slate-200/80`}
    />
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2.5 rounded-r-lg border-l-[3px] border-sky-400 bg-sky-50/60 py-1.5 pl-3 pr-2.5 text-slate-700">
      {children}
    </blockquote>
  ),
  code: ({ className, children }) => (
    <code
      className={`${
        className ? `${className} ` : ''
      }rounded-md bg-sky-50 px-1.5 py-0.5 font-mono text-[0.88em] font-semibold text-sky-900 ring-1 ring-sky-200/70`}
    >
      {children}
    </code>
  ),
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => (
    <div className="my-2.5 overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full border-collapse text-left text-[0.74rem]">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-slate-200 bg-sky-50/80 font-semibold text-slate-700">
      {children}
    </thead>
  ),
  tbody: ({ children }) => (
    <tbody className="divide-y divide-slate-100">{children}</tbody>
  ),
  tr: ({ children }) => (
    <tr className="even:bg-slate-50/40">{children}</tr>
  ),
  th: ({ children }) => (
    <th className="px-3 py-2 font-semibold text-slate-800 whitespace-nowrap">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="px-3 py-2 text-slate-700 align-top">{children}</td>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-sky-700 underline decoration-sky-300 underline-offset-2 transition hover:text-sky-900"
    >
      {children}
    </a>
  ),
});

export const MarkdownMessage: React.FC<MarkdownMessageProps> = React.memo(
  ({ content, compact = false, className = '' }) => {
    const components = useMemo(() => createMarkdownComponents(compact), [compact]);

    return (
      <div
        className={`break-words ${
          compact ? 'text-xs' : 'text-[0.78rem]'
        } leading-relaxed text-slate-700 ${className}`.trim()}
      >
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {content}
        </ReactMarkdown>
      </div>
    );
  }
);

MarkdownMessage.displayName = 'MarkdownMessage';
