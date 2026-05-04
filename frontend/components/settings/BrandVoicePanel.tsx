"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2, Plus } from "lucide-react";
import { api } from "@/lib/api";
import type { BrandVoiceSample } from "@/lib/types";

export function BrandVoicePanel() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["brand-voice"],
    queryFn: api.brandVoice.get,
  });

  const [rules, setRules] = useState<string | null>(null);
  const [rulesSaved, setRulesSaved] = useState(false);
  const [sampleTitle, setSampleTitle] = useState("");
  const [sampleBody, setSampleBody] = useState("");

  const rulesMut = useMutation({
    mutationFn: (r: string) => api.brandVoice.updateRules(r),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["brand-voice"] });
      setRulesSaved(true);
      setTimeout(() => setRulesSaved(false), 2500);
    },
  });

  const addSampleMut = useMutation({
    mutationFn: () =>
      api.brandVoice.addSamples([{ title: sampleTitle || undefined, body: sampleBody }]),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["brand-voice"] });
      setSampleTitle("");
      setSampleBody("");
    },
  });

  const deleteSampleMut = useMutation({
    mutationFn: (id: number) => api.brandVoice.deleteSample(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["brand-voice"] }),
  });

  if (isLoading) return <p className="text-sm text-gray-400">Loading...</p>;

  const currentRules = rules ?? data?.rules ?? "";

  return (
    <div className="space-y-6">
      {/* Rules */}
      <div>
        <label className="block text-xs text-gray-500 mb-1">
          Voice rules (highest authority — injected into every generation prompt)
        </label>
        <textarea
          rows={5}
          value={currentRules}
          onChange={(e) => setRules(e.target.value)}
          placeholder={'Example:\n- Never start with a question\n- Sentences ≤ 22 words median\n- No hedging ("maybe", "perhaps", "kind of")\n- No emojis\n- Lead with the cost or the gap'}
          className="w-full border border-gray-200 rounded px-3 py-2 text-sm font-mono resize-y focus:outline-none focus:border-gray-400"
        />
        <div className="flex items-center gap-3 mt-2">
          <button
            onClick={() => rulesMut.mutate(currentRules)}
            disabled={rulesMut.isPending}
            className="px-4 py-1.5 bg-gray-900 text-white text-sm rounded disabled:opacity-40 hover:bg-gray-700"
          >
            {rulesMut.isPending ? "Saving..." : "Save rules"}
          </button>
          {rulesSaved && <span className="text-xs text-green-600">Saved.</span>}
        </div>
      </div>

      {/* Samples */}
      <div>
        <label className="block text-xs text-gray-500 mb-2">
          Voice samples — paste 3–10 exemplar scripts. Used as few-shot examples.
        </label>
        {data?.samples && data.samples.length > 0 && (
          <ul className="space-y-2 mb-3">
            {data.samples.map((s: BrandVoiceSample) => (
              <li
                key={s.id}
                className="flex items-start gap-2 border border-gray-100 rounded p-2 group"
              >
                <div className="flex-1 min-w-0">
                  {s.title && (
                    <p className="text-xs font-medium text-gray-700 mb-0.5">{s.title}</p>
                  )}
                  <p className="text-xs text-gray-500 line-clamp-2">{s.body}</p>
                </div>
                <button
                  onClick={() => deleteSampleMut.mutate(s.id)}
                  className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 mt-0.5 shrink-0"
                >
                  <Trash2 size={12} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-2">
          <input
            placeholder="Title (optional, e.g. 'YouTube intro — second brain')"
            value={sampleTitle}
            onChange={(e) => setSampleTitle(e.target.value)}
            className="w-full border border-gray-200 rounded px-3 py-1.5 text-sm focus:outline-none focus:border-gray-400"
          />
          <textarea
            rows={4}
            placeholder="Paste a script or transcript excerpt here..."
            value={sampleBody}
            onChange={(e) => setSampleBody(e.target.value)}
            className="w-full border border-gray-200 rounded px-3 py-2 text-sm font-mono resize-y focus:outline-none focus:border-gray-400"
          />
          <button
            onClick={() => addSampleMut.mutate()}
            disabled={!sampleBody.trim() || addSampleMut.isPending}
            className="flex items-center gap-1 px-3 py-1.5 bg-gray-900 text-white text-sm rounded disabled:opacity-40 hover:bg-gray-700"
          >
            <Plus size={13} />
            {addSampleMut.isPending ? "Adding..." : "Add sample"}
          </button>
        </div>
        {data?.extracted_rules && (
          <div className="mt-4 border border-gray-100 rounded p-3 bg-gray-50">
            <p className="text-xs font-medium text-gray-500 mb-1">
              Auto-extracted rules{" "}
              {data.last_extracted_at && (
                <span className="font-normal">
                  ({new Date(data.last_extracted_at).toLocaleDateString()})
                </span>
              )}
            </p>
            <p className="text-xs text-gray-500 line-clamp-3 whitespace-pre-wrap">
              {data.extracted_rules}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
