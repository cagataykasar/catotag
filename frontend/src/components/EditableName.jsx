import React, { useState } from "react";

// A name edited in place: saved on Enter or when leaving the field, restored on Escape or when empty.
// `onSave` may return a message that says why the name was refused.
const EditableName = ({ value, label, onSave, className = "" }) => {
  const [draft, setDraft] = useState(null); // null: not being edited
  const [error, setError] = useState("");

  const save = () => {
    const name = (draft ?? value).trim();
    setDraft(null);
    setError((name && name !== value && onSave(name)) || "");
  };

  return (
    <span className="flex-1 min-w-0">
      <input
        value={draft ?? value}
        onFocus={() => setDraft(value)}
        onChange={(e) => {
          setDraft(e.target.value);
          setError("");
        }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setDraft(value);
        }}
        aria-label={label}
        aria-invalid={!!error}
        maxLength={60}
        autoComplete="off"
        className={`w-full min-w-0 h-11 px-2.5 rounded border bg-transparent font-display font-bold text-lg uppercase tracking-[0.03em] text-ellipsis focus:outline-none focus:border-accent-text focus:ring-1 focus:ring-accent-text ${
          error ? "border-live" : "border-ink-600"
        } ${className}`}
      />
      {error && (
        <span role="alert" className="block pt-1 text-xs text-live">
          {error}
        </span>
      )}
    </span>
  );
};

export default EditableName;
