import { useEffect, useMemo, useRef, useState } from "react";
import CoveLogo from "@/shared/ui/icons/CoveLogo";
import IconChevron from "@/shared/ui/icons/IconChevron";
import IconLogout from "@/shared/ui/icons/IconLogout";
import IconUser from "@/shared/ui/icons/IconUser";
import { getInitials } from "@/shared/utils/utils";
import {
  IconCompose,
  IconMore,
  IconSearch,
  IconSidebar,
  IconTrash,
} from "./ChatIcons";

export default function ChatSidebar({
  user,
  tokenUsage,
  sessions,
  activeSessionId,
  listStatus,
  mobileOpen,
  desktopOpen,
  onCloseMobile,
  onCloseDesktop,
  onNewChat,
  onSelectSession,
  onRenameSession,
  onRequestDeleteSession,
  onOpenProfile,
  onLogout,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [openSessionMenuId, setOpenSessionMenuId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const sessionMenuRef = useRef(null);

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
      await onRenameSession(session.id, nextTitle);
    } catch {
      // error shown via Redux error banner
    }
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/60 md:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed z-30 flex h-full w-64 shrink-0 flex-col border-r border-white/8 bg-[#171717]
          transition-all duration-200 md:static
          ${mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
          ${desktopOpen ? "md:w-64" : "md:w-0 md:overflow-hidden md:border-r-0"}`}
      >
        <div className="flex items-center justify-between px-3 pt-3 pb-1">
          <button
            type="button"
            onClick={onNewChat}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold tracking-tight text-white transition-colors hover:bg-[#212121]"
          >
            <CoveLogo className="h-5 w-5 text-white" />
            <span>Cove</span>
          </button>

          <button
            type="button"
            onClick={onCloseDesktop}
            aria-label="Close sidebar"
            className="hidden rounded-lg p-1.5 text-white/55 transition-colors hover:bg-[#212121] hover:text-white md:flex"
          >
            <IconSidebar className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="space-y-2 px-2 py-2">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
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
              className="w-full rounded-lg border border-white/6 bg-[#212121]/70 py-1.5 pr-7 pl-8 text-xs text-[#ECECEC] placeholder-white/35 outline-none transition-colors focus:border-white/20 focus:bg-[#212121]"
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
            const isActive = session.id === activeSessionId;
            const isEditing = editingSessionId === session.id;
            const isMenuOpen = openSessionMenuId === session.id;

            return (
              <div
                key={session.id}
                onClick={() => {
                  if (!isEditing) {
                    onSelectSession(session.id);
                    onCloseMobile();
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
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenSessionMenuId(null);
                            if (editingSessionId === session.id) {
                              setEditingSessionId(null);
                            }
                            onRequestDeleteSession(session);
                          }}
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

        <div className="relative border-t border-white/8 p-2">
          {menuOpen && (
            <div className="absolute right-2 bottom-full left-2 mb-2 overflow-hidden rounded-xl border border-white/10 bg-[#262626] p-1 shadow-xl shadow-black/50">
              {tokenUsage && (
                <div className="mb-1 border-b border-white/[0.08] px-3 py-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-white/55">Daily tokens</span>
                    <span className="font-medium text-white/90">
                      {tokenUsage.used.toLocaleString()} /{" "}
                      {tokenUsage.limit.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        tokenUsage.remaining === 0
                          ? "bg-red-500"
                          : tokenUsage.used / (tokenUsage.limit || 1) >= 0.8
                            ? "bg-amber-400"
                            : "bg-blue-500"
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (tokenUsage.used / (tokenUsage.limit || 1)) * 100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenProfile();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/85 transition-colors hover:bg-white/10"
              >
                <IconUser className="h-4 w-4" />
                Profile & Sessions
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/85 transition-colors hover:bg-white/10"
              >
                <IconLogout className="h-4 w-4" />
                Log out
              </button>
            </div>
          )}

          <button
            type="button"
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
    </>
  );
}
