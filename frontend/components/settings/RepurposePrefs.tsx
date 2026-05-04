"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { RepurposePrefs as TPrefs } from "@/lib/types";

const LENGTH_OPTIONS = ["short", "medium", "long"];

export function RepurposePrefsForm() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["repurpose-prefs"],
    queryFn: api.settings.getRepurposePrefs,
  });

  const [prefs, setPrefs] = useState<TPrefs | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data && !prefs) setPrefs(data);
  }, [data, prefs]);

  const mutation = useMutation({
    mutationFn: (p: TPrefs) => api.settings.upsertRepurposePrefs(p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["repurpose-prefs"] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  if (isLoading || !prefs) return <p className="text-sm text-gray-400">Loading...</p>;

  const toggleLength = (v: string) => {
    setPrefs((p) => {
      if (!p) return p;
      const current = p.linkedin_length_variants;
      return {
        ...p,
        linkedin_length_variants: current.includes(v)
          ? current.filter((x) => x !== v)
          : [...current, v],
      };
    });
  };

  const num = (field: keyof TPrefs) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setPrefs((p) => p && { ...p, [field]: Number(e.target.value) });

  return (
    <div className="space-y-5">
      {/* LinkedIn */}
      <div className="space-y-3">
        <p className="text-xs font-medium text-gray-600 uppercase tracking-wide">LinkedIn</p>
        <div className="flex items-center gap-4">
          <label className="text-sm text-gray-600 w-36">Posts per video</label>
          <input
            type="number"
            min={1}
            max={10}
            value={prefs.linkedin_count}
            onChange={num("linkedin_count")}
            className="w-16 border border-gray-200 rounded px-2 py-1 text-sm text-center focus:outline-none focus:border-gray-400"
          />
        </div>
        <div className="flex items-center gap-4">
          <label className="text-sm text-gray-600 w-36">Length variants</label>
          <div className="flex gap-2">
            {LENGTH_OPTIONS.map((v) => (
              <button
                key={v}
                onClick={() => toggleLength(v)}
                className={[
                  "px-3 py-1 text-xs rounded border transition-colors",
                  prefs.linkedin_length_variants.includes(v)
                    ? "bg-gray-900 text-white border-gray-900"
                    : "border-gray-200 text-gray-500 hover:border-gray-400",
                ].join(" ")}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Shorts */}
      <div className="space-y-3">
        <p className="text-xs font-medium text-gray-600 uppercase tracking-wide">Short-form stacks</p>
        <div className="flex items-center gap-4">
          <label className="text-sm text-gray-600 w-36">Stacks per video</label>
          <input
            type="number"
            min={1}
            max={15}
            value={prefs.shorts_count_default}
            onChange={num("shorts_count_default")}
            className="w-16 border border-gray-200 rounded px-2 py-1 text-sm text-center focus:outline-none focus:border-gray-400"
          />
        </div>
        <div className="flex items-center gap-4">
          <label className="text-sm text-gray-600 w-36">Duration range (s)</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={15}
              max={180}
              value={prefs.shorts_min_sec}
              onChange={num("shorts_min_sec")}
              className="w-16 border border-gray-200 rounded px-2 py-1 text-sm text-center focus:outline-none focus:border-gray-400"
            />
            <span className="text-gray-400 text-sm">—</span>
            <input
              type="number"
              min={15}
              max={180}
              value={prefs.shorts_max_sec}
              onChange={num("shorts_max_sec")}
              className="w-16 border border-gray-200 rounded px-2 py-1 text-sm text-center focus:outline-none focus:border-gray-400"
            />
          </div>
        </div>
        <div className="flex items-center gap-4">
          <label className="text-sm text-gray-600 w-36">Project FPS</label>
          <input
            type="number"
            min={24}
            max={60}
            value={prefs.project_fps}
            onChange={num("project_fps")}
            className="w-16 border border-gray-200 rounded px-2 py-1 text-sm text-center focus:outline-none focus:border-gray-400"
          />
        </div>
      </div>

      {/* Whisper budget */}
      <div className="space-y-3">
        <p className="text-xs font-medium text-gray-600 uppercase tracking-wide">Whisper</p>
        <div className="flex items-center gap-4">
          <label className="text-sm text-gray-600 w-36">Daily budget ($)</label>
          <input
            type="number"
            min={0}
            max={50}
            step={0.5}
            value={prefs.whisper_daily_budget_usd}
            onChange={(e) =>
              setPrefs((p) => p && { ...p, whisper_daily_budget_usd: parseFloat(e.target.value) })
            }
            className="w-20 border border-gray-200 rounded px-2 py-1 text-sm text-center focus:outline-none focus:border-gray-400"
          />
        </div>
      </div>

      <div className="flex items-center gap-3 pt-1">
        <button
          onClick={() => mutation.mutate(prefs)}
          disabled={mutation.isPending}
          className="px-4 py-1.5 bg-gray-900 text-white text-sm rounded disabled:opacity-40 hover:bg-gray-700"
        >
          {mutation.isPending ? "Saving..." : "Save preferences"}
        </button>
        {saved && <span className="text-xs text-green-600">Saved.</span>}
      </div>
    </div>
  );
}
