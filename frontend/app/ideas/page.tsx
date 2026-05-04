"use client";

import { useState, useEffect } from "react";
import { Loader, Check, X, Pencil, ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import type {
  Pillar,
  GeneratedIdea,
  IdeaDecisionItem,
  IdeaResponse,
  VideoHistoryItem,
} from "@/lib/types";

type Decision = "approved" | "rejected" | "edited" | null;

interface WorkingIdea extends GeneratedIdea {
  decision: Decision;
  editedTitle: string;
  editedHooks: string[];
  editedAngle: string;
  editing: boolean;
  hookExpanded: boolean;
}

function statusColor(d: Decision) {
  if (d === "approved") return "border-green-400 bg-green-50";
  if (d === "rejected") return "border-red-300 bg-red-50 opacity-60";
  if (d === "edited") return "border-blue-400 bg-blue-50";
  return "border-gray-200 bg-white";
}

export default function IdeasPage() {
  const [tab, setTab] = useState<"generate" | "saved">("generate");
  const [pillars, setPillars] = useState<Pillar[]>([]);
  const [researchedVideos, setResearchedVideos] = useState<VideoHistoryItem[]>([]);
  const [selectedPillars, setSelectedPillars] = useState<number[]>([]);
  const [selectedVideos, setSelectedVideos] = useState<string[]>([]);
  const [count, setCount] = useState(10);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [workingIdeas, setWorkingIdeas] = useState<WorkingIdea[]>([]);
  const [savedIdeas, setSavedIdeas] = useState<IdeaResponse[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const [p, h] = await Promise.all([
          api.pillars.list(),
          api.research.getHistory(),
        ]);
        setPillars(p);
        setResearchedVideos(h.filter((v) => v.deep_research_status === "done"));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load data");
      }
    };
    load();
  }, []);

  const loadSaved = async () => {
    setSavedLoading(true);
    try {
      const ideas = await api.ideas.list();
      setSavedIdeas(ideas);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load ideas");
    } finally {
      setSavedLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "saved") loadSaved();
  }, [tab]);

  const togglePillar = (id: number) => {
    setSelectedPillars((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const toggleVideo = (id: string) => {
    setSelectedVideos((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (selectedPillars.length === 0) {
      setError("Select at least one pillar.");
      return;
    }
    setGenerating(true);
    setError("");
    setWorkingIdeas([]);
    try {
      const resp = await api.ideas.generate(selectedPillars, selectedVideos, count);
      const wi: WorkingIdea[] = resp.ideas.map((idea) => ({
        ...idea,
        decision: null,
        editedTitle: idea.title,
        editedHooks: [...idea.hooks],
        editedAngle: idea.angle,
        editing: false,
        hookExpanded: false,
      }));
      setWorkingIdeas(wi);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const setDecision = (tempId: string, decision: Decision) => {
    setWorkingIdeas((prev) =>
      prev.map((i) =>
        i.temp_id === tempId ? { ...i, decision, editing: false } : i
      )
    );
  };

  const startEdit = (tempId: string) => {
    setWorkingIdeas((prev) =>
      prev.map((i) =>
        i.temp_id === tempId ? { ...i, editing: true, decision: "edited" } : i
      )
    );
  };

  const updateField = (tempId: string, field: keyof WorkingIdea, value: unknown) => {
    setWorkingIdeas((prev) =>
      prev.map((i) => (i.temp_id === tempId ? { ...i, [field]: value } : i))
    );
  };

  const handleSaveDecisions = async () => {
    const decided = workingIdeas.filter((i) => i.decision !== null);
    if (decided.length === 0) {
      setError("Make at least one decision before saving.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const items: IdeaDecisionItem[] = decided.map((i) => ({
        temp_id: i.temp_id,
        status: i.decision as "approved" | "rejected" | "edited",
        title: i.decision === "edited" ? i.editedTitle : i.title,
        hooks: i.decision === "edited" ? i.editedHooks : i.hooks,
        angle: i.decision === "edited" ? i.editedAngle : i.angle,
        pillar_id: selectedPillars[0],
        reference_video_ids: selectedVideos,
      }));

      const result = await api.ideas.decide({ ideas: items });
      setSaveSuccess(
        `Saved ${result.saved} idea${result.saved !== 1 ? "s" : ""}. Check Saved tab for history.`
      );
      setWorkingIdeas([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const decidedCount = workingIdeas.filter((i) => i.decision !== null).length;

  return (
    <div className="max-w-5xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Generate Ideas</h1>
        <p className="text-sm text-gray-500">
          Haiku generates hook-led ideas in your brand voice.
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
          onClick={() => setTab("saved")}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            tab === "saved"
              ? "border-gray-900 text-gray-900"
              : "border-transparent text-gray-500 hover:text-gray-900"
          }`}
        >
          Saved Ideas
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">
          {error}
        </div>
      )}

      {tab === "generate" && (
        <>
          {/* Config panel */}
          <div className="bg-white border border-gray-200 rounded p-4 mb-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-2">
                Pillars (select one or more)
              </label>
              {pillars.length === 0 ? (
                <p className="text-xs text-gray-400">
                  No pillars — add some in Settings first.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {pillars.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => togglePillar(p.id)}
                      className={`px-3 py-1.5 rounded text-sm font-medium border transition-colors ${
                        selectedPillars.includes(p.id)
                          ? "bg-gray-900 text-white border-gray-900"
                          : "bg-white text-gray-700 border-gray-300 hover:border-gray-500"
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {researchedVideos.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-2">
                  Reference researched videos (optional)
                </label>
                <div className="flex flex-wrap gap-2">
                  {researchedVideos.map((v) => (
                    <button
                      key={v.video_id}
                      onClick={() => toggleVideo(v.video_id)}
                      className={`px-3 py-1.5 rounded text-xs border transition-colors max-w-xs truncate ${
                        selectedVideos.includes(v.video_id)
                          ? "bg-blue-700 text-white border-blue-700"
                          : "bg-white text-gray-600 border-gray-300 hover:border-gray-500"
                      }`}
                      title={v.title}
                    >
                      {v.title.length > 40 ? v.title.slice(0, 40) + "…" : v.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Idea count
                </label>
                <select
                  value={count}
                  onChange={(e) => setCount(parseInt(e.target.value))}
                  className="border border-gray-300 rounded px-2 py-1.5 text-sm focus:outline-none"
                >
                  {[5, 8, 10, 12, 15].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={handleGenerate}
                disabled={generating || selectedPillars.length === 0}
                className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded text-sm font-medium disabled:opacity-40 hover:bg-gray-700 transition-colors"
              >
                {generating ? (
                  <Loader size={14} className="animate-spin" />
                ) : (
                  <RefreshCw size={14} />
                )}
                {generating ? "Generating…" : "Generate Ideas"}
              </button>
            </div>
          </div>

          {/* Idea cards */}
          {workingIdeas.length > 0 && (
            <>
              <div className="space-y-3 mb-6">
                {workingIdeas.map((idea) => (
                  <div
                    key={idea.temp_id}
                    className={`border rounded p-4 transition-colors ${statusColor(idea.decision)}`}
                  >
                    {idea.editing ? (
                      /* Edit mode */
                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Title
                          </label>
                          <input
                            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:border-gray-500"
                            value={idea.editedTitle}
                            onChange={(e) =>
                              updateField(idea.temp_id, "editedTitle", e.target.value)
                            }
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Hooks (one per line)
                          </label>
                          <textarea
                            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:border-gray-500"
                            rows={3}
                            value={idea.editedHooks.join("\n")}
                            onChange={(e) =>
                              updateField(
                                idea.temp_id,
                                "editedHooks",
                                e.target.value.split("\n")
                              )
                            }
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Angle
                          </label>
                          <textarea
                            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:border-gray-500"
                            rows={2}
                            value={idea.editedAngle}
                            onChange={(e) =>
                              updateField(idea.temp_id, "editedAngle", e.target.value)
                            }
                          />
                        </div>
                        <button
                          onClick={() =>
                            updateField(idea.temp_id, "editing", false)
                          }
                          className="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700"
                        >
                          Done editing
                        </button>
                      </div>
                    ) : (
                      /* View mode */
                      <div>
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-gray-900 text-sm">
                              {idea.decision === "edited" ? idea.editedTitle : idea.title}
                            </p>
                            <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                              {idea.decision === "edited" ? idea.editedAngle : idea.angle}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              title="Approve"
                              onClick={() => setDecision(idea.temp_id, "approved")}
                              className={`p-1.5 rounded transition-colors ${
                                idea.decision === "approved"
                                  ? "bg-green-600 text-white"
                                  : "text-gray-400 hover:text-green-600 hover:bg-green-50"
                              }`}
                            >
                              <Check size={14} />
                            </button>
                            <button
                              title="Reject"
                              onClick={() => setDecision(idea.temp_id, "rejected")}
                              className={`p-1.5 rounded transition-colors ${
                                idea.decision === "rejected"
                                  ? "bg-red-500 text-white"
                                  : "text-gray-400 hover:text-red-500 hover:bg-red-50"
                              }`}
                            >
                              <X size={14} />
                            </button>
                            <button
                              title="Edit"
                              onClick={() => startEdit(idea.temp_id)}
                              className={`p-1.5 rounded transition-colors ${
                                idea.decision === "edited"
                                  ? "bg-blue-600 text-white"
                                  : "text-gray-400 hover:text-blue-600 hover:bg-blue-50"
                              }`}
                            >
                              <Pencil size={14} />
                            </button>
                          </div>
                        </div>

                        {/* Hooks toggle */}
                        <button
                          onClick={() =>
                            updateField(
                              idea.temp_id,
                              "hookExpanded",
                              !idea.hookExpanded
                            )
                          }
                          className="mt-2 flex items-center gap-1 text-xs text-gray-400 hover:text-gray-700"
                        >
                          {idea.hookExpanded ? (
                            <ChevronUp size={12} />
                          ) : (
                            <ChevronDown size={12} />
                          )}
                          {idea.hooks.length} hook variant
                          {idea.hooks.length !== 1 ? "s" : ""}
                        </button>

                        {idea.hookExpanded && (
                          <ul className="mt-2 space-y-1">
                            {(idea.decision === "edited"
                              ? idea.editedHooks
                              : idea.hooks
                            ).map((h, idx) => (
                              <li
                                key={idx}
                                className="text-xs text-gray-700 bg-white rounded px-3 py-1.5 border border-gray-100"
                              >
                                {h}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {saveSuccess && (
                <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded text-sm text-green-700">
                  {saveSuccess}
                </div>
              )}

              <div className="flex items-center gap-3">
                <button
                  onClick={handleSaveDecisions}
                  disabled={saving || decidedCount === 0}
                  className="flex items-center gap-2 px-5 py-2 bg-gray-900 text-white rounded text-sm font-medium disabled:opacity-40 hover:bg-gray-700 transition-colors"
                >
                  {saving && <Loader size={13} className="animate-spin" />}
                  Save {decidedCount > 0 ? `${decidedCount} ` : ""}Decision
                  {decidedCount !== 1 ? "s" : ""}
                </button>
                <span className="text-xs text-gray-400">
                  {decidedCount} / {workingIdeas.length} decided
                </span>
              </div>
            </>
          )}

          {!generating && workingIdeas.length === 0 && !saveSuccess && (
            <div className="text-center py-16 text-gray-400">
              <p className="text-sm">
                Select a pillar and click Generate Ideas to start.
              </p>
            </div>
          )}
        </>
      )}

      {tab === "saved" && (
        <>
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-gray-500">
              {savedIdeas.length} idea{savedIdeas.length !== 1 ? "s" : ""} saved
            </p>
            <button
              onClick={loadSaved}
              disabled={savedLoading}
              className="flex items-center gap-1 px-3 py-1.5 border border-gray-200 rounded text-xs hover:bg-gray-50"
            >
              <RefreshCw size={12} className={savedLoading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          {savedLoading && (
            <div className="flex justify-center py-12">
              <Loader size={20} className="animate-spin text-gray-400" />
            </div>
          )}

          {!savedLoading && savedIdeas.length === 0 && (
            <div className="text-center py-16 text-gray-400">
              <p className="text-sm">No saved ideas yet.</p>
            </div>
          )}

          {!savedLoading && savedIdeas.length > 0 && (
            <div className="space-y-2">
              {savedIdeas.map((idea) => (
                <div
                  key={idea.id}
                  className="bg-white border border-gray-200 rounded p-4 flex items-start justify-between gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`text-xs px-2 py-0.5 rounded font-medium ${
                          idea.status === "approved"
                            ? "bg-green-100 text-green-700"
                            : idea.status === "rejected"
                            ? "bg-red-100 text-red-600"
                            : idea.status === "edited"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {idea.status}
                      </span>
                      {idea.notion_page_id && (
                        <span className="text-xs text-gray-400">synced to Notion</span>
                      )}
                    </div>
                    <p className="font-medium text-sm text-gray-900">{idea.title}</p>
                    {idea.angle && (
                      <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{idea.angle}</p>
                    )}
                    {idea.hook_variants.length > 0 && (
                      <p className="text-xs text-gray-400 mt-1">
                        {idea.hook_variants.length} hook variant
                        {idea.hook_variants.length !== 1 ? "s" : ""}
                      </p>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 shrink-0">
                    #{idea.id}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
