"use client";

import { useState, useEffect, useRef } from "react";
import { Loader, Save, RefreshCw, Check, List } from "lucide-react";
import { api } from "@/lib/api";
import type { IdeaOption, ScriptResponse, ScriptMode } from "@/lib/types";

const MODES: { value: ScriptMode; label: string; desc: string }[] = [
  { value: "hook", label: "Hook only", desc: "One opening sentence that stops the scroll" },
  { value: "outline", label: "Outline", desc: "Hook + bullet pivots + CTA" },
  { value: "full", label: "Full script", desc: "600–900 word complete script" },
];

export default function ScriptsPage() {
  const [tab, setTab] = useState<"generate" | "history">("generate");

  // Generate tab state
  const [ideaOptions, setIdeaOptions] = useState<IdeaOption[]>([]);
  const [selectedIdea, setSelectedIdea] = useState<number | null>(null);
  const [mode, setMode] = useState<ScriptMode>("full");
  const [streaming, setStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const [scriptId, setScriptId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState("");
  const streamedRef = useRef("");

  // History tab
  const [scripts, setScripts] = useState<ScriptResponse[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedScript, setSelectedScript] = useState<ScriptResponse | null>(null);

  useEffect(() => {
    api.scripts.ideaOptions().then(setIdeaOptions).catch(() => {});
  }, []);

  const loadHistory = async () => {
    setHistoryLoading(true);
    try {
      const data = await api.scripts.list();
      setScripts(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load scripts");
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "history") loadHistory();
  }, [tab]);

  const handleGenerate = async () => {
    if (!selectedIdea) {
      setError("Pick an approved idea first.");
      return;
    }

    setStreaming(true);
    setError("");
    setStreamedText("");
    setScriptId(null);
    setEditing(false);
    setSaveSuccess(false);
    streamedRef.current = "";

    try {
      const res = await api.scripts.generateStream(selectedIdea, mode);

      if (!res.ok) {
        const body = await res.json().catch(() => ({ detail: "Unknown error" }));
        throw new Error(body.detail ?? `HTTP ${res.status}`);
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.text) {
              streamedRef.current += data.text;
              setStreamedText(streamedRef.current);
            }
            if (data.error) {
              setError(data.error);
            }
            if (data.done && data.script_id) {
              setScriptId(data.script_id);
              setEditText(streamedRef.current);
            }
          } catch {
            // partial line — will be re-assembled next iteration
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Streaming failed");
    } finally {
      setStreaming(false);
    }
  };

  const handleSave = async () => {
    if (!scriptId || !editText) return;
    setSaving(true);
    setSaveSuccess(false);
    try {
      await api.scripts.patch(scriptId, editText);
      setSaveSuccess(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const wordCount = (text: string) =>
    text.trim() ? text.trim().split(/\s+/).length : 0;

  const currentText = editing ? editText : streamedText;

  return (
    <div className="max-w-5xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Generate Script</h1>
        <p className="text-sm text-gray-500">
          Sonnet streams scripts from approved ideas in your brand voice.
        </p>
      </div>

      <div className="flex gap-2 border-b border-gray-200 mb-6">
        <button
          onClick={() => setTab("generate")}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            tab === "generate"
              ? "border-gray-900 text-gray-900"
              : "border-transparent text-gray-500 hover:text-gray-900"
          }`}
        >
          Generate
        </button>
        <button
          onClick={() => setTab("history")}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            tab === "history"
              ? "border-gray-900 text-gray-900"
              : "border-transparent text-gray-500 hover:text-gray-900"
          }`}
        >
          History
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">
          {error}
        </div>
      )}

      {tab === "generate" && (
        <div className="space-y-4">
          {/* Controls */}
          <div className="bg-white border border-gray-200 rounded p-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Approved idea
              </label>
              {ideaOptions.length === 0 ? (
                <p className="text-xs text-gray-400">
                  No approved ideas yet — go to Ideas tab and approve some.
                </p>
              ) : (
                <select
                  value={selectedIdea ?? ""}
                  onChange={(e) =>
                    setSelectedIdea(e.target.value ? parseInt(e.target.value) : null)
                  }
                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:border-gray-500"
                >
                  <option value="">Select an idea…</option>
                  {ideaOptions.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {selectedIdea && (
              <div className="text-xs text-gray-500 bg-gray-50 rounded p-3">
                {(() => {
                  const idea = ideaOptions.find((i) => i.id === selectedIdea);
                  if (!idea) return null;
                  return (
                    <div className="space-y-1">
                      {idea.angle && <p><span className="font-medium">Angle:</span> {idea.angle}</p>}
                      {idea.hooks.length > 0 && (
                        <p><span className="font-medium">Hook:</span> {idea.hooks[0]}</p>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-2">
                Mode
              </label>
              <div className="flex gap-2">
                {MODES.map((m) => (
                  <button
                    key={m.value}
                    onClick={() => setMode(m.value)}
                    className={`flex-1 px-3 py-2 rounded border text-xs transition-colors ${
                      mode === m.value
                        ? "border-gray-900 bg-gray-900 text-white"
                        : "border-gray-300 text-gray-600 hover:border-gray-500"
                    }`}
                  >
                    <div className="font-medium">{m.label}</div>
                    <div
                      className={`mt-0.5 ${
                        mode === m.value ? "text-gray-300" : "text-gray-400"
                      }`}
                    >
                      {m.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleGenerate}
              disabled={streaming || !selectedIdea}
              className="flex items-center gap-2 px-5 py-2 bg-gray-900 text-white rounded text-sm font-medium disabled:opacity-40 hover:bg-gray-700 transition-colors"
            >
              {streaming ? (
                <Loader size={14} className="animate-spin" />
              ) : (
                <RefreshCw size={14} />
              )}
              {streaming ? "Streaming…" : "Generate Script"}
            </button>
          </div>

          {/* Stream output */}
          {(streamedText || streaming) && (
            <div className="bg-white border border-gray-200 rounded">
              <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-500 font-medium">
                    {wordCount(currentText)} words
                  </span>
                  {streaming && (
                    <span className="inline-flex items-center gap-1 text-xs text-blue-600">
                      <Loader size={11} className="animate-spin" />
                      streaming
                    </span>
                  )}
                  {!streaming && scriptId && (
                    <span className="text-xs text-gray-400">script #{scriptId}</span>
                  )}
                  {saveSuccess && (
                    <span className="inline-flex items-center gap-1 text-xs text-green-600">
                      <Check size={11} />
                      saved
                    </span>
                  )}
                </div>

                {!streaming && streamedText && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setEditing(!editing);
                        if (!editing) setEditText(streamedText);
                      }}
                      className="px-3 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50"
                    >
                      {editing ? "Cancel edit" : "Edit"}
                    </button>
                    {editing && (
                      <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex items-center gap-1 px-3 py-1 bg-gray-900 text-white text-xs rounded hover:bg-gray-700 disabled:opacity-40"
                      >
                        {saving ? (
                          <Loader size={11} className="animate-spin" />
                        ) : (
                          <Save size={11} />
                        )}
                        Save
                      </button>
                    )}
                  </div>
                )}
              </div>

              {editing ? (
                <textarea
                  className="w-full p-4 text-sm text-gray-800 leading-relaxed resize-none focus:outline-none font-mono"
                  rows={24}
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                />
              ) : (
                <pre className="p-4 text-sm text-gray-800 leading-relaxed whitespace-pre-wrap font-mono overflow-auto max-h-[600px]">
                  {streamedText}
                  {streaming && (
                    <span className="inline-block w-2 h-4 bg-gray-400 animate-pulse ml-0.5 align-text-bottom" />
                  )}
                </pre>
              )}
            </div>
          )}

          {!streaming && !streamedText && (
            <div className="text-center py-16 text-gray-400">
              <p className="text-sm">Pick an idea and mode, then generate.</p>
            </div>
          )}
        </div>
      )}

      {tab === "history" && (
        <div className="flex gap-4">
          {/* Script list */}
          <div className="w-72 shrink-0">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-medium text-gray-600">
                {scripts.length} script{scripts.length !== 1 ? "s" : ""}
              </p>
              <button
                onClick={loadHistory}
                disabled={historyLoading}
                className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-700"
              >
                <RefreshCw size={12} className={historyLoading ? "animate-spin" : ""} />
                Refresh
              </button>
            </div>

            {historyLoading && (
              <div className="flex justify-center py-8">
                <Loader size={16} className="animate-spin text-gray-400" />
              </div>
            )}

            {!historyLoading && scripts.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-8">
                No scripts yet.
              </p>
            )}

            <div className="space-y-1">
              {scripts.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSelectedScript(s)}
                  className={`w-full text-left px-3 py-2.5 rounded border text-xs transition-colors ${
                    selectedScript?.id === s.id
                      ? "border-gray-900 bg-gray-50"
                      : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <div className="font-medium text-gray-800 truncate">
                    {s.idea_title || `Script #${s.id}`}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-gray-400">{s.mode}</span>
                    <span className="text-gray-400">·</span>
                    <span className="text-gray-400">{wordCount(s.body_md)}w</span>
                    {s.notion_page_id && (
                      <>
                        <span className="text-gray-400">·</span>
                        <span className="text-gray-400">Notion</span>
                      </>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Script detail / inline edit */}
          <div className="flex-1 min-w-0">
            {!selectedScript ? (
              <div className="flex flex-col items-center justify-center h-48 text-gray-400">
                <List size={24} className="mb-2" />
                <p className="text-sm">Select a script to view</p>
              </div>
            ) : (
              <HistoryScriptEditor
                script={selectedScript}
                onSaved={(updated) =>
                  setScripts((prev) =>
                    prev.map((s) => (s.id === updated.id ? updated : s))
                  )
                }
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function HistoryScriptEditor({
  script,
  onSaved,
}: {
  script: ScriptResponse;
  onSaved: (updated: ScriptResponse) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(script.body_md);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setText(script.body_md);
    setEditing(false);
    setSaved(false);
    setError("");
  }, [script.id]);

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      const updated = await api.scripts.patch(script.id, text);
      onSaved(updated);
      setSaved(true);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded">
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-gray-700">
            {script.idea_title || `Script #${script.id}`}
          </span>
          <span className="text-xs text-gray-400">{script.mode}</span>
          <span className="text-xs text-gray-400">{wordCount}w</span>
          {script.notion_page_id && (
            <span className="text-xs text-gray-400">synced</span>
          )}
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs text-green-600">
              <Check size={11} />
              saved
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {error && <span className="text-xs text-red-600">{error}</span>}
          <button
            onClick={() => {
              setEditing(!editing);
              if (!editing) setText(script.body_md);
            }}
            className="px-3 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50"
          >
            {editing ? "Cancel" : "Edit"}
          </button>
          {editing && (
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1 px-3 py-1 bg-gray-900 text-white text-xs rounded hover:bg-gray-700 disabled:opacity-40"
            >
              {saving ? <Loader size={11} className="animate-spin" /> : <Save size={11} />}
              Save
            </button>
          )}
        </div>
      </div>

      {editing ? (
        <textarea
          className="w-full p-4 text-sm text-gray-800 leading-relaxed resize-none focus:outline-none font-mono"
          rows={28}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      ) : (
        <pre className="p-4 text-sm text-gray-800 leading-relaxed whitespace-pre-wrap font-mono overflow-auto max-h-[640px]">
          {text || <span className="text-gray-400">(empty)</span>}
        </pre>
      )}
    </div>
  );
}
