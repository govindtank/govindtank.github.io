import React, { useState, Component, ErrorInfo, ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import {
  Check,
  Copy,
  ExternalLink,
  X,
  ZoomIn,
  GitCompare,
  Gauge,
  Activity,
  Terminal,
  ChevronDown,
  Lightbulb,
  AlertTriangle,
  Cpu,
  Sparkles,
} from 'lucide-react';
import Mermaid from './Mermaid';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class MarkdownErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Markdown rendering error:", error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 bg-slate-900 border border-amber-500/30 rounded-xl text-slate-300">
          <p className="text-amber-400 font-bold text-sm mb-2">Content Rendering Fallback</p>
          <p className="text-xs text-slate-400">Some complex markdown syntax could not be rendered interactively.</p>
        </div>
      );
    }
    return this.props.children;
  }
}

interface MarkdownRendererProps {
  content: string;
}

export function extractText(node: any): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (node && typeof node === 'object' && node.props && node.props.children) {
    return extractText(node.props.children);
  }
  return '';
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function generateUniqueHeadingId(text: string, counts: Map<string, number>): string {
  const base = slugifyHeading(text) || 'heading';
  const count = counts.get(base) || 0;
  counts.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

/**
 * Interactive Diff Viewer for code patches and before/after comparisons
 */
function DiffViewer({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const lines = code.split('\n');

  let additions = 0;
  let deletions = 0;
  lines.forEach((l) => {
    if (l.startsWith('+') && !l.startsWith('+++')) additions++;
    else if (l.startsWith('-') && !l.startsWith('---')) deletions++;
  });

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative group my-6 rounded-xl overflow-hidden border border-white/10 shadow-2xl bg-[#0b0f19]">
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/90 border-b border-white/10 text-xs font-mono">
        <div className="flex items-center space-x-2.5">
          <GitCompare className="w-4 h-4 text-cyan-400" />
          <span className="font-bold text-slate-200 uppercase tracking-wider">Production Patch Diff</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            +{additions}
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30">
            -{deletions}
          </span>
        </div>
        <button
          onClick={handleCopy}
          aria-label="Copy diff"
          className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors border border-white/5 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span className="text-[11px]">{copied ? 'Copied' : 'Copy Diff'}</span>
        </button>
      </div>

      <div className="overflow-x-auto p-3 font-mono text-xs sm:text-[13px] leading-relaxed">
        {lines.map((line, idx) => {
          const isAdd = line.startsWith('+') && !line.startsWith('+++');
          const isDel = line.startsWith('-') && !line.startsWith('---');
          const isHunk = line.startsWith('@@');

          let bg = 'hover:bg-white/[0.02]';
          let textColor = 'text-slate-300';
          let signBg = '';

          if (isAdd) {
            bg = 'bg-emerald-950/35 hover:bg-emerald-950/45 border-l-2 border-emerald-500';
            textColor = 'text-emerald-300 font-semibold';
            signBg = 'text-emerald-400 font-bold';
          } else if (isDel) {
            bg = 'bg-rose-950/35 hover:bg-rose-950/45 border-l-2 border-rose-500';
            textColor = 'text-rose-300 line-through opacity-80';
            signBg = 'text-rose-400 font-bold';
          } else if (isHunk) {
            bg = 'bg-cyan-950/30 text-cyan-300 font-bold border-l-2 border-cyan-500/50';
            textColor = 'text-cyan-300';
          }

          return (
            <div key={idx} className={`flex items-start px-2 py-0.5 rounded transition-colors ${bg}`}>
              <span className="w-8 select-none text-slate-600 text-right pr-3 shrink-0 font-mono text-[11px]">
                {idx + 1}
              </span>
              <span className={`w-4 select-none shrink-0 ${signBg}`}>
                {isAdd ? '+' : isDel ? '-' : ' '}
              </span>
              <span className={`whitespace-pre-wrap break-all ${textColor}`}>
                {line.startsWith('+') || line.startsWith('-') ? line.substring(1) : line}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Visual Interactive Benchmark Bars with Relative Winner Detection
 */
function BenchmarkVisualizer({ raw }: { raw: string }) {
  let title = 'Performance & Latency Benchmark';
  let unit = 'ms';
  let device = '';
  const items: { label: string; value: number }[] = [];

  try {
    if (raw.trim().startsWith('{')) {
      const data = JSON.parse(raw);
      title = data.title || title;
      unit = data.unit || unit;
      device = data.device || '';
      if (Array.isArray(data.items)) {
        data.items.forEach((it: any) =>
          items.push({ label: it.label || it.name, value: Number(it.value) })
        );
      }
    } else {
      const lines = raw.trim().split('\n');
      for (const line of lines) {
        const parts = line.split(':');
        if (parts.length >= 2) {
          const key = parts[0].trim();
          const val = parts.slice(1).join(':').trim();
          if (key.toLowerCase() === 'title') title = val;
          else if (key.toLowerCase() === 'unit') unit = val;
          else if (key.toLowerCase() === 'device') device = val;
          else {
            const num = parseFloat(val.replace(/[^0-9.]/g, ''));
            if (!isNaN(num)) {
              items.push({ label: key, value: num });
            }
          }
        }
      }
    }
  } catch {
    // fallback gracefully
  }

  if (items.length === 0) {
    return <pre className="p-4 bg-slate-900 text-slate-300 font-mono text-xs rounded-xl">{raw}</pre>;
  }

  const maxValue = Math.max(...items.map((i) => i.value)) || 1;
  const minValue = Math.min(...items.map((i) => i.value));
  const isLowerBetter =
    unit.toLowerCase().includes('ms') ||
    unit.toLowerCase().includes('latency') ||
    unit.toLowerCase().includes('mb') ||
    unit.toLowerCase().includes('time');

  return (
    <div className="my-8 rounded-xl overflow-hidden border border-cyan-500/30 bg-slate-950/90 shadow-[0_0_25px_rgba(6,182,212,0.12)]">
      <div className="flex flex-wrap items-center justify-between px-5 py-3.5 bg-slate-900/90 border-b border-cyan-500/20">
        <div className="flex items-center space-x-2.5">
          <Gauge className="w-4 h-4 text-cyan-400" />
          <span className="font-bold text-white text-sm tracking-wide">{title}</span>
        </div>
        <div className="flex items-center space-x-3 text-xs font-mono text-slate-400">
          {device && (
            <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300">
              {device}
            </span>
          )}
          <span className="text-cyan-400 font-semibold uppercase">Unit: {unit}</span>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {items.map((item, idx) => {
          const pct = Math.max(8, Math.min(100, (item.value / maxValue) * 100));
          const isWinner = isLowerBetter ? item.value === minValue : item.value === maxValue;

          return (
            <div key={idx} className="space-y-1.5">
              <div className="flex justify-between items-center text-xs font-mono">
                <span className={`font-semibold flex items-center space-x-2 ${isWinner ? 'text-emerald-300 font-bold' : 'text-slate-300'}`}>
                  <span>{item.label}</span>
                  {isWinner && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-bold">
                      ⚡ LEADER
                    </span>
                  )}
                </span>
                <span className={`font-bold ${isWinner ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {item.value} {unit}
                </span>
              </div>
              <div className="h-3 w-full bg-slate-900 rounded-full overflow-hidden border border-white/5">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isWinner
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_10px_#10b981]'
                      : 'bg-gradient-to-r from-cyan-600/70 to-blue-500/60'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Cyber-HUD Hardware Telemetry Card
 */
function TelemetryCard({ raw }: { raw: string }) {
  const lines = raw.trim().split('\n');
  const metrics: { key: string; value: string }[] = [];

  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx !== -1) {
      metrics.push({
        key: line.slice(0, idx).trim(),
        value: line.slice(idx + 1).trim(),
      });
    }
  }

  return (
    <div className="my-8 rounded-xl overflow-hidden border border-indigo-500/30 bg-slate-950/90 shadow-[0_0_30px_rgba(99,102,241,0.15)]">
      <div className="flex items-center justify-between px-5 py-3 bg-indigo-950/40 border-b border-indigo-500/20">
        <div className="flex items-center space-x-2.5">
          <Activity className="w-4 h-4 text-indigo-400 animate-pulse" />
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-indigo-300">
            Hardware Lab & Telemetry Log
          </span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-ping"></span>
          <span className="text-[11px] font-mono text-emerald-400 uppercase tracking-widest font-bold">
            Live Verified
          </span>
        </div>
      </div>
      <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {metrics.map((m, i) => (
          <div key={i} className="p-3 rounded-lg bg-slate-900/60 border border-white/5 flex flex-col justify-between">
            <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">{m.key}</span>
            <span className="text-sm font-mono font-bold text-cyan-300 mt-1 break-words">{m.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);
  const [activeImage, setActiveImage] = useState<{ src: string; alt: string } | null>(null);

  const handleCopyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedIndex(id);
    setTimeout(() => {
      setCopiedIndex(null);
    }, 2000);
  };

  // Normalize CRLF line endings
  const normalizedContent = (content || '').replace(/\r\n/g, '\n');

  // Pre-process content to isolate Mermaid diagrams
  const renderBlocks = () => {
    const mermaidRegex = /```mermaid\s*\n([\s\S]*?)\n```/g;
    const parts: { type: 'markdown' | 'mermaid'; content: string }[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = mermaidRegex.exec(normalizedContent)) !== null) {
      if (match.index > lastIndex) {
        parts.push({
          type: 'markdown',
          content: normalizedContent.substring(lastIndex, match.index),
        });
      }
      parts.push({
        type: 'mermaid',
        content: match[1].trim(),
      });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < normalizedContent.length) {
      parts.push({
        type: 'markdown',
        content: normalizedContent.substring(lastIndex),
      });
    }

    return parts;
  };

  const blocks = renderBlocks();
  const headingCounts = new Map<string, number>();

  return (
    <MarkdownErrorBoundary>
      <div className="prose prose-invert max-w-none prose-pre:p-0 prose-pre:bg-transparent">
        {blocks.map((block, blockIdx) => {
          if (block.type === 'mermaid') {
            return (
              <div key={`mermaid-${blockIdx}`} className="my-8">
                <Mermaid chart={block.content} />
              </div>
            );
          }

          return (
            <ReactMarkdown
              key={`md-${blockIdx}`}
              remarkPlugins={[remarkGfm]}
              components={{
                h2({ children }: any) {
                  const text = extractText(children);
                  const id = generateUniqueHeadingId(text, headingCounts);
                  return (
                    <h2
                      id={id}
                      className="scroll-mt-24 text-xl sm:text-2xl font-bold text-slate-100 mt-10 mb-4 tracking-tight border-b border-white/5 pb-2"
                    >
                      {children}
                    </h2>
                  );
                },
                h3({ children }: any) {
                  const text = extractText(children);
                  const id = generateUniqueHeadingId(text, headingCounts);
                  return (
                    <h3 id={id} className="scroll-mt-24 text-lg font-semibold text-slate-200 mt-8 mb-3">
                      {children}
                    </h3>
                  );
                },
                h1({ children }: any) {
                  return (
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-10 mb-4 tracking-tight border-b border-white/10 pb-3">
                      {children}
                    </h1>
                  );
                },
                code({ node, inline, className, children, ...props }: any) {
                  const match = /language-(\\w+)/.exec(className || '');
                  const language = match ? match[1].toLowerCase() : '';
                  const codeString = String(children).replace(/\n$/, '');
                  const codeId = `code-${blockIdx}-${Math.random().toString(36).substring(2, 7)}`;

                  // Fallback for mermaid code blocks passed directly
                  if (language === 'mermaid') {
                    return <Mermaid chart={codeString} />;
                  }

                  if (!inline && language) {
                    if (language === 'diff' || language === 'patch') {
                      return <DiffViewer code={codeString} />;
                    }

                    if (language === 'benchmark' || language === 'perf') {
                      return <BenchmarkVisualizer raw={codeString} />;
                    }

                    if (language === 'telemetry' || language === 'hardware') {
                      return <TelemetryCard raw={codeString} />;
                    }

                    const isCopied = copiedIndex === codeId;

                    return (
                      <div className="relative group my-6 rounded-xl overflow-hidden border border-white/10 shadow-2xl bg-slate-950/90">
                        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/80 border-b border-white/10 text-xs font-mono text-slate-400">
                          <div className="flex items-center space-x-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-red-500/80 inline-block"></span>
                            <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/80 inline-block"></span>
                            <span className="w-2.5 h-2.5 rounded-full bg-green-500/80 inline-block"></span>
                            <span className="ml-2 uppercase tracking-wider text-sky-400 font-bold">
                              {language}
                            </span>
                          </div>

                          <button
                            onClick={() => handleCopyCode(codeString, codeId)}
                            aria-label="Copy code snippet"
                            className="flex items-center space-x-1.5 px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-all text-xs font-sans cursor-pointer"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span className="text-emerald-400 font-semibold">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="p-4 overflow-x-auto text-sm leading-relaxed font-mono">
                          <SyntaxHighlighter
                            style={oneDark}
                            language={language}
                            PreTag="div"
                            customStyle={{
                              margin: 0,
                              padding: 0,
                              background: 'transparent',
                              fontSize: '0.9rem',
                              lineHeight: '1.6',
                            }}
                            {...props}
                          >
                            {codeString}
                          </SyntaxHighlighter>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <code
                      className="px-1.5 py-0.5 rounded bg-white/10 text-sky-300 font-mono text-sm font-normal"
                      {...props}
                    >
                      {children}
                    </code>
                  );
                },

                img({ src, alt }: any) {
                  return (
                    <figure className="my-8 group relative inline-block w-full">
                      <div
                        className="relative rounded-xl overflow-hidden border border-white/10 bg-slate-900/50 cursor-pointer shadow-lg transition-transform hover:scale-[1.01]"
                        onClick={() => setActiveImage({ src, alt: alt || 'Technical Diagram' })}
                      >
                        <img
                          src={src}
                          alt={alt || ''}
                          loading="lazy"
                          className="w-full h-auto max-h-[500px] object-cover rounded-xl"
                        />
                        <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <span className="px-3 py-1.5 rounded-full bg-slate-900/90 text-sky-400 text-xs font-mono flex items-center space-x-1.5 border border-sky-500/30">
                            <ZoomIn className="w-4 h-4" />
                            <span>Click to Zoom</span>
                          </span>
                        </div>
                      </div>
                      {alt && (
                        <figcaption className="text-center text-xs text-slate-400 mt-2 font-mono italic">
                          {alt}
                        </figcaption>
                      )}
                    </figure>
                  );
                },

                a({ href, children }: any) {
                  const isExternal = href?.startsWith('http');
                  return (
                    <a
                      href={href}
                      target={isExternal ? '_blank' : undefined}
                      rel={isExternal ? 'noopener noreferrer' : undefined}
                      className="text-sky-400 hover:text-sky-300 underline underline-offset-4 font-medium transition-colors inline-flex items-center gap-1"
                    >
                      <span>{children}</span>
                      {isExternal && <ExternalLink className="w-3 h-3 inline-block opacity-70" />}
                    </a>
                  );
                },

                blockquote({ children }: any) {
                  const text = extractText(children);
                  const isTldr = text.includes('TL;DR') || text.startsWith('TL;DR');
                  const isFieldNote = text.includes('Field Note') || text.includes('💡');
                  const isHazard =
                    text.includes('Production Hazard') ||
                    text.includes('⚠️') ||
                    text.includes('Trap');
                  const isHardware =
                    text.includes('Hardware Lab') ||
                    text.includes('Hardware Telemetry') ||
                    text.includes('📱');

                  if (isTldr) {
                    return (
                      <div className="my-8 rounded-xl overflow-hidden border border-cyan-500/30 bg-slate-900/60 shadow-[0_0_20px_rgba(6,182,212,0.12)]">
                        <div className="flex items-center space-x-2 px-4 py-2.5 bg-cyan-950/50 border-b border-cyan-500/20 text-xs font-mono font-bold text-cyan-300 uppercase tracking-wider">
                          <Sparkles className="w-4 h-4 text-cyan-400" />
                          <span>Executive Summary / Field Telemetry</span>
                        </div>
                        <div className="p-4 sm:p-5 text-slate-200 text-sm sm:text-base leading-relaxed space-y-2 font-sans [&>ul]:mt-2 [&>ul]:space-y-1 [&>p]:mb-2">
                          {children}
                        </div>
                      </div>
                    );
                  }

                  if (isFieldNote) {
                    return (
                      <div className="my-6 rounded-xl overflow-hidden border border-amber-500/30 bg-amber-950/20 shadow-lg">
                        <div className="flex items-center space-x-2 px-4 py-2 bg-amber-950/40 border-b border-amber-500/20 text-xs font-mono font-bold text-amber-300 uppercase tracking-wider">
                          <Lightbulb className="w-4 h-4 text-amber-400" />
                          <span>Architectural Field Note</span>
                        </div>
                        <div className="p-4 text-slate-200 text-sm sm:text-base leading-relaxed font-sans [&>p]:mb-0">
                          {children}
                        </div>
                      </div>
                    );
                  }

                  if (isHazard) {
                    return (
                      <div className="my-6 rounded-xl overflow-hidden border border-rose-500/30 bg-rose-950/20 shadow-lg">
                        <div className="flex items-center space-x-2 px-4 py-2 bg-rose-950/40 border-b border-rose-500/20 text-xs font-mono font-bold text-rose-300 uppercase tracking-wider">
                          <AlertTriangle className="w-4 h-4 text-rose-400" />
                          <span>Production Hazard & Anti-Pattern</span>
                        </div>
                        <div className="p-4 text-slate-200 text-sm sm:text-base leading-relaxed font-sans [&>p]:mb-0">
                          {children}
                        </div>
                      </div>
                    );
                  }

                  if (isHardware) {
                    return (
                      <div className="my-6 rounded-xl overflow-hidden border border-indigo-500/30 bg-indigo-950/20 shadow-lg">
                        <div className="flex items-center space-x-2 px-4 py-2 bg-indigo-950/40 border-b border-indigo-500/20 text-xs font-mono font-bold text-indigo-300 uppercase tracking-wider">
                          <Cpu className="w-4 h-4 text-indigo-400" />
                          <span>Hardware Verification Lab</span>
                        </div>
                        <div className="p-4 text-slate-200 text-sm sm:text-base leading-relaxed font-sans [&>p]:mb-0">
                          {children}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <blockquote className="my-6 border-l-4 border-cyan-500/70 bg-cyan-950/20 pl-4 pr-3 py-3 rounded-r-lg text-slate-300 italic font-sans">
                      {children}
                    </blockquote>
                  );
                },

                details({ children, ...props }: any) {
                  return (
                    <details
                      className="my-6 rounded-xl border border-white/10 bg-slate-950/60 overflow-hidden group transition-all"
                      {...props}
                    >
                      {children}
                    </details>
                  );
                },

                summary({ children, ...props }: any) {
                  return (
                    <summary
                      className="px-4 py-3 bg-slate-900/80 hover:bg-slate-800/80 cursor-pointer font-mono text-xs sm:text-sm text-cyan-300 font-semibold flex items-center justify-between select-none list-none"
                      {...props}
                    >
                      <div className="flex items-center space-x-2">
                        <Terminal className="w-4 h-4 text-cyan-400" />
                        <span>{children}</span>
                      </div>
                      <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                    </summary>
                  );
                },

                p({ children }: any) {
                  return (
                    <p className="text-slate-300 leading-relaxed my-4 text-base sm:text-lg">
                      {children}
                    </p>
                  );
                },
                ul({ children }: any) {
                  return <ul className="list-disc list-inside space-y-2 my-4 text-slate-300">{children}</ul>;
                },
                ol({ children }: any) {
                  return <ol className="list-decimal list-inside space-y-2 my-4 text-slate-300">{children}</ol>;
                },
                table({ children }: any) {
                  return (
                    <div className="my-8 overflow-x-auto rounded-xl border border-white/10 shadow-lg bg-slate-950/40">
                      <table className="w-full text-left border-collapse text-sm text-slate-300">
                        {children}
                      </table>
                    </div>
                  );
                },
                thead({ children }: any) {
                  return (
                    <thead className="bg-slate-900/90 text-cyan-400 font-mono text-xs uppercase tracking-wider border-b border-white/10">
                      {children}
                    </thead>
                  );
                },
                tr({ children }: any) {
                  return <tr className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">{children}</tr>;
                },
                th({ children }: any) {
                  return <th className="p-3 font-semibold">{children}</th>;
                },
                td({ children }: any) {
                  return <td className="p-3">{children}</td>;
                },
              }}
            >
              {block.content}
            </ReactMarkdown>
          );
        })}

        {/* Lightbox Modal */}
        {activeImage && (
          <div
            className="fixed inset-0 z-[120] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-8 animate-fadeIn"
            onClick={() => setActiveImage(null)}
          >
            <div className="relative max-w-5xl max-h-[90vh] flex flex-col items-center">
              <button
                onClick={() => setActiveImage(null)}
                aria-label="Close zoomed image"
                className="absolute -top-12 right-0 p-2 text-slate-300 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
              <img
                src={activeImage.src}
                alt={activeImage.alt}
                className="max-w-full max-h-[85vh] object-contain rounded-xl border border-white/20 shadow-2xl"
              />
              {activeImage.alt && (
                <p className="mt-3 text-sm text-slate-300 font-mono text-center">
                  {activeImage.alt}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </MarkdownErrorBoundary>
  );
}
