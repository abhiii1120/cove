import { Suspense, lazy, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import IconMenu from "@/shared/ui/icons/IconMenu";
import { useChat } from "../../hooks/useChat";
import { useChatAttachments } from "../../hooks/useChatAttachments";
import ChatComposer from "../component/ChatComposer";
import { IconSidebar } from "../component/ChatIcons";
import ChatSidebar from "../component/ChatSidebar";
import ConfirmDialog from "../component/ConfirmDialog";
import MessageList from "../component/MessageList";

const ProfileModal = lazy(() => import("../component/ProfileModal"));

const Chat = () => {
  const { user, tokenUsage } = useSelector((state) => state.auth);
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

  const {
    attachedImages,
    setAttachedImages,
    removeAttachedImage,
    webSearchMode,
    setWebSearchMode,
    imageGenMode,
    setImageGenMode,
    pdfGenMode,
    setPdfGenMode,
    attachmentError,
    clearAttachmentError,
    uploadingFileName,
    handleFileChange,
    handleImageChange,
    handlePaste,
  } = useChatAttachments({ uploadDocument, uploadStatus });

  const [message, setMessage] = useState("");
  const [deleteTargetSession, setDeleteTargetSession] = useState(null);
  const [deletingSession, setDeletingSession] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);

  const attachedDocuments = activeSession?.documents || [];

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
      (!content && attachedImages.length === 0 && !pdfGenMode) ||
      sendStatus === "loading" ||
      uploadStatus === "loading"
    ) {
      return;
    }

    const imagesToSend = attachedImages;
    setMessage("");
    setAttachedImages([]);
    clearAttachmentError();
    try {
      await sendMessage(content, {
        images: imagesToSend,
        webSearch: webSearchMode,
        generateImage: imageGenMode,
        generatePdf: pdfGenMode,
      });
    } catch {
      setMessage(content);
      setAttachedImages(imagesToSend);
    }
  };

  const handleConfirmDeleteSession = async () => {
    if (!deleteTargetSession || deletingSession) return;
    const target = deleteTargetSession;
    setDeletingSession(true);
    try {
      await deleteSession(target);
    } finally {
      setDeleteTargetSession(null);
      setDeletingSession(false);
    }
  };

  return (
    <div className="flex h-screen w-full bg-[#0D0D0D] text-[#ECECEC]">
      <ChatSidebar
        user={user}
        tokenUsage={tokenUsage}
        sessions={sessions}
        activeSessionId={activeSession?.id}
        listStatus={listStatus}
        mobileOpen={mobileSidebarOpen}
        desktopOpen={desktopSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onCloseDesktop={() => setDesktopSidebarOpen(false)}
        onNewChat={() => createSession("New chat")}
        onSelectSession={setActive}
        onRenameSession={renameSession}
        onRequestDeleteSession={setDeleteTargetSession}
        onOpenProfile={() => setProfileOpen(true)}
        onLogout={handleLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col bg-[#0D0D0D]">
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

        <MessageList
          activeSession={activeSession}
          activeSessionStatus={activeSessionStatus}
          sendStatus={sendStatus}
          webSearchMode={webSearchMode}
          onRegenerate={regenerateLastResponse}
        />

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
                  clearAttachmentError();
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

        <ChatComposer
          message={message}
          onMessageChange={setMessage}
          onSubmit={handleSubmit}
          onStopGeneration={stopGeneration}
          onPaste={handlePaste}
          onFileChange={handleFileChange}
          onImageChange={handleImageChange}
          onRemoveImage={removeAttachedImage}
          onRemoveDocument={removeDocument}
          attachedImages={attachedImages}
          attachedDocuments={attachedDocuments}
          webSearchMode={webSearchMode}
          onToggleWebSearch={() => {
            setWebSearchMode((prev) => {
              const next = !prev;
              if (next) setImageGenMode(false);
              return next;
            });
          }}
          onDisableWebSearch={() => setWebSearchMode(false)}
          imageGenMode={imageGenMode}
          onToggleImageGen={() => {
            setImageGenMode((prev) => {
              const next = !prev;
              if (next) {
                setWebSearchMode(false);
                setPdfGenMode(false);
              }
              return next;
            });
          }}
          onDisableImageGen={() => setImageGenMode(false)}
          pdfGenMode={pdfGenMode}
          onTogglePdfGen={() => {
            setPdfGenMode((prev) => {
              const next = !prev;
              if (next) setImageGenMode(false);
              return next;
            });
          }}
          onDisablePdfGen={() => setPdfGenMode(false)}
          sendStatus={sendStatus}
          uploadStatus={uploadStatus}
          uploadingFileName={uploadingFileName}
        />
      </div>

      {profileOpen && (
        <Suspense fallback={null}>
          <ProfileModal
            isOpen={profileOpen}
            onClose={() => setProfileOpen(false)}
            fallbackUser={user}
            onLogoutAll={handleLogoutAll}
          />
        </Suspense>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTargetSession)}
        title="Delete chat?"
        description={
          deleteTargetSession ? (
            <>
              This will permanently delete{" "}
              <span className="font-medium text-white">
                {deleteTargetSession.title}
              </span>{" "}
              along with its messages and uploaded files.
            </>
          ) : null
        }
        confirmLabel="Delete"
        confirmingLabel="Deleting..."
        isBusy={deletingSession}
        onCancel={() => setDeleteTargetSession(null)}
        onConfirm={handleConfirmDeleteSession}
      />
    </div>
  );
};

export default Chat;
