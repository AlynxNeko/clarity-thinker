"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Loader, Check, Clock, AlertCircle } from "lucide-react";
import { api } from "@/lib/api";
import type { VideoSearchResult, Pillar, QuotaStatus, VideoHistoryItem } from "@/lib/types";

export default function ResearchPage() {
  const [tab, setTab] = useState<"search" | "history">("search");
  const [keyword, setKeyword] = useState("");
  const [pillarId, setPillarId] = useState<number | undefined>();
  const [pillars, setPillars] = useState<Pillar[]>([]);
  const [results, setResults] = useState<VideoSearchResult[]>([]);
  const [history, setHistory] = useState<VideoHistoryItem[]>([]);
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [quotaCost, setQuotaCost] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadData = async () => {
      try {
        const [pillarsData, quotaData, historyData] = await Promise.all([
          api.pillars.list(),
          api.research.getQuotaStatus(),
          api.research.getHistory(),
        ]);
        setPillars(pillarsData);
        setQuota(quotaData);
        setHistory(historyData);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load data");
      }
    };
    loadData();
  }, []);

  const loadHistory = async () => {
    setHistoryLoading(true);
    try {
      const historyData = await api.research.getHistory();
      setHistory(historyData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load history");
    } finally {
      setHistoryLoading(false);
    }
  };

  const getStatusBadge = (status: string | null) => {
    if (status === "done") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-50 text-green-700 text-xs rounded font-medium">
          <Check size={12} /> Done
        </span>
      );
    } else if (status === "pending") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 text-blue-700 text-xs rounded font-medium">
          <Clock size={12} /> Pending
        </span>
      );
    } else if (status === "error") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-50 text-red-700 text-xs rounded font-medium">
          <AlertCircle size={12} /> Error
        </span>
      );
    }
    return (
      <span className="text-xs text-gray-500">Not researched</span>
    );
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyword.trim()) return;

    setLoading(true);
    setError("");
    try {
      const response = await api.research.search(keyword, pillarId);
      setResults(response.videos);
      setFromCache(response.from_cache);
      setQuotaCost(response.quota_cost);
      setQuota((prev) =>
        prev ? { ...prev, remaining: response.quota_remaining } : null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-4">
          Research Similar Content
        </h1>
        <p className="text-sm text-gray-600 mb-4">
          Search YouTube for videos and analyze competitor content
        </p>

        {/* Tab Switcher */}
        <div className="flex gap-2 border-b border-gray-200">
          <button
            onClick={() => setTab("search")}
            className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
              tab === "search"
                ? "border-gray-900 text-gray-900"
                : "border-transparent text-gray-600 hover:text-gray-900"
            }`}
          >
            Search
          </button>
          <button
            onClick={() => { setTab("history"); loadHistory(); }}
            className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
              tab === "history"
                ? "border-gray-900 text-gray-900"
                : "border-transparent text-gray-600 hover:text-gray-900"
            }`}
          >
            History ({history.length})
          </button>
        </div>
      </div>

      {tab === "search" && (
        <>
      <form onSubmit={handleSearch} className="mb-8 p-4 bg-white rounded border border-gray-200">
        <div className="flex gap-3 items-end">
          <div className="flex-1">
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Keyword
            </label>
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="e.g., productivity systems"
              className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-gray-200"
            />
          </div>
          <div className="w-40">
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Pillar
            </label>
            <select
              value={pillarId || ""}
              onChange={(e) =>
                setPillarId(e.target.value ? parseInt(e.target.value) : undefined)
              }
              className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-gray-200"
            >
              <option value="">Any pillar</option>
              {pillars.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={loading || !keyword.trim()}
            className="px-4 py-2 bg-gray-900 text-white rounded text-sm font-medium disabled:opacity-50 hover:bg-gray-800 transition-colors flex items-center gap-2"
          >
            {loading && <Loader size={14} className="animate-spin" />}
            Search
          </button>
        </div>
      </form>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded text-sm text-red-700">
          {error}
        </div>
      )}

      {quota && (
        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded text-sm">
          <div className="flex justify-between items-center">
            <span className="text-blue-900">
              Quota: {quota.remaining} / {quota.limit} units remaining
            </span>
            {quotaCost > 0 && (
              <span className="text-blue-700">
                Last search cost: {quotaCost} units
                {fromCache && " (cached)"}
              </span>
            )}
          </div>
        </div>
      )}

      {results.length > 0 && (
        <div className="bg-white rounded border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">
                    Video
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-gray-700">
                    Channel
                  </th>
                  <th className="px-4 py-3 text-right font-medium text-gray-700">
                    Subscribers
                  </th>
                  <th className="px-4 py-3 text-right font-medium text-gray-700">
                    Views
                  </th>
                  <th className="px-4 py-3 text-center font-medium text-gray-700">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {results.map((video) => (
                  <tr key={video.video_id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="max-w-xs">
                        <p className="font-medium text-gray-900 text-sm">
                          {video.title}
                        </p>
                        {video.published_at && (
                          <p className="text-xs text-gray-500">
                            {new Date(video.published_at).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {video.channel_title}
                    </td>
                    <td className="px-4 py-3 text-right text-sm text-gray-600">
                      {video.subscriber_count
                        ? (video.subscriber_count / 1000).toFixed(0) + "k"
                        : "-"}
                    </td>
                    <td className="px-4 py-3 text-right text-sm text-gray-600">
                      {video.view_count
                        ? (video.view_count / 1000).toFixed(0) + "k"
                        : "-"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Link
                        href={`/research/${video.video_id}`}
                        className="text-xs font-medium text-blue-600 hover:text-blue-800"
                      >
                        Deep Research
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && results.length === 0 && !error && keyword && (
        <div className="text-center py-12 text-gray-500">
          <p className="text-sm">No results. Try a different keyword or pillar.</p>
        </div>
      )}

      {!loading && results.length === 0 && !keyword && (
        <div className="text-center py-12 text-gray-500">
          <p className="text-sm">Enter a keyword and search to see results</p>
        </div>
      )}
        </>
      )}

      {tab === "history" && (
        <>
          {historyLoading && (
            <div className="flex items-center justify-center py-12">
              <Loader size={20} className="animate-spin text-gray-600" />
            </div>
          )}

          {!historyLoading && history.length === 0 && (
            <div className="text-center py-12 text-gray-500">
              <p className="text-sm">No research history yet</p>
            </div>
          )}

          {!historyLoading && history.length > 0 && (
            <div className="bg-white rounded border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium text-gray-700">Video</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-700">Channel</th>
                      <th className="px-4 py-3 text-right font-medium text-gray-700">Views</th>
                      <th className="px-4 py-3 text-center font-medium text-gray-700">Status</th>
                      <th className="px-4 py-3 text-center font-medium text-gray-700">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {history.map((video) => (
                      <tr key={video.video_id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <div className="max-w-xs">
                            <p className="font-medium text-gray-900 text-sm">{video.title}</p>
                            {video.published_at && (
                              <p className="text-xs text-gray-500">
                                {new Date(video.published_at).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">{video.channel_title}</td>
                        <td className="px-4 py-3 text-right text-sm text-gray-600">
                          {video.view_count ? (video.view_count / 1000).toFixed(0) + "k" : "-"}
                        </td>
                        <td className="px-4 py-3 text-center">{getStatusBadge(video.deep_research_status)}</td>
                        <td className="px-4 py-3 text-center">
                          <Link
                            href={`/research/${video.video_id}`}
                            className="text-xs font-medium text-blue-600 hover:text-blue-800"
                          >
                            {video.deep_research_status === "done" ? "View" : "Research"}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
