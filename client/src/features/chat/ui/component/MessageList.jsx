import { Suspense, lazy, useEffect, useRef } from "react";
import CoveLogo from "@/shared/ui/icons/CoveLogo";

const MessageContent = lazy(() => import("./MessageContent"));

function MessageFallback({ content }) {
  return (
    <div className="whitespace-pre-wrap text-[15px] leading-7 text-[#ECECEC]">
      {content}
    </div>
  );
}

export default function MessageList({
  activeSession,
  activeSessionStatus,
  sendStatus,
  webSearchMode,
  onRegenerate,
}) {
  const messagesEndRef = useRef(null);
  const activeMessages = activeSession?.messages;
  const showEmptyState = !activeSession || activeMessages?.length === 0;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeMessages]);

  return (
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
          {activeMessages?.map((msg, idx) => {
            const isLastMessage = idx === activeMessages.length - 1;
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
                    <Suspense fallback={<MessageFallback content={msg.content} />}>
                      <MessageContent message={msg} />
                    </Suspense>
                  </div>
                ) : (
                  <div className="w-full">
                    {msg.content ? (
                      <Suspense
                        fallback={<MessageFallback content={msg.content} />}
                      >
                        <MessageContent
                          message={msg}
                          canRegenerate={canRegenerate}
                          onRegenerate={() =>
                            onRegenerate({ webSearch: webSearchMode })
                          }
                        />
                      </Suspense>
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
  );
}
