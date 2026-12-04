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
import ProfileModal from "../component/ProfileModal";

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

function IconImage({ className = "h-4 w-4" }) {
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
      <circle cx="8.5" cy="9.5" r="1.5" fill="currentColor" />
      <path
        d="m21 16-5-5-6 6-2.5-2.5L3 19"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconGlobe({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function IconSearch({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className}>
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="m20 20-3.5-3.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconTrash({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className}>
      <path
        d="M3 6h18"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10 11v6M14 11v6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconStop({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

function IconMore({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <circle cx="5" cy="12" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="19" cy="12" r="1.75" />
    </svg>
  );
}

const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

const Chat = () => {
  const { user } = useSelector((state) => state.auth);
  const {
    handleLogout,
    handleLogoutAll,
    activeSession,
    activeSessionStatus,
    clearError,
    createSession,
    error,
    listStatus,
    sendMessage,
    stopGeneration,
    regenerateLastResponse,
    renameSession,
    deleteSession,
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
  const [searchQuery, setSearchQuery] = useState("");
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [openSessionMenuId, setOpenSessionMenuId] = useState(null);
  const [deleteTargetSession, setDeleteTargetSession] = useState(null);
  const [deletingSession, setDeletingSession] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [attachedImages, setAttachedImages] = useState([]);
  const [webSearchMode, setWebSearchMode] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [attachmentError, setAttachmentError] = useState("");
  const [uploadingFileName, setUploadingFileName] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const plusMenuRef = useRef(null);
  const sessionMenuRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeMessages]);

  useEffect(() => {
    if (!openSessionMenuId) return;
    const handleOutside = (event) => {
      if (
        sessionMenuRef.current &&
        !sessionMenuRef.current.contains(event.target)
      ) {
        setOpenSessionMenuId(null);
      }
    };
    const handleKey = (event) => {
      if (event.key === "Escape") setOpenSessionMenuId(null);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [openSessionMenuId]);

  useEffect(() => {
    if (!deleteTargetSession) return;
    const handleKey = (event) => {
      if (event.key === "Escape" && !deletingSession) {
        setDeleteTargetSession(null);
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [deleteTargetSession, deletingSession]);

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
    if (
      (!content && attachedImages.length === 0) ||
      sendStatus === "loading" ||
      uploadStatus === "loading"
    ) {
      return;
    }

    const imagesToSend = attachedImages;
    setMessage("");
    setAttachedImages([]);
    setAttachmentError("");
    try {
      await sendMessage(content, {
        images: imagesToSend,
        webSearch: webSearchMode,
      });
    } catch {
      setMessage(content);
      setAttachedImages(imagesToSend);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || uploadStatus === "loading") return;

    setAttachmentError("");
    setUploadingFileName(file.name);
    try {
      await uploadDocument(file);
    } catch {
      // error is displayed in error banner via Redux state
    } finally {
      setUploadingFileName("");
    }
  };

  const addImageFiles = async (files) => {
    if (!files?.length) return;
    setAttachmentError("");

    const remaining = MAX_IMAGES - attachedImages.length;
    if (remaining <= 0) {
      setAttachmentError(`You can attach up to ${MAX_IMAGES} images per message.`);
      return;
    }

    const picked = files.slice(0, remaining);
    const nextImages = [];

    for (const file of picked) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        setAttachmentError("Only PNG, JPEG, WEBP, and GIF images are supported.");
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setAttachmentError(`${file.name} exceeds the 5 MB image limit.`);
        continue;
      }
      const dataUrl = await readFileAsDataUrl(file);
      nextImages.push({
        dataUrl,
        mimeType: file.type,
        name: file.name || "pasted-image.png",
      });
    }

    if (nextImages.length > 0) {
      setAttachedImages((prev) => [...prev, ...nextImages].slice(0, MAX_IMAGES));
    }
  };

  const handleImageChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    await addImageFiles(files);
  };

  const handlePaste = async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (imageFiles.length > 0) {
      e.preventDefault();
      await addImageFiles(imageFiles);
    }
  };

  const sortedSessions = useMemo(
    () =>
      [...sessions].sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
      ),
    [sessions],
  );

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedSessions;
    return sortedSessions.filter((session) =>
      (session.title || "").toLowerCase().includes(q),
    );
  }, [sortedSessions, searchQuery]);

  const handleStartRename = (session, e) => {
    e.stopPropagation();
    setOpenSessionMenuId(null);
    setEditingSessionId(session.id);
    setEditingTitle(session.title || "");
  };

  const handleSaveRename = async (session) => {
    const nextTitle = editingTitle.trim();
    setEditingSessionId(null);
    if (!nextTitle || nextTitle === session.title || session.isLocal) return;
    try {
      await renameSession(session.id, nextTitle);
    } catch {
      // error shown via Redux error banner
    }
  };

  const handleRequestDeleteSession = (session, e) => {
    e.stopPropagation();
    setOpenSessionMenuId(null);
    setDeleteTargetSession(session);
  };

  const handleConfirmDeleteSession = async () => {
    if (!deleteTargetSession || deletingSession) return;
    const target = deleteTargetSession;
    setDeletingSession(true);
    if (editingSessionId === target.id) {
      setEditingSessionId(null);
    }
    try {
      await deleteSession(target);
      setDeleteTargetSession(null);
    } catch {
      setDeleteTargetSession(null);
    } finally {
      setDeletingSession(false);
    }
  };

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

        {/* New chat + search */}
        <div className="space-y-2 px-2 py-2">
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

          <div className="relative">
            <IconSearch className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats"
              aria-label="Search conversations"
              className="w-full rounded-lg border border-white/[0.06] bg-[#212121]/70 py-1.5 pr-7 pl-8 text-xs text-[#ECECEC] placeholder-white/35 outline-none transition-colors focus:border-white/20 focus:bg-[#212121]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-xs text-white/40 hover:text-white"
              >
                ×
              </button>
            )}
          </div>
        </div>

        {/* Conversations */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
          <p className="px-3 pt-2 pb-1.5 text-xs font-medium text-white/40">
            Recents
          </p>
          {listStatus === "loading" && (
            <p className="px-3 py-1.5 text-[13px] text-white/45">
              Loading conversations...
            </p>
          )}
          {filteredSessions.map((session) => {
            const isActive = session.id === activeSession?.id;
            const isEditing = editingSessionId === session.id;
            const isMenuOpen = openSessionMenuId === session.id;

            return (
              <div
                key={session.id}
                onClick={() => {
                  if (!isEditing) {
                    setActive(session.id);
                    setMobileSidebarOpen(false);
                  }
                }}
                className={`group relative flex w-full cursor-pointer items-center justify-between gap-1.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  isActive || isMenuOpen
                    ? "bg-[#262626] font-medium text-white"
                    : "text-white/75 hover:bg-[#212121] hover:text-white"
                }`}
              >
                {isEditing ? (
                  <input
                    type="text"
                    autoFocus
                    value={editingTitle}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setEditingTitle(e.target.value)}
                    onBlur={() => handleSaveRename(session)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSaveRename(session);
                      } else if (e.key === "Escape") {
                        setEditingSessionId(null);
                      }
                    }}
                    className="min-w-0 flex-1 rounded bg-[#141414] px-1.5 py-0.5 text-sm text-white outline-none ring-1 ring-white/25"
                  />
                ) : (
                  <span className="min-w-0 flex-1 truncate">
                    {session.title}
                  </span>
                )}

                {!isEditing && (
                  <div
                    ref={isMenuOpen ? sessionMenuRef : null}
                    className={`relative shrink-0 transition-opacity ${
                      isActive || isMenuOpen
                        ? "opacity-100"
                        : "opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenSessionMenuId((prev) =>
                          prev === session.id ? null : session.id,
                        );
                      }}
                      title="Chat options"
                      aria-label={`Options for ${session.title}`}
                      aria-expanded={isMenuOpen}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-white/55 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <IconMore className="h-4 w-4" />
                    </button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-full right-0 z-40 mt-1 w-36 overflow-hidden rounded-xl border border-white/10 bg-[#262626] p-1 shadow-xl shadow-black/60"
                      >
                        {!session.isLocal && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={(e) => handleStartRename(session, e)}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-normal text-[#ECECEC] transition-colors hover:bg-white/10"
                          >
                            <IconCompose className="h-3.5 w-3.5 text-white/70" />
                            <span>Rename</span>
                          </button>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={(e) =>
                            handleRequestDeleteSession(session, e)
                          }
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-normal text-red-400 transition-colors hover:bg-red-500/15 hover:text-red-300"
                        >
                          <IconTrash className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {listStatus !== "loading" && !filteredSessions.length && (
            <p className="px-3 py-1.5 text-[13px] text-white/40">
              {searchQuery ? "No matching chats" : "No chats yet"}
            </p>
          )}
        </nav>

        {/* User menu */}
        <div className="relative border-t border-white/[0.08] p-2">
          {menuOpen && (
            <div className="absolute right-2 bottom-full left-2 mb-2 overflow-hidden rounded-xl border border-white/10 bg-[#262626] p-1 shadow-xl shadow-black/50">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setProfileOpen(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/85 transition-colors hover:bg-white/10"
              >
                <IconUser className="h-4 w-4" />
                Profile & Sessions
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
              {activeSession.messages?.map((msg, idx) => {
                const isLastMessage = idx === activeSession.messages.length - 1;
                const canRegenerate =
                  isLastMessage &&
                  msg.author === "ai" &&
                  sendStatus !== "loading" &&
                  !activeSession.isLocal;

                return (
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
                          <MessageContent
                            message={msg}
                            canRegenerate={canRegenerate}
                            onRegenerate={() =>
                              regenerateLastResponse({
                                webSearch: webSearchMode,
                              })
                            }
                          />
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
                );
              })}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Error banner */}
        {(error || attachmentError) && (
          <div className="px-4 pb-2">
            <div
              role="alert"
              className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-xl
                border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300"
            >
              <span>{attachmentError || error}</span>
              <button
                type="button"
                onClick={() => {
                  setAttachmentError("");
                  clearError();
                }}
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
          {(attachedDocuments.length > 0 ||
            attachedImages.length > 0 ||
            webSearchMode ||
            uploadStatus === "loading") && (
            <div className="mx-auto mb-2 flex max-w-3xl flex-wrap items-center gap-2">
              {webSearchMode && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#3B82F6]/40 bg-[#153B62]/60 px-3 py-1 text-xs font-medium text-[#93C5FD]">
                  <IconGlobe className="h-3.5 w-3.5" />
                  <span>Web search</span>
                  <button
                    type="button"
                    onClick={() => setWebSearchMode(false)}
                    aria-label="Disable web search"
                    className="ml-0.5 rounded-full px-1 text-[#93C5FD]/80 transition-colors hover:bg-white/10 hover:text-white"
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
                    onClick={() =>
                      setAttachedImages((prev) =>
                        prev.filter((_, i) => i !== idx),
                      )
                    }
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

          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            onChange={handleImageChange}
            className="hidden"
          />

          <form
            onSubmit={handleSubmit}
            className="relative mx-auto flex max-w-3xl items-end gap-2 rounded-[26px]
              border border-white/[0.1] bg-[#212121] px-3 py-2.5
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

                  <div className="my-1 border-t border-white/[0.08]" />

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={webSearchMode}
                    onClick={() => {
                      setWebSearchMode((prev) => !prev);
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
                      <span className="text-xs font-medium text-[#60A5FA]">
                        On
                      </span>
                    )}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setPlusMenuOpen((prev) => !prev)}
                disabled={uploadStatus === "loading" || sendStatus === "loading"}
                title="Add files, images, or web search"
                aria-label="Open attachment and tool menu"
                aria-expanded={plusMenuOpen}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full
                  transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    plusMenuOpen || webSearchMode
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
              onChange={(e) => setMessage(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              rows={1}
              placeholder={
                webSearchMode
                  ? "Search the web..."
                  : attachedDocuments.length > 0
                    ? "Ask anything about your attached files"
                    : attachedImages.length > 0
                      ? "Ask about the attached image(s)"
                      : "Ask anything"
              }
              disabled={sendStatus === "loading"}
              className="max-h-48 flex-1 resize-none bg-transparent py-1 text-[15px]
                text-[#ECECEC] placeholder-white/40 outline-none
                disabled:cursor-not-allowed disabled:opacity-50"
            />

            {sendStatus === "loading" ? (
              <button
                type="button"
                onClick={stopGeneration}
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
                  (!message.trim() && attachedImages.length === 0) ||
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
      </div>

      <ProfileModal
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        fallbackUser={user}
        onLogoutAll={handleLogoutAll}
      />

      {deleteTargetSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => !deletingSession && setDeleteTargetSession(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-chat-title"
            aria-describedby="delete-chat-desc"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#171717] p-5 text-[#ECECEC] shadow-2xl"
          >
            <h2
              id="delete-chat-title"
              className="text-base font-semibold text-white"
            >
              Delete chat?
            </h2>
            <p
              id="delete-chat-desc"
              className="mt-2 text-sm leading-relaxed text-white/65"
            >
              This will permanently delete{" "}
              <span className="font-medium text-white">
                {deleteTargetSession.title}
              </span>{" "}
              along with its messages and uploaded files.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingSession}
                onClick={() => setDeleteTargetSession(null)}
                className="rounded-lg border border-white/10 bg-[#212121] px-3.5 py-2 text-xs font-medium text-white/85 transition-colors hover:bg-white/10 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingSession}
                onClick={handleConfirmDeleteSession}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-red-500 disabled:opacity-50"
              >
                {deletingSession ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Chat;
