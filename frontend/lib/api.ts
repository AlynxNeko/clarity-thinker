import type {
  SettingsStatus,
  KeysUpdateRequest,
  SocialLinks,
  RepurposePrefs,
  Pillar,
  PillarCreate,
  PillarUpdate,
  BrandVoiceData,
  SampleInput,
  Job,
  SearchResponse,
  QuotaStatus,
  VideoHistoryItem,
  GenerateIdeasResponse,
  DecideIdeasRequest,
  IdeaResponse,
  IdeaPatch,
  IdeaOption,
  ScriptResponse,
  ScriptMode,
} from "./types";

const BASE = "http://localhost:8000";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  settings: {
    status: () => req<SettingsStatus>("/api/settings/status"),
    upsertKeys: (body: KeysUpdateRequest) =>
      req("/api/settings/keys", { method: "PUT", body: JSON.stringify(body) }),
    getSocial: () => req<SocialLinks>("/api/settings/social"),
    getRepurposePrefs: () => req<RepurposePrefs>("/api/settings/repurpose-prefs"),
    upsertRepurposePrefs: (body: RepurposePrefs) =>
      req("/api/settings/repurpose-prefs", {
        method: "PUT",
        body: JSON.stringify(body),
      }),
  },

  pillars: {
    list: () => req<Pillar[]>("/api/pillars"),
    create: (body: PillarCreate) =>
      req<Pillar>("/api/pillars", { method: "POST", body: JSON.stringify(body) }),
    update: (id: number, body: PillarUpdate) =>
      req<Pillar>(`/api/pillars/${id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    delete: (id: number) => req(`/api/pillars/${id}`, { method: "DELETE" }),
  },

  brandVoice: {
    get: () => req<BrandVoiceData>("/api/brand-voice"),
    updateRules: (rules: string) =>
      req("/api/brand-voice/rules", {
        method: "PUT",
        body: JSON.stringify({ rules }),
      }),
    addSamples: (samples: SampleInput[]) =>
      req("/api/brand-voice/samples", {
        method: "POST",
        body: JSON.stringify({ samples }),
      }),
    deleteSample: (id: number) =>
      req(`/api/brand-voice/samples/${id}`, { method: "DELETE" }),
  },

  notion: {
    initialize: () =>
      req("/api/notion/initialize", { method: "POST", body: "{}" }),
  },

  jobs: {
    get: (id: string) => req<Job>(`/api/jobs/${id}`),
  },

  research: {
    search: (keyword: string, pillar_id?: number, force_refresh?: boolean) => {
      const params = new URLSearchParams({
        keyword,
        ...(pillar_id && { pillar_id: pillar_id.toString() }),
        ...(force_refresh && { force_refresh: "true" }),
      });
      return req<SearchResponse>(`/api/research/search?${params}`, {
        method: "POST",
      });
    },
    deepResearch: (video_id: string) => {
      const params = new URLSearchParams({ video_id });
      return req<{ job_id: string }>(`/api/research/deep-research?${params}`, {
        method: "POST",
      });
    },
    getHistory: () => req<VideoHistoryItem[]>("/api/research/history"),
    getQuotaStatus: () => req<QuotaStatus>("/api/research/quota/today"),
  },

  ideas: {
    generate: (pillar_ids: number[], reference_video_ids: string[] = [], count = 10) =>
      req<GenerateIdeasResponse>("/api/ideas/generate", {
        method: "POST",
        body: JSON.stringify({ pillar_ids, reference_video_ids, count }),
      }),
    decide: (body: DecideIdeasRequest) =>
      req<{ saved: number; ids: number[] }>("/api/ideas/decide", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    list: (status?: string, pillar_id?: number) => {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (pillar_id) params.set("pillar_id", pillar_id.toString());
      const qs = params.toString();
      return req<IdeaResponse[]>(`/api/ideas${qs ? `?${qs}` : ""}`);
    },
    patch: (id: number, body: IdeaPatch) =>
      req<IdeaResponse>(`/api/ideas/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
  },

  scripts: {
    ideaOptions: () => req<IdeaOption[]>("/api/scripts/idea-options"),
    list: (idea_id?: number) => {
      const params = idea_id ? `?idea_id=${idea_id}` : "";
      return req<ScriptResponse[]>(`/api/scripts${params}`);
    },
    get: (id: number) => req<ScriptResponse>(`/api/scripts/${id}`),
    patch: (id: number, body_md: string) =>
      req<ScriptResponse>(`/api/scripts/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ body_md }),
      }),
    // SSE stream — caller handles ReadableStream manually
    generateStream: (idea_id: number, mode: ScriptMode, reference_video_ids: string[] = []) =>
      fetch(`${BASE}/api/scripts/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea_id, mode, reference_video_ids }),
      }),
  },
};
