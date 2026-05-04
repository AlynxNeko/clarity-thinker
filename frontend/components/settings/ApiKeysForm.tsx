"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { KeysUpdateRequest, SettingsStatus } from "@/lib/types";

const FIELDS: { key: keyof KeysUpdateRequest; label: string; placeholder: string }[] = [
  { key: "youtube_api_key", label: "YouTube Data API v3", placeholder: "AIza..." },
  { key: "anthropic_api_key", label: "Anthropic API Key", placeholder: "sk-ant-..." },
  { key: "openai_api_key", label: "OpenAI API Key (Whisper)", placeholder: "sk-..." },
  { key: "notion_token", label: "Notion Integration Token", placeholder: "secret_..." },
  { key: "notion_parent_page_id", label: "Notion Parent Page ID", placeholder: "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" },
  { key: "youtube_channel_url", label: "Your YouTube Channel URL", placeholder: "https://youtube.com/@..." },
  { key: "linkedin_url", label: "Your LinkedIn URL", placeholder: "https://linkedin.com/in/..." },
];

function keyOf(field: keyof KeysUpdateRequest, status: SettingsStatus | undefined) {
  return status?.[field as keyof SettingsStatus] as { is_set: boolean; preview: string } | undefined;
}

export function ApiKeysForm() {
  const qc = useQueryClient();
  const { data: status } = useQuery({
    queryKey: ["settings-status"],
    queryFn: api.settings.status,
  });

  const [values, setValues] = useState<Partial<Record<keyof KeysUpdateRequest, string>>>({});
  const [saved, setSaved] = useState(false);

  const mutation = useMutation({
    mutationFn: (body: KeysUpdateRequest) => api.settings.upsertKeys(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings-status"] });
      setValues({});
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const handleSave = () => {
    const body: KeysUpdateRequest = {};
    for (const { key } of FIELDS) {
      const v = values[key];
      if (v !== undefined && v.trim() !== "") {
        (body as Record<string, string>)[key] = v.trim();
      }
    }
    if (Object.keys(body).length > 0) mutation.mutate(body);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3">
        {FIELDS.map(({ key, label, placeholder }) => {
          const ks = keyOf(key, status);
          return (
            <div key={key}>
              <label className="block text-xs text-gray-500 mb-1">{label}</label>
              <div className="flex gap-2 items-center">
                <input
                  type="password"
                  placeholder={ks?.is_set ? `set (${ks.preview})` : placeholder}
                  value={values[key] ?? ""}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  className="flex-1 border border-gray-200 rounded px-3 py-1.5 text-sm bg-white placeholder:text-gray-300 focus:outline-none focus:border-gray-400"
                />
                {ks?.is_set && (
                  <span className="text-xs text-green-600 whitespace-nowrap">set</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-3 pt-1">
        <button
          onClick={handleSave}
          disabled={mutation.isPending || Object.values(values).every((v) => !v?.trim())}
          className="px-4 py-1.5 bg-gray-900 text-white text-sm rounded disabled:opacity-40 hover:bg-gray-700 transition-colors"
        >
          {mutation.isPending ? "Saving..." : "Save keys"}
        </button>
        {saved && <span className="text-xs text-green-600">Saved.</span>}
        {mutation.isError && (
          <span className="text-xs text-red-500">{(mutation.error as Error).message}</span>
        )}
      </div>
    </div>
  );
}
