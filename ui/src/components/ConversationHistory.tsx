import { Download, MessageSquare, Pencil, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { exportTranscript, searchConversations, type Conversation } from "../lib/history";

export default function ConversationHistory({
  conversations, activeId, selectedId, busy, storageError, onSelect, onRename, onDelete,
}: {
  conversations: Conversation[];
  activeId: string;
  selectedId: string | null;
  busy: boolean;
  storageError: string;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const results = searchConversations(conversations, query);

  function download(item: Conversation) {
    const url = URL.createObjectURL(new Blob([exportTranscript(item)], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = (item.title.replace(/[^a-z0-9 _-]/gi, "_").slice(0, 64) || "terra-conversation") + ".txt";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="conversation-history" aria-label="Conversation history">
      <span className="sidebar-label">History</span>
      <label className="history-search">
        <Search size={15} aria-hidden="true" />
        <input type="search" aria-label="Search conversations" placeholder="Search conversations"
          value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="history-list">
        {results.length === 0 && <p className="history-empty">{query ? "No matching conversations." : "Your conversations will appear here."}</p>}
        {results.map((item) => (
          <div key={item.id} className={`history-item ${(selectedId || activeId) === item.id ? "history-selected" : ""}`}>
            {editingId === item.id ? (
              <form className="history-rename" onSubmit={(event) => {
                event.preventDefault();
                if (draft.trim()) { onRename(item.id, draft); setEditingId(null); }
              }}>
                <input autoFocus aria-label="Conversation title" value={draft} maxLength={100}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Escape") setEditingId(null); }} />
                <button type="submit" disabled={!draft.trim()}>Save</button>
                <button type="button" onClick={() => setEditingId(null)}>Cancel</button>
              </form>
            ) : (
              <>
                <button type="button" className="history-open" title={item.title}
                  aria-current={(selectedId || activeId) === item.id ? "true" : undefined}
                  onClick={() => onSelect(item.id)}>
                  <MessageSquare size={15} aria-hidden="true" />
                  <span>{item.title}<small>{item.id === activeId ? "Current chat" : new Date(item.updatedAt).toLocaleDateString()}</small></span>
                </button>
                <div className="history-actions">
                  <button type="button" title="Rename" aria-label={`Rename ${item.title}`} onClick={() => { setDraft(item.title); setEditingId(item.id); }}><Pencil size={14} /></button>
                  <button type="button" title="Export transcript" aria-label={`Export ${item.title}`} onClick={() => download(item)}><Download size={14} /></button>
                  <button type="button" title="Delete conversation" aria-label={`Delete ${item.title}`} disabled={busy && item.id === activeId}
                    onClick={() => { if (window.confirm(`Delete the saved conversation “${item.title}”?`)) onDelete(item.id); }}><Trash2 size={14} /></button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      <p className="history-note">Text saved in this browser · up to 30 chats.</p>
      {storageError && <p className="history-warning" role="status">{storageError}</p>}
    </section>
  );
}
