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
  const [profile, setProfile] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [revokingId, setRevokingId] = useState(null);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const loadProfile = async () => {
      setLoading(true);
      setError("");
      try {
        const { data } = await authService.getProfile();
        if (!active) return;
        setProfile(data.user);
        setSessions(data.sessions || []);
      } catch (err) {
        if (!active) return;
        setError(parseError(err));
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProfile();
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
            Profile & Active Sessions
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

        <div className="max-h-[75vh] space-y-5 overflow-y-auto p-5">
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

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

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
                        {revokingId === session.id ? "Revoking..." : "Revoke"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.08] px-5 py-3.5">
          <button
            type="button"
            onClick={handleLogoutAllClick}
            disabled={loggingOutAll}
            className="rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
          >
            {loggingOutAll ? "Signing out..." : "Log out of all devices"}
          </button>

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
