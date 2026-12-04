import { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import IconUser from "@/shared/ui/icons/IconUser";
import IconLogout from "@/shared/ui/icons/IconLogout";
import IconChevron from "@/shared/ui/icons/IconChevron";
import IconMenu from "@/shared/ui/icons/IconMenu";
import CoveLogo from "@/shared/ui/icons/CoveLogo";
import { getInitials } from "@/shared/utils/utils";
import { useChat } from "../../hooks/useChat";
import MessageContent from "../component/MessageContent";

function IconCompose({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className}>
      <path
        d="M12 20h9M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconSidebar({ className = "h-4.5 w-4.5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className}>
      <rect
        x="3"
        y="4"
        width="18"
        height="16"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path d="M9 4v16" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function IconArrowUp({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className}>
      <path
        d="M12 19V5m0 0-6 6m6-6 6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconPlusSmall({ className = "h-4.5 w-4.5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className}>
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconFile({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className}>
      <path
        d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M14 2v6h6" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

const Chat = () => {
  const { user } = useSelector((state) => state.auth);
  const {
    handleLogout,
    activeSession,
    activeSessionStatus,
    clearError,
    createSession,
    error,
    listStatus,
    sendMessage,
    sendStatus,
    uploadStatus,
    uploadDocument,
    removeDocument,
    sessions,
    setActive,
  } = useChat();

  const activeMessages = activeSession?.messages;
  const attachedDocuments = activeSession?.documents || [];
  const [message, setMessage] = useState("");
  const [uploadingFileName, setUploadingFileName] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeMessages]);

  useEffect(() => {
    document.title = activeSession?.title
      ? `${activeSession.title} — Cove`
      : "Cove";
    return () => {
      document.title = "Cove";
    };
  }, [activeSession?.title]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const content = message.trim();
    if (!content || sendStatus === "loading" || uploadStatus === "loading") return;

    setMessage("");
    try {
      await sendMessage(content);
    } catch {
      setMessage(content);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || uploadStatus === "loading") return;

    setUploadingFileName(file.name);
    try {
      await uploadDocument(file);
    } catch {
      // error is displayed in error banner via Redux state
    } finally {
      setUploadingFileName("");
    }
  };

  const sortedSessions = useMemo(
    () =>
      [...sessions].sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
      ),
    [sessions],
  );

  const showEmptyState =
    !activeSession || activeSession.messages?.length === 0;

  return (
    <div className="flex h-screen w-full bg-[#0D0D0D] text-[#ECECEC]">
      {/* Mobile overlay */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/60 md:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed z-30 flex h-full w-64 shrink-0 flex-col border-r border-white/[0.08] bg-[#171717]
          transition-all duration-200 md:static
          ${mobileSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
          ${desktopSidebarOpen ? "md:w-64" : "md:w-0 md:overflow-hidden md:border-r-0"}`}
      >
        {/* Brand + collapse */}
        <div className="flex items-center justify-between px-3 pt-3 pb-1">
          <button
            type="button"
            onClick={() => createSession("New chat")}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold tracking-tight text-white transition-colors hover:bg-[#212121]"
          >
            <CoveLogo className="h-5 w-5 text-white" />
            <span>Cove</span>
          </button>

          <button
            type="button"
            onClick={() => setDesktopSidebarOpen(false)}
            aria-label="Close sidebar"
            className="hidden rounded-lg p-1.5 text-white/55 transition-colors hover:bg-[#212121] hover:text-white md:flex"
          >
            <IconSidebar className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* New chat */}
        <div className="px-2 py-2">
          <button
            type="button"
            onClick={() => {
              createSession("New chat");
              setMobileSidebarOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#ECECEC] transition-colors hover:bg-[#212121]"
          >
            <IconCompose className="h-4 w-4 text-white/80" />
            <span>New chat</span>
          </button>
        </div>

        {/* Conversations */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
          <p className="px-3 pt-3 pb-1.5 text-xs font-medium text-white/40">
            Recents
          </p>
          {listStatus === "loading" && (
            <p className="px-3 py-1.5 text-[13px] text-white/45">
              Loading conversations...
            </p>
          )}
          {sortedSessions.map((session) => (
            <button
              key={session.id}
              onClick={() => {
                setActive(session.id);
                setMobileSidebarOpen(false);
              }}
              className={`group flex w-full items-center rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                session.id === activeSession?.id
                  ? "bg-[#262626] font-medium text-white"
                  : "text-white/75 hover:bg-[#212121] hover:text-white"
              }`}
            >
              <span className="truncate">{session.title}</span>
            </button>
          ))}
          {listStatus !== "loading" && !sortedSessions.length && (
            <p className="px-3 py-1.5 text-[13px] text-white/40">
              No chats yet
            </p>
          )}
        </nav>

        {/* User menu */}
        <div className="relative border-t border-white/[0.08] p-2">
          {menuOpen && (
            <div className="absolute right-2 bottom-full left-2 mb-2 overflow-hidden rounded-xl border border-white/10 bg-[#262626] p-1 shadow-xl shadow-black/50">
              <button
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/85 transition-colors hover:bg-white/10"
              >
                <IconUser className="h-4 w-4" />
                Profile
              </button>
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/85 transition-colors hover:bg-white/10"
              >
                <IconLogout className="h-4 w-4" />
                Log out
              </button>
            </div>
          )}

          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-[#212121]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#2F2F2F] text-xs font-semibold text-white">
              {user?.avatar && failedAvatarUrl !== user.avatar ? (
                <img
                  src={user.avatar}
                  alt={user?.name || "User avatar"}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedAvatarUrl(user.avatar)}
                  className="h-full w-full object-cover"
                />
              ) : (
                getInitials(user?.name)
              )}
            </span>
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-sm font-medium text-[#ECECEC]">
                {user?.name || "Guest"}
              </span>
              <span className="block truncate text-xs text-white/45">
                {user?.email || "Not signed in"}
              </span>
            </span>
            <IconChevron className="h-4 w-4 shrink-0 text-white/40" />
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#0D0D0D]">
        {/* Header */}
        <header className="flex h-12 shrink-0 items-center gap-2.5 px-4">
          <button
            type="button"
            aria-label="Open sidebar"
            className="rounded-lg p-1.5 text-white/65 transition-colors hover:bg-[#212121] hover:text-white md:hidden"
            onClick={() => setMobileSidebarOpen(true)}
          >
            <IconMenu className="h-5 w-5" />
          </button>

          {!desktopSidebarOpen && (
            <button
              type="button"
              aria-label="Open sidebar"
              onClick={() => setDesktopSidebarOpen(true)}
              className="hidden rounded-lg p-1.5 text-white/65 transition-colors hover:bg-[#212121] hover:text-white md:flex"
            >
              <IconSidebar className="h-4.5 w-4.5" />
            </button>
          )}

          <h1 className="truncate text-sm font-medium text-white/90">
            {activeSession?.title || "Cove"}
          </h1>
        </header>

        {/* Messages */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {activeSessionStatus === "loading" ? (
            <div className="flex h-full items-center justify-center">
              <p className="text-sm text-white/45">Loading messages...</p>
            </div>
          ) : showEmptyState ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-[#171717] text-white">
                <CoveLogo className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-medium tracking-tight text-white/90 sm:text-[28px]">
                What can I help with?
              </h2>
            </div>
          ) : (
            <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pt-4 pb-8">
              {activeSession.messages?.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.author === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {msg.author === "user" ? (
                    <div className="max-w-[78%] rounded-3xl bg-[#153B62] px-4.5 py-2.5 text-[#F3F4F6]">
                      <MessageContent message={msg} />
                    </div>
                  ) : (
                    <div className="w-full">
                      {msg.content ? (
                        <MessageContent message={msg} />
                      ) : (
                        sendStatus === "loading" && (
                          <div
                            role="status"
                            aria-live="polite"
                            className="flex items-center gap-2.5 py-1 text-sm text-white/50"
                          >
                            <span
                              className="h-2 w-2 animate-pulse rounded-full bg-white/70"
                              aria-hidden="true"
                            />
                            <span>Thinking…</span>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              ))}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div className="px-4 pb-2">
            <div
              role="alert"
              className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-xl
                border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={clearError}
                aria-label="Dismiss error"
                className="shrink-0 rounded px-2 py-0.5 text-xs text-red-300/80 transition-colors hover:bg-red-500/20 hover:text-red-200"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Composer */}
        <div className="px-4 pt-1 pb-3">
          {(attachedDocuments.length > 0 || uploadStatus === "loading") && (
            <div className="mx-auto mb-2 flex max-w-3xl flex-wrap items-center gap-2">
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
                    onClick={() => removeDocument(doc.id)}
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
                  <span>
                    Indexing {uploadingFileName || "document"}…
                  </span>
                </div>
              )}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md,.markdown,.csv,.json,.js,.ts,.jsx,.tsx,.py,.html,.css,.yaml,.yml,.sql,.log"
            onChange={handleFileChange}
            className="hidden"
          />

          <form
            onSubmit={handleSubmit}
            className="mx-auto flex max-w-3xl items-end gap-2 rounded-[26px]
              border border-white/[0.1] bg-[#212121] px-3 py-2.5
              shadow-lg shadow-black/30 focus-within:border-white/20"
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadStatus === "loading" || sendStatus === "loading"}
              title="Attach PDF or text file"
              aria-label="Attach PDF or text file"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full
                text-white/70 transition-colors hover:bg-white/10 hover:text-white
                disabled:cursor-not-allowed disabled:opacity-40"
            >
              <IconPlusSmall className="h-4.5 w-4.5" />
            </button>

            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              rows={1}
              placeholder={
                attachedDocuments.length > 0
                  ? "Ask anything about your attached files"
                  : "Ask anything"
              }
              disabled={sendStatus === "loading"}
              className="max-h-48 flex-1 resize-none bg-transparent py-1 text-[15px]
                text-[#ECECEC] placeholder-white/40 outline-none
                disabled:cursor-not-allowed disabled:opacity-50"
            />

            <button
              type="submit"
              disabled={
                !message.trim() ||
                sendStatus === "loading" ||
                uploadStatus === "loading"
              }
              aria-label={
                sendStatus === "loading"
                  ? "Generating response"
                  : "Send message"
              }
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full
                bg-white text-[#0D0D0D] transition-colors hover:bg-white/90
                disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/30"
            >
              {sendStatus === "loading" ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                <IconArrowUp className="h-4 w-4" />
              )}
            </button>
          </form>

          <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-white/35">
            Cove can make mistakes. Check important info.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Chat;
