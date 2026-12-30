'use client';

import { useRef, useState } from "react";

type Props = {
  value: string;
  onSave: (value: string) => void;
  multiline?: boolean;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
};

export function InlineEdit({ value, onSave, multiline, required, disabled, placeholder, className = '' }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const closed = useRef(false);

  function start() {
    if (disabled) return;
    setDraft(value);
    closed.current = false;
    setEditing(true);
  }

  function commit() {
    if (closed.current) return;
    closed.current = true;
    setEditing(false);
    const next = draft.trim();
    if (required && !next) return;
    if (next !== value) onSave(next);
  }

  function cancel() {
    closed.current = true;
    setEditing(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') cancel();
    if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey)) {   // назва — Enter; опис — ⌘/Ctrl+Enter
      e.preventDefault();
      commit();
    }
  }

  if (!editing) {
    return (
      <div onClick={start}
        className={`${disabled ? '' : 'cursor-text rounded hover:bg-gray-50'} whitespace-pre-wrap ${className}`}>
        {value || <span className="text-gray-400">{placeholder}</span>}
      </div>
    );
  }

  const field = 'w-full rounded-md border px-2 py-1';
  return multiline ? (
    <textarea autoFocus rows={6} value={draft} onChange={(e) => setDraft(e.target.value)}
      onBlur={commit} onKeyDown={onKeyDown} className={`${field} ${className}`} />
  ) : (
    <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)}
      onBlur={commit} onKeyDown={onKeyDown} className={`${field} ${className}`} />
  );
}
