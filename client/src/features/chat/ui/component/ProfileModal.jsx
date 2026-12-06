import { useEffect, useRef, useState } from "react";
import { authService } from "@/features/auth/service/authService";
import CoveLogo from "@/shared/ui/icons/CoveLogo";
import IconChevron from "@/shared/ui/icons/IconChevron";
import IconUser from "@/shared/ui/icons/IconUser";
import { getInitials, parseError } from "@/shared/utils/utils";
import ConfirmDialog from "./ConfirmDialog";

function formatUserAgent(ua = "") {
  if (!ua || ua === "unknown") return "Unknown device";
  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = "Safari";

  let os = "";
  if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad/i.test(ua)) os = "iOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return os ? `${browser} on ${os}` : browser;
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function ProfileModal({
  isOpen,
  onClose,
  fallbackUser,
  onLogoutAll,
}) {
  const [activeTab, setActiveTab] = useState("account");
  const [profile, setProfile] = useState(null);
  const [tokenUsage, setTokenUsage] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [facts, setFacts] = useState([]);
  const [newFact, setNewFact] = useState("");
  const [newCategory, setNewCategory] = useState("general");
  const [savingFact, setSavingFact] = useState(false);
  const [clearingFacts, setClearingFacts] = useState(false);
  const [deletingFactId, setDeletingFactId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [revokingId, setRevokingId] = useState(null);
  const [loggingOutAll, setLoggingOutAll] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const categoryMenuRef = useRef(null);

  const MEMORY_CATEGORIES = [
    { value: "general", label: "General" },
    { value: "identity", label: "Identity" },
    { value: "preference", label: "Preference" },
    { value: "goal", label: "Goal" },
    { value: "context", label: "Context" },
  ];

  useEffect(() => {
    if (!categoryOpen) return;
    const handleOutside = (e) => {
      if (categoryMenuRef.current && !categoryMenuRef.current.contains(e.target)) {
        setCategoryOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [categoryOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const loadProfileAndMemory = async () => {
      setLoading(true);
      setError("");
      try {
        const [profileRes, memoryRes] = await Promise.all([
          authService.getProfile(),
          authService.getMemoryFacts(),
        ]);
        if (!active) return;
        setProfile(profileRes.data.user);
        setTokenUsage(profileRes.data.tokenUsage || null);
        setSessions(profileRes.data.sessions || []);
        setFacts(memoryRes.data.facts || []);
      } catch (err) {
        if (!active) return;
        setError(parseError(err));
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProfileAndMemory();
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key !== "Escape" || confirmAction) return;
      if (categoryOpen) {
        setCategoryOpen(false);
        return;
      }
      onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose, confirmAction, categoryOpen]);

  if (!isOpen) return null;

  const displayUser = profile || fallbackUser;

  const handleRevoke = async (sessionId) => {
    setRevokingId(sessionId);
    setError("");
    try {
      await authService.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (err) {
      setError(parseError(err));
    } finally {
      setRevokingId(null);
    }
  };

  const handleLogoutAllClick = async () => {
    setLoggingOutAll(true);
    try {
      await onLogoutAll();
      setConfirmAction(null);
      onClose();
    } finally {
      setLoggingOutAll(false);
    }
  };

  const handleAddFact = async (e) => {
    e.preventDefault();
    const content = newFact.trim();
    if (!content || savingFact) return;

    setSavingFact(true);
    setError("");
    try {
      const { data } = await authService.addMemoryFact({
        content,
        category: newCategory,
      });
      if (data.added && data.fact) {
        setFacts((prev) => [...prev, data.fact]);
      }
      setNewFact("");
    } catch (err) {
      setError(parseError(err));
    } finally {
      setSavingFact(false);
    }
  };

  const handleDeleteFact = async (factId) => {
    setDeletingFactId(factId);
    setError("");
    try {
      await authService.deleteMemoryFact(factId);
      setFacts((prev) => prev.filter((f) => f.id !== factId));
    } catch (err) {
      setError(parseError(err));
    } finally {
      setDeletingFactId(null);
    }
  };

  const handleClearFacts = async () => {
    if (!facts.length || clearingFacts) return;
    setClearingFacts(true);
    setError("");
    try {
      await authService.clearMemoryFacts();
      setFacts([]);
      setConfirmAction(null);
    } catch (err) {
      setError(parseError(err));
    } finally {
      setClearingFacts(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      className="fixed inset-0 z-50 flex h-screen w-full bg-[#0D0D0D] text-[#ECECEC]"
    >
      {/* Left Settings Sidebar (matches ChatSidebar) */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/8 bg-[#171717] md:flex">
        <div className="flex items-center justify-between px-3 pt-3 pb-2">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold tracking-tight text-white transition-colors hover:bg-[#212121]"
          >
            <CoveLogo className="h-5 w-5 text-white" />
            <span>Cove</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to chat"
            className="rounded-lg px-2 py-1 text-xs text-white/60 transition-colors hover:bg-[#212121] hover:text-white"
          >
            ← Back
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-2 py-3">
          <p className="px-3 pb-1.5 text-xs font-medium text-white/40">
            Settings
          </p>
          <button
            type="button"
            onClick={() => setActiveTab("account")}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
              activeTab === "account"
                ? "bg-[#262626] font-medium text-white"
                : "text-white/75 hover:bg-[#212121] hover:text-white"
            }`}
          >
            <IconUser className="h-4 w-4 shrink-0 text-white/75" />
            <span>Account & Sessions</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("memory")}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
              activeTab === "memory"
                ? "bg-[#262626] font-medium text-white"
                : "text-white/75 hover:bg-[#212121] hover:text-white"
            }`}
          >
            <span>Saved Memories</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/70">
              {facts.length}
            </span>
          </button>
        </nav>

        <div className="border-t border-white/8 p-3">
          <div className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#2F2F2F] text-xs font-semibold text-white">
              {displayUser?.avatar ? (
                <img
                  src={displayUser.avatar}
                  alt={displayUser?.name || "Avatar"}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                getInitials(displayUser?.name)
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[#ECECEC]">
                {displayUser?.name || "User"}
              </p>
              <p className="truncate text-xs text-white/45">
                {displayUser?.email}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area (matches Chat.jsx main panel) */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#0D0D0D]">
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/6 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to chat"
              className="rounded-lg px-2 py-1 text-xs text-white/70 transition-colors hover:bg-[#212121] hover:text-white md:hidden"
            >
              ← Back
            </button>
            <h2
              id="profile-modal-title"
              className="text-sm font-medium text-white/90"
            >
              {activeTab === "account"
                ? "Account & Sessions"
                : `Saved Memories (${facts.length})`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="rounded-lg border border-white/10 bg-[#171717] px-3 py-1.5 text-xs font-medium text-white/80 transition-colors hover:bg-[#212121] hover:text-white"
          >
            Done
          </button>
        </header>

        {/* Mobile tabs */}
        <div className="flex gap-1 border-b border-white/8 px-4 pt-2 md:hidden">
          <button
            type="button"
            onClick={() => setActiveTab("account")}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === "account"
                ? "border-white text-white"
                : "border-transparent text-white/50 hover:text-white/80"
            }`}
          >
            Account & Sessions
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("memory")}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === "memory"
                ? "border-white text-white"
                : "border-transparent text-white/50 hover:text-white/80"
            }`}
          >
            Saved Memories ({facts.length})
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                {error}
              </div>
            )}

            {activeTab === "account" ? (
              <>
                {/* Account summary */}
                <div className="flex items-center gap-4 rounded-2xl border border-white/8 bg-[#171717] p-5">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#2F2F2F] text-base font-semibold text-white">
                    {displayUser?.avatar ? (
                      <img
                        src={displayUser.avatar}
                        alt={displayUser?.name || "Avatar"}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(displayUser?.name)
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-base font-semibold text-white">
                        {displayUser?.name || "User"}
                      </p>
                      <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] text-white/70">
                        {displayUser?.authProvider === "google"
                          ? "Google"
                          : "Email & Password"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-sm text-white/55">
                      {displayUser?.email}
                    </p>
                  </div>
                </div>

                {/* Daily token quota */}
                {tokenUsage && (
                  <div className="rounded-2xl border border-white/[0.08] bg-[#171717] p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-medium uppercase tracking-wider text-white/45">
                        Daily token usage
                      </h3>
                      <span className="text-xs font-medium text-white/85">
                        {tokenUsage.used.toLocaleString()} /{" "}
                        {tokenUsage.limit.toLocaleString()} tokens
                      </span>
                    </div>

                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          tokenUsage.remaining === 0
                            ? "bg-red-500"
                            : tokenUsage.used / tokenUsage.limit >= 0.8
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

                    <div className="mt-2 flex items-center justify-between text-xs text-white/45">
                      <span>
                        {tokenUsage.remaining.toLocaleString()} tokens remaining
                        today
                      </span>
                      <span>Resets daily at 00:00 UTC</span>
                    </div>
                  </div>
                )}

                {/* Sessions */}
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-white/45">
                      Active sessions ({sessions.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setConfirmAction("logoutAll")}
                      disabled={loggingOutAll}
                      className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                    >
                      {loggingOutAll
                        ? "Signing out..."
                        : "Log out of all devices"}
                    </button>
                  </div>

                  {loading ? (
                    <p className="py-6 text-center text-sm text-white/45">
                      Loading sessions...
                    </p>
                  ) : sessions.length === 0 ? (
                    <p className="py-4 text-sm text-white/45">
                      No active sessions found.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {sessions.map((session) => (
                        <div
                          key={session.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#171717] px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-medium text-white/90">
                                {formatUserAgent(session.userAgent)}
                              </p>
                              {session.isCurrent && (
                                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white">
                                  This device
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-white/45">
                              IP: {session.ipAddress || "unknown"} · Last active{" "}
                              {formatDate(
                                session.lastUsedAt || session.createdAt,
                              )}
                            </p>
                          </div>

                          {!session.isCurrent && (
                            <button
                              type="button"
                              onClick={() => handleRevoke(session.id)}
                              disabled={revokingId === session.id}
                              className="shrink-0 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
                            >
                              {revokingId === session.id
                                ? "Revoking..."
                                : "Revoke"}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm leading-relaxed text-white/60">
                    Cove remembers these discrete facts across your
                    conversations. You can add or remove individual items
                    anytime.
                  </p>
                  <button
                    type="button"
                    onClick={() => setConfirmAction("clearFacts")}
                    disabled={!facts.length || clearingFacts}
                    className="shrink-0 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-40"
                  >
                    {clearingFacts ? "Clearing..." : "Clear all memories"}
                  </button>
                </div>

                <form
                  onSubmit={handleAddFact}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="text"
                    value={newFact}
                    onChange={(e) => setNewFact(e.target.value)}
                    maxLength={300}
                    placeholder="Add a memory (e.g. Prefer TypeScript examples)"
                    className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#171717] px-3.5 py-2.5 text-sm text-[#ECECEC] placeholder-white/35 outline-none focus:border-white/25"
                  />
                  <div className="flex gap-2">
                    <div ref={categoryMenuRef} className="relative">
                      <button
                        type="button"
                        aria-label="Memory category"
                        aria-haspopup="listbox"
                        aria-expanded={categoryOpen}
                        onClick={() => setCategoryOpen((prev) => !prev)}
                        className="flex h-full items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#171717] py-2.5 pr-3 pl-3.5 text-xs font-medium text-white/90 transition-colors hover:border-white/20 hover:bg-[#1E1E1E] focus:border-white/25 focus:outline-none"
                      >
                        <span>
                          {MEMORY_CATEGORIES.find((c) => c.value === newCategory)
                            ?.label || "General"}
                        </span>
                        <IconChevron
                          className={`h-3.5 w-3.5 text-white/60 transition-transform duration-150 ${
                            categoryOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {categoryOpen && (
                        <div
                          role="listbox"
                          aria-label="Memory category options"
                          className="absolute right-0 bottom-full z-40 mb-1.5 w-36 overflow-hidden rounded-xl border border-white/10 bg-[#262626] p-1 shadow-2xl shadow-black/60 sm:top-full sm:bottom-auto sm:mt-1.5 sm:mb-0"
                        >
                          {MEMORY_CATEGORIES.map((cat) => {
                            const selected = cat.value === newCategory;
                            return (
                              <button
                                key={cat.value}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onClick={() => {
                                  setNewCategory(cat.value);
                                  setCategoryOpen(false);
                                }}
                                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                                  selected
                                    ? "bg-white/15 font-medium text-white"
                                    : "text-white/75 hover:bg-white/10 hover:text-white"
                                }`}
                              >
                                <span>{cat.label}</span>
                                {selected && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={!newFact.trim() || savingFact}
                      className="rounded-xl bg-white px-4 py-2.5 text-xs font-medium text-[#0D0D0D] transition-colors hover:bg-white/90 disabled:opacity-40"
                    >
                      {savingFact ? "Saving..." : "Save"}
                    </button>
                  </div>
                </form>

                {loading ? (
                  <p className="py-6 text-center text-sm text-white/45">
                    Loading memories...
                  </p>
                ) : facts.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-white/45">
                    No memories saved yet. Share preferences or details in chat
                    or add one above.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {facts.map((fact) => (
                      <div
                        key={fact.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-white/8 bg-[#171717] px-4 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="mb-1 inline-block rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] capitalize text-white/60">
                            {fact.category || "general"}
                          </span>
                          <p className="text-sm leading-relaxed text-white/90">
                            {fact.content}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteFact(fact.id)}
                          disabled={deletingFactId === fact.id}
                          aria-label="Delete memory"
                          className="shrink-0 rounded-lg px-2 py-1 text-sm text-white/45 transition-colors hover:bg-red-500/15 hover:text-red-300 disabled:opacity-40"
                        >
                          {deletingFactId === fact.id ? "..." : "×"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmAction === "logoutAll"}
        title="Log out of all devices?"
        description="This will sign out every active session, including this device. You will need to sign in again."
        confirmLabel="Log out all"
        confirmingLabel="Signing out..."
        isBusy={loggingOutAll}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleLogoutAllClick}
      />

      <ConfirmDialog
        isOpen={confirmAction === "clearFacts"}
        title="Clear all saved memories?"
        description={`This will permanently delete all ${facts.length} saved ${facts.length === 1 ? "memory" : "memories"} from your account.`}
        confirmLabel="Clear all"
        confirmingLabel="Clearing..."
        isBusy={clearingFacts}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleClearFacts}
      />
    </div>
  );
}
