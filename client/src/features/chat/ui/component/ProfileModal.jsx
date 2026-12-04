import { useEffect, useState } from "react";
import { authService } from "@/features/auth/service/authService";
import { getInitials, parseError } from "@/shared/utils/utils";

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
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      active = false;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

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
    } catch (err) {
      setError(parseError(err));
    } finally {
      setClearingFacts(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#171717] text-[#ECECEC] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <h2 id="profile-modal-title" className="text-base font-semibold">
            Profile & Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="rounded-lg px-2 py-1 text-sm text-white/55 transition-colors hover:bg-white/10 hover:text-white"
          >
            ×
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-white/[0.08] px-5 pt-2">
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

        <div className="max-h-[65vh] space-y-5 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          {activeTab === "account" ? (
            <>
              {/* Account summary */}
              <div className="flex items-center gap-3.5 rounded-xl border border-white/[0.08] bg-[#212121] p-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#2F2F2F] text-sm font-semibold text-white">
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
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-white">
                      {displayUser?.name || "User"}
                    </p>
                    <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] text-white/70">
                      {displayUser?.authProvider === "google"
                        ? "Google"
                        : "Email & Password"}
                    </span>
                  </div>
                  <p className="truncate text-xs text-white/55">
                    {displayUser?.email}
                  </p>
                </div>
              </div>

              {/* Sessions */}
              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-xs font-medium uppercase tracking-wider text-white/45">
                    Active sessions ({sessions.length})
                  </h3>
                </div>

                {loading ? (
                  <p className="py-4 text-center text-sm text-white/45">
                    Loading sessions...
                  </p>
                ) : sessions.length === 0 ? (
                  <p className="py-3 text-sm text-white/45">
                    No active sessions found.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sessions.map((session) => (
                      <div
                        key={session.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#212121] px-3.5 py-2.5"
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
                          <p className="truncate text-xs text-white/45">
                            IP: {session.ipAddress || "unknown"} · Last active{" "}
                            {formatDate(session.lastUsedAt || session.createdAt)}
                          </p>
                        </div>

                        {!session.isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleRevoke(session.id)}
                            disabled={revokingId === session.id}
                            className="shrink-0 rounded-lg border border-white/10 px-2.5 py-1 text-xs text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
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
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-white/55">
                Cove remembers these discrete facts across your conversations.
                You can add or remove individual items anytime.
              </p>

              <form onSubmit={handleAddFact} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newFact}
                  onChange={(e) => setNewFact(e.target.value)}
                  maxLength={300}
                  placeholder="Add a memory (e.g. Prefer TypeScript examples)"
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#212121] px-3 py-2 text-xs text-[#ECECEC] placeholder-white/35 outline-none focus:border-white/25"
                />
                <div className="flex gap-2">
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    aria-label="Memory category"
                    className="rounded-xl border border-white/10 bg-[#212121] px-2.5 py-2 text-xs text-white/85 outline-none"
                  >
                    <option value="general">General</option>
                    <option value="identity">Identity</option>
                    <option value="preference">Preference</option>
                    <option value="goal">Goal</option>
                    <option value="context">Context</option>
                  </select>
                  <button
                    type="submit"
                    disabled={!newFact.trim() || savingFact}
                    className="rounded-xl bg-white px-3 py-2 text-xs font-medium text-[#0D0D0D] transition-colors hover:bg-white/90 disabled:opacity-40"
                  >
                    {savingFact ? "Saving..." : "Save"}
                  </button>
                </div>
              </form>

              {loading ? (
                <p className="py-4 text-center text-sm text-white/45">
                  Loading memories...
                </p>
              ) : facts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-white/45">
                  No memories saved yet. Share preferences or details in chat or add one above.
                </div>
              ) : (
                <div className="space-y-2">
                  {facts.map((fact) => (
                    <div
                      key={fact.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#212121] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="mb-1 inline-block rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] capitalize text-white/60">
                          {fact.category || "general"}
                        </span>
                        <p className="text-xs leading-relaxed text-white/90">
                          {fact.content}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteFact(fact.id)}
                        disabled={deletingFactId === fact.id}
                        aria-label="Delete memory"
                        className="shrink-0 rounded-lg px-2 py-1 text-xs text-white/45 transition-colors hover:bg-red-500/15 hover:text-red-300 disabled:opacity-40"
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

        <div className="flex items-center justify-between border-t border-white/[0.08] px-5 py-3.5">
          {activeTab === "account" ? (
            <button
              type="button"
              onClick={handleLogoutAllClick}
              disabled={loggingOutAll}
              className="rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
            >
              {loggingOutAll ? "Signing out..." : "Log out of all devices"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClearFacts}
              disabled={!facts.length || clearingFacts}
              className="rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-40"
            >
              {clearingFacts ? "Clearing..." : "Clear all memories"}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/15"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
