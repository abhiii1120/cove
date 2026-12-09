import { useEffect, useRef, useState } from "react";
import {
  IconArrowUp,
  IconFile,
  IconGlobe,
  IconImage,
  IconPdf,
  IconPlusSmall,
  IconSparkles,
  IconStop,
} from "./ChatIcons";

export default function ChatComposer({
  message,
  onMessageChange,
  onSubmit,
  onStopGeneration,
  onPaste,
  onFileChange,
  onImageChange,
  onRemoveImage,
  onRemoveDocument,
  attachedImages,
  attachedDocuments,
  webSearchMode,
  onToggleWebSearch,
  onDisableWebSearch,
  imageGenMode,
  onToggleImageGen,
  onDisableImageGen,
  pdfGenMode,
  onTogglePdfGen,
  onDisablePdfGen,
  sendStatus,
  uploadStatus,
  uploadingFileName,
}) {
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const plusMenuRef = useRef(null);

  useEffect(() => {
    if (!plusMenuOpen) return;
    const handleOutside = (event) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(event.target)) {
        setPlusMenuOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === "Escape") setPlusMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [plusMenuOpen]);

  const hasChips =
    attachedDocuments.length > 0 ||
    attachedImages.length > 0 ||
    webSearchMode ||
    imageGenMode ||
    pdfGenMode ||
    uploadStatus === "loading";

  const placeholder = imageGenMode
    ? attachedImages.length > 0
      ? "Describe how to edit the attached image(s)..."
      : "Describe an image to generate..."
    : pdfGenMode
      ? "Describe the PDF to create (or say 'make a pdf of it')..."
      : webSearchMode
        ? "Search the web..."
        : attachedDocuments.length > 0
          ? "Ask anything about your attached files"
          : attachedImages.length > 0
            ? "Ask about the attached image(s)"
            : "Ask anything";

  return (
    <div className="px-4 pt-1 pb-3">
      {hasChips && (
        <div className="mx-auto mb-2 flex max-w-3xl flex-wrap items-center gap-2">
          {webSearchMode && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#3B82F6]/40 bg-[#153B62]/60 px-3 py-1 text-xs font-medium text-[#93C5FD]">
              <IconGlobe className="h-3.5 w-3.5" />
              <span>Web search</span>
              <button
                type="button"
                onClick={onDisableWebSearch}
                aria-label="Disable web search"
                className="ml-0.5 rounded-full px-1 text-[#93C5FD]/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                ×
              </button>
            </div>
          )}

          {imageGenMode && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/40 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200">
              <IconSparkles className="h-3.5 w-3.5" />
              <span>
                {attachedImages.length > 0 ? "Edit image" : "Create image"}
              </span>
              <button
                type="button"
                onClick={onDisableImageGen}
                aria-label="Disable image generation"
                className="ml-0.5 rounded-full px-1 text-violet-200/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                ×
              </button>
            </div>
          )}

          {pdfGenMode && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200">
              <IconPdf className="h-3.5 w-3.5" />
              <span>Create PDF</span>
              <button
                type="button"
                onClick={onDisablePdfGen}
                aria-label="Disable PDF generation"
                className="ml-0.5 rounded-full px-1 text-emerald-200/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                ×
              </button>
            </div>
          )}

          {attachedImages.map((img, idx) => (
            <div
              key={`${img.name}-${idx}`}
              className="group relative h-14 w-14 overflow-hidden rounded-xl border border-white/15 bg-[#1B1B1B]"
            >
              <img
                src={img.dataUrl}
                alt={img.name || "Attached image"}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => onRemoveImage(idx)}
                aria-label={`Remove ${img.name || "image"}`}
                className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-xs text-white transition-colors hover:bg-black"
              >
                ×
              </button>
            </div>
          ))}

          {attachedDocuments.map((doc) => (
            <div
              key={doc.id}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#1B1B1B] px-3 py-1.5 text-xs text-white/85"
            >
              <IconFile className="h-3.5 w-3.5 shrink-0 text-white/60" />
              <span className="max-w-44 truncate font-medium">
                {doc.fileName}
              </span>
              <span className="text-white/40">
                {doc.pageCount
                  ? `${doc.pageCount}p`
                  : `${doc.chunkCount} chunks`}
              </span>
              <button
                type="button"
                onClick={() => onRemoveDocument(doc.id)}
                aria-label={`Remove ${doc.fileName}`}
                className="rounded p-0.5 text-white/45 transition-colors hover:bg-white/10 hover:text-white"
              >
                ×
              </button>
            </div>
          ))}

          {uploadStatus === "loading" && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#1B1B1B] px-3 py-1.5 text-xs text-white/70">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/25 border-t-white" />
              <span>Indexing {uploadingFileName || "document"}…</span>
            </div>
          )}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.md,.markdown,.csv,.json,.js,.ts,.jsx,.tsx,.py,.html,.css,.yaml,.yml,.sql,.log"
        onChange={onFileChange}
        className="hidden"
      />

      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        onChange={onImageChange}
        className="hidden"
      />

      <form
        onSubmit={onSubmit}
        className="relative mx-auto flex max-w-3xl items-end gap-2 rounded-[26px]
          border border-white/10 bg-[#212121] px-3 py-2.5
          shadow-lg shadow-black/30 focus-within:border-white/20"
      >
        <div ref={plusMenuRef} className="relative">
          {plusMenuOpen && (
            <div
              role="menu"
              className="absolute bottom-full left-0 z-30 mb-3 w-52 overflow-hidden rounded-2xl border border-white/10 bg-[#262626] p-1.5 shadow-2xl shadow-black/60"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setPlusMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[#ECECEC] transition-colors hover:bg-white/10"
              >
                <IconFile className="h-4 w-4 text-white/75" />
                <span>Add files</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setPlusMenuOpen(false);
                  imageInputRef.current?.click();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[#ECECEC] transition-colors hover:bg-white/10"
              >
                <IconImage className="h-4 w-4 text-white/75" />
                <span>Add images</span>
              </button>

              <div className="my-1 border-t border-white/8" />

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={webSearchMode}
                onClick={() => {
                  onToggleWebSearch();
                  setPlusMenuOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-[#ECECEC] transition-colors hover:bg-white/10"
              >
                <span className="flex items-center gap-2.5">
                  <IconGlobe
                    className={`h-4 w-4 ${webSearchMode ? "text-[#60A5FA]" : "text-white/75"}`}
                  />
                  <span>Web search</span>
                </span>
                {webSearchMode && (
                  <span className="text-xs font-medium text-[#60A5FA]">On</span>
                )}
              </button>

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={imageGenMode}
                onClick={() => {
                  onToggleImageGen();
                  setPlusMenuOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-[#ECECEC] transition-colors hover:bg-white/10"
              >
                <span className="flex items-center gap-2.5">
                  <IconSparkles
                    className={`h-4 w-4 ${imageGenMode ? "text-violet-400" : "text-white/75"}`}
                  />
                  <span>Create image</span>
                </span>
                {imageGenMode && (
                  <span className="text-xs font-medium text-violet-400">On</span>
                )}
              </button>

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={pdfGenMode}
                onClick={() => {
                  onTogglePdfGen();
                  setPlusMenuOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-[#ECECEC] transition-colors hover:bg-white/10"
              >
                <span className="flex items-center gap-2.5">
                  <IconPdf
                    className={`h-4 w-4 ${pdfGenMode ? "text-emerald-400" : "text-white/75"}`}
                  />
                  <span>Create PDF</span>
                </span>
                {pdfGenMode && (
                  <span className="text-xs font-medium text-emerald-400">On</span>
                )}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setPlusMenuOpen((prev) => !prev)}
            disabled={uploadStatus === "loading" || sendStatus === "loading"}
            title="Add files, images, web search, create image, or PDF"
            aria-label="Open attachment and tool menu"
            aria-expanded={plusMenuOpen}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full
              transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                plusMenuOpen || webSearchMode || imageGenMode || pdfGenMode
                  ? "bg-white/15 text-white"
                  : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
          >
            <IconPlusSmall
              className={`h-4.5 w-4.5 transition-transform duration-150 ${
                plusMenuOpen ? "rotate-45" : ""
              }`}
            />
          </button>
        </div>

        <textarea
          value={message}
          onChange={(e) => onMessageChange(e.target.value)}
          onPaste={onPaste}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSubmit(e);
            }
          }}
          rows={1}
          placeholder={placeholder}
          disabled={sendStatus === "loading"}
          className="max-h-48 flex-1 resize-none bg-transparent py-1 text-[15px]
            text-[#ECECEC] placeholder-white/40 outline-none
            disabled:cursor-not-allowed disabled:opacity-50"
        />

        {sendStatus === "loading" ? (
          <button
            type="button"
            onClick={onStopGeneration}
            title="Stop generating"
            aria-label="Stop generating"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full
              bg-white text-[#0D0D0D] transition-colors hover:bg-white/90"
          >
            <IconStop className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={
              (!message.trim() && attachedImages.length === 0 && !pdfGenMode) ||
              uploadStatus === "loading"
            }
            aria-label="Send message"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full
              bg-white text-[#0D0D0D] transition-colors hover:bg-white/90
              disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/30"
          >
            <IconArrowUp className="h-4 w-4" />
          </button>
        )}
      </form>

      <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-white/35">
        Cove can make mistakes. Check important info.
      </p>
    </div>
  );
}
