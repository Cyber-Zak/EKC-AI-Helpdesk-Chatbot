"use client";

import * as React from "react";
import { MessageSquare, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Conversation } from "@/lib/chat-types";

export interface HistorySidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onClearHistory: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

type PendingAction =
  | { type: "delete"; conversation: Conversation }
  | { type: "clear" }
  | null;

function SidebarContent({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onRequestDelete,
  onRequestClear,
  showClose,
  onClose,
}: {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRequestDelete: (conversation: Conversation) => void;
  onRequestClear: () => void;
  showClose?: boolean;
  onClose?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-3">
        <span className="text-sm font-semibold tracking-tight">Chat History</span>
        {showClose && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close history drawer"
            autoFocus
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className="p-3">
        <Button
          onClick={() => {
            onNewChat();
            onClose?.();
          }}
          className="w-full justify-start"
          size="sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New chat
        </Button>
      </div>

      <nav aria-label="Past conversations" className="chat-scroll flex-1 overflow-y-auto px-2 pb-3">
        {conversations.length === 0 ? (
          <p className="px-2 py-4 text-xs text-muted-foreground">
            Your previous conversations will appear here.
          </p>
        ) : (
          <ul className="space-y-1">
            {conversations.map((conv) => {
              const isActive = conv.id === activeId;
              return (
                <li
                  key={conv.id}
                  className={`flex items-center gap-1 rounded-lg pr-1 transition-colors ${
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-sidebar-foreground hover:bg-accent/60"
                  }`}
                >
                  <button
                    type="button"
                    aria-current={isActive ? "true" : undefined}
                    onClick={() => {
                      onSelect(conv.id);
                      onClose?.();
                    }}
                    className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs cursor-pointer ${
                      isActive ? "font-semibold" : ""
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span className="truncate">{conv.title}</span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onRequestDelete(conv)}
                    aria-label={`Delete chat: ${conv.title}`}
                    className="h-7 w-7 min-h-7 min-w-7 shrink-0 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {conversations.length > 0 && (
        <div className="border-t border-border p-3">
          <Button
            variant="outline"
            size="sm"
            onClick={onRequestClear}
            className="w-full justify-start text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear history
          </Button>
        </div>
      )}
    </div>
  );
}

export function HistorySidebar({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onDeleteConversation,
  onClearHistory,
  mobileOpen,
  onCloseMobile,
}: HistorySidebarProps) {
  const dialogRef = React.useRef<HTMLDialogElement | null>(null);
  const [pendingAction, setPendingAction] = React.useState<PendingAction>(null);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (mobileOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileOpen]);

  function handleConfirm() {
    if (!pendingAction) return;
    if (pendingAction.type === "delete") {
      onDeleteConversation(pendingAction.conversation.id);
    } else {
      onClearHistory();
      onCloseMobile();
    }
    setPendingAction(null);
  }

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-border md:block">
        <SidebarContent
          conversations={conversations}
          activeId={activeId}
          onSelect={onSelect}
          onNewChat={onNewChat}
          onRequestDelete={(conversation) =>
            setPendingAction({ type: "delete", conversation })
          }
          onRequestClear={() => setPendingAction({ type: "clear" })}
        />
      </aside>

      <dialog
        ref={dialogRef}
        id="mobile-history-drawer"
        aria-label="Chat history"
        onClose={onCloseMobile}
        onCancel={(event) => {
          event.preventDefault();
          onCloseMobile();
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) {
            onCloseMobile();
          }
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-black/50 md:hidden"
      >
        <div className="h-full w-[min(18rem,82vw)] shadow-xl">
          <SidebarContent
            conversations={conversations}
            activeId={activeId}
            onSelect={onSelect}
            onNewChat={onNewChat}
            onRequestDelete={(conversation) => {
              onCloseMobile();
              setPendingAction({ type: "delete", conversation });
            }}
            onRequestClear={() => {
              onCloseMobile();
              setPendingAction({ type: "clear" });
            }}
            showClose
            onClose={onCloseMobile}
          />
        </div>
      </dialog>

      <ConfirmDialog
        open={pendingAction !== null}
        title={
          pendingAction?.type === "clear"
            ? "Clear all chat history?"
            : "Delete this chat?"
        }
        description={
          pendingAction?.type === "clear"
            ? "This will permanently remove all saved conversations from this browser."
            : pendingAction
              ? `This will permanently remove "${pendingAction.conversation.title}" from your history.`
              : ""
        }
        confirmLabel={pendingAction?.type === "clear" ? "Clear history" : "Delete chat"}
        onCancel={() => setPendingAction(null)}
        onConfirm={handleConfirm}
      />
    </>
  );
}
