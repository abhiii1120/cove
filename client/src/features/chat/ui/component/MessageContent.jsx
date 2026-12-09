import { isValidElement, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { chatService } from "../../service/chatService";
import { IconDownload, IconPdf } from "./ChatIcons";

const markdownClassName =
  "text-[15px] leading-7 text-[#ECECEC] [&_p]:my-3 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_a]:text-[#7EB6FF] [&_a]:underline [&_h1]:mt-5 [&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_strong]:font-semibold [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-white/20 [&_blockquote]:pl-4 [&_blockquote]:text-white/75 [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_table]:text-sm [&_th]:border [&_th]:border-white/15 [&_th]:bg-white/5 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_td]:border [&_td]:border-white/15 [&_td]:px-3 [&_td]:py-2";

const LANGUAGE_LABELS = {
  js: "JavaScript",
  javascript: "JavaScript",
  ts: "TypeScript",
  typescript: "TypeScript",
  jsx: "JSX",
  tsx: "TSX",
  py: "Python",
  python: "Python",
  html: "HTML",
  css: "CSS",
  json: "JSON",
  bash: "Bash",
  sh: "Shell",
  sql: "SQL",
  java: "Java",
  cpp: "C++",
  c: "C",
  go: "Go",
  rust: "Rust",
  yaml: "YAML",
  yml: "YAML",
  md: "Markdown",
  markdown: "Markdown",
  plaintext: "Plain text",
  text: "Plain text",
};

function formatLanguageLabel(className) {
  const match = /language-([\w-]+)/.exec(className || "");
  const raw = match?.[1]?.toLowerCase() || "text";
  return LANGUAGE_LABELS[raw] || raw;
}

function extractText(node) {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (node?.props?.children) return extractText(node.props.children);
  return "";
}

function CodeBlock({ className, children }) {
  const [copied, setCopied] = useState(false);
  const languageLabel = formatLanguageLabel(className);
  const codeText = extractText(children).replace(/\n$/, "");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-2xl border border-white/8 bg-[#262626]">
      <div className="flex items-center justify-between border-b border-white/6 bg-[#2C2C2C] px-4 py-2 text-xs text-white/70">
        <span className="flex items-center gap-1.5 font-sans font-medium">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-3.5 w-3.5 text-white/60"
            aria-hidden="true"
          >
            <path
              d="m8 9-3 3 3 3m8-6 3 3-3 3m-5 2 2-10"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {languageLabel}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-white/75 transition-colors hover:bg-white/10 hover:text-white"
        >
          {copied ? (
            <>
              <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5">
                <path
                  d="M5 13l4 4L19 7"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Copied
            </>
          ) : (
            <>
              <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5">
                <rect
                  x="9"
                  y="9"
                  width="11"
                  height="11"
                  rx="2"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
                <path
                  d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
              </svg>
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13.5px] leading-relaxed">
        <code className={className}>{children}</code>
      </pre>
    </div>
  );
}

const markdownComponents = {
  pre({ children }) {
    const codeProps = isValidElement(children) ? children.props : {};
    return (
      <CodeBlock className={codeProps.className}>
        {codeProps.children ?? children}
      </CodeBlock>
    );
  },
  code({ className, children, ...props }) {
    return (
      <code
        className={
          className
            ? className
            : "rounded-md bg-white/12 px-1.5 py-0.5 text-[13px] text-[#ECECEC]"
        }
        {...props}
      >
        {children}
      </code>
    );
  },
};

function SourceCitations({ sources }) {
  const [expandedIndex, setExpandedIndex] = useState(null);

  if (!sources?.length) return null;

  return (
    <div className="mt-3 border-t border-white/6 pt-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs font-medium text-white/45">Sources:</span>
        {sources.map((src, idx) => {
          const isOpen = expandedIndex === idx;
          const label = src.pageNumber
            ? `${src.fileName} · p. ${src.pageNumber}`
            : src.fileName;
          return (
            <button
              key={`${src.documentId}-${src.chunkIndex}-${idx}`}
              type="button"
              onClick={() => setExpandedIndex(isOpen ? null : idx)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                isOpen
                  ? "border-white/25 bg-[#2A2A2A] text-white"
                  : "border-white/10 bg-[#171717] text-white/70 hover:border-white/20 hover:text-white"
              }`}
            >
              <span className="truncate max-w-44">{label}</span>
              <span className="text-white/40">
                {Math.round((src.score || 0) * 100)}%
              </span>
            </button>
          );
        })}
      </div>

      {expandedIndex !== null && sources[expandedIndex] && (
        <div className="mt-2 rounded-xl border border-white/8 bg-[#171717] p-3 text-xs leading-relaxed text-white/75">
          <p className="mb-1 font-medium text-white/90">
            {sources[expandedIndex].fileName}
            {sources[expandedIndex].pageNumber
              ? ` (Page ${sources[expandedIndex].pageNumber})`
              : ""}
            {" · "}
            {Math.round((sources[expandedIndex].score || 0) * 100)}% match
          </p>
          <p className="text-white/65">{sources[expandedIndex].snippet}</p>
        </div>
      )}
    </div>
  );
}

function GeneratedImages({ images }) {
  if (!images?.length) return null;

  const handleDownloadImage = (img, idx) => {
    const link = document.createElement("a");
    link.href = img.dataUrl;
    link.download = img.name || `cove-image-${idx + 1}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="mt-3 flex flex-wrap gap-3">
      {images.map((img, idx) => (
        <div
          key={`${img.name || "gen-img"}-${idx}`}
          className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#171717]"
        >
          <img
            src={img.dataUrl}
            alt={img.name || "Generated image"}
            className="max-h-96 max-w-full rounded-2xl object-contain sm:max-w-md"
          />
          <button
            type="button"
            onClick={() => handleDownloadImage(img, idx)}
            title="Download image"
            aria-label={`Download ${img.name || "generated image"}`}
            className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/75 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black"
          >
            <IconDownload className="h-3.5 w-3.5" />
            <span>Download</span>
          </button>
        </div>
      ))}
    </div>
  );
}

function GeneratedPdfs({ pdfs }) {
  const [downloadingIdx, setDownloadingIdx] = useState(null);

  if (!pdfs?.length) return null;

  const handleDownload = async (pdf, idx) => {
    if (downloadingIdx !== null) return;
    setDownloadingIdx(idx);
    try {
      await chatService.downloadPdf(pdf);
    } catch {
      // handled silently or via retry
    } finally {
      setDownloadingIdx(null);
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-2">
      {pdfs.map((pdf, idx) => {
        const isBusy = downloadingIdx === idx;
        return (
          <div
            key={`${pdf.fileName}-${idx}`}
            className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#171717] px-4 py-3"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <IconPdf className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white/90">
                  {pdf.title || "Cove Document"}
                </p>
                <p className="truncate text-xs text-white/45">
                  {pdf.fileName || "cove-document.pdf"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDownload(pdf, idx)}
              disabled={isBusy}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <IconDownload className="h-3.5 w-3.5" />
              <span>{isBusy ? "Preparing…" : "Download PDF"}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

function MessageActions({ content, canRegenerate, onRegenerate }) {
  const [copied, setCopied] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleExportPdf = async () => {
    if (!content || exportingPdf) return;
    setExportingPdf(true);
    try {
      const firstHeading = /^#\s+(.+)$/m.exec(content)?.[1]?.trim();
      await chatService.downloadPdf({
        title: firstHeading || "Cove Response",
        content,
      });
    } catch {
      // download failed
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="mt-2 flex items-center gap-1.5 text-xs text-white/45">
      <button
        type="button"
        onClick={handleCopy}
        title="Copy response"
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-white/8 hover:text-white/85"
      >
        {copied ? (
          <>
            <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5">
              <path
                d="M5 13l4 4L19 7"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Copied</span>
          </>
        ) : (
          <>
            <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5">
              <rect
                x="9"
                y="9"
                width="11"
                height="11"
                rx="2"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
                stroke="currentColor"
                strokeWidth="1.6"
              />
            </svg>
            <span>Copy</span>
          </>
        )}
      </button>

      {canRegenerate && onRegenerate && (
        <button
          type="button"
          onClick={onRegenerate}
          title="Regenerate response"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-white/8 hover:text-white/85"
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5">
            <path
              d="M3 12a9 9 0 0 1 15.36-6.36L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.36 6.36L3 16M3 21v-5h5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Regenerate</span>
        </button>
      )}

      {content && (
        <button
          type="button"
          onClick={handleExportPdf}
          disabled={exportingPdf}
          title="Export response as PDF"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-white/8 hover:text-white/85 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <IconPdf className="h-3.5 w-3.5" />
          <span>{exportingPdf ? "Exporting…" : "PDF"}</span>
        </button>
      )}
    </div>
  );
}

export default function MessageContent({
  message,
  canRegenerate = false,
  onRegenerate,
}) {
  if (message.author === "ai") {
    return (
      <div>
        <div className={markdownClassName}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[[rehypeHighlight, { detect: true }]]}
            components={markdownComponents}
          >
            {message.content}
          </ReactMarkdown>
        </div>
        <GeneratedImages images={message.images} />
        <GeneratedPdfs pdfs={message.pdfs} />
        {!message.isStreaming && (
          <>
            <SourceCitations sources={message.sources} />
            {message.content && (
              <MessageActions
                content={message.content}
                canRegenerate={canRegenerate}
                onRegenerate={onRegenerate}
              />
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {message.images?.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {message.images.map((img, idx) => (
            <img
              key={`${img.name || "img"}-${idx}`}
              src={img.dataUrl}
              alt={img.name || "Uploaded attachment"}
              className="max-h-56 max-w-60 rounded-xl border border-white/10 object-cover"
            />
          ))}
        </div>
      )}
      {message.content && (
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-[#F3F4F6]">
          {message.content}
        </p>
      )}
    </div>
  );
}
