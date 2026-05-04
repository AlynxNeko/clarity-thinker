"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader, ChevronLeft } from "lucide-react";
import { api } from "@/lib/api";
import type { Job, DeepResearchResponse } from "@/lib/types";

export default function DeepResearchPage() {
  const params = useParams();
  const router = useRouter();
  const videoId = params.videoId as string;

  const [job, setJob] = useState<Job | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<DeepResearchResponse | null>(null);
  const [pollCount, setPollCount] = useState(0);

  const startDeepResearch = async () => {
    setLoading(true);
    setError("");
    try {
      const { job_id } = await api.research.deepResearch(videoId);
      setJobId(job_id);
      setPollCount(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start research");
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!jobId) return;

    const poll = async () => {
      try {
        const jobData = await api.jobs.get(jobId);
        setJob(jobData);
        setPollCount((c) => c + 1);

        if (jobData.status === "done") {
          if (jobData.result_json) {
            setResult(JSON.parse(jobData.result_json));
          }
          setLoading(false);
        } else if (jobData.status === "error") {
          setError(jobData.error || "Job failed");
          setLoading(false);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to check job status");
        setLoading(false);
      }
    };

    const interval = setInterval(poll, 2000);
    poll();
    return () => clearInterval(interval);
  }, [jobId]);

  return (
    <div className="max-w-4xl">
      <button
        onClick={() => router.back()}
        className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 mb-6"
      >
        <ChevronLeft size={16} />
        Back
      </button>

      {!jobId && (
        <div className="bg-white rounded border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Deep Research: {videoId}
          </h2>
          <p className="text-sm text-gray-600 mb-4">
            Analyze transcript structure, hot moments, and engagement metrics.
          </p>
          <button
            onClick={startDeepResearch}
            disabled={loading}
            className="px-4 py-2 bg-gray-900 text-white rounded text-sm font-medium disabled:opacity-50 hover:bg-gray-800 transition-colors flex items-center gap-2"
          >
            {loading && <Loader size={14} className="animate-spin" />}
            Start Deep Research
          </button>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded text-sm text-red-700">
          {error}
        </div>
      )}

      {job && job.status !== "done" && (
        <div className="bg-white rounded border border-gray-200 p-6 mb-6">
          <div className="flex items-center gap-3 mb-4">
            <Loader size={16} className="animate-spin" />
            <span className="font-medium text-gray-900">
              {job.progress_msg || `Research in progress (${job.progress_pct}%)`}
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-gray-900 h-2 rounded-full transition-all"
              style={{ width: `${job.progress_pct}%` }}
            />
          </div>
        </div>
      )}

      {result && (
        <div className="space-y-6">
          <div className="bg-white rounded border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              {result.title}
            </h3>

            {result.transcript_available ? (
              <div className="space-y-4">
                {result.structure && (
                  <div>
                    <h4 className="font-medium text-gray-900 mb-2">
                      Transcript Structure
                    </h4>
                    <div className="space-y-2 text-sm text-gray-700">
                      {result.structure.hook && (
                        <div>
                          <p className="font-medium text-gray-600">Hook:</p>
                          <p className="text-gray-700">
                            {result.structure.hook}
                            {result.structure.hook_end_time && (
                              <span className="text-gray-500 ml-2">
                                (0–{result.structure.hook_end_time}s)
                              </span>
                            )}
                          </p>
                        </div>
                      )}
                      {result.structure.payoff && (
                        <div>
                          <p className="font-medium text-gray-600">Payoff:</p>
                          <p className="text-gray-700">{result.structure.payoff}</p>
                        </div>
                      )}
                      {result.structure.cta && (
                        <div>
                          <p className="font-medium text-gray-600">CTA:</p>
                          <p className="text-gray-700">{result.structure.cta}</p>
                        </div>
                      )}
                      {result.structure.pivots && result.structure.pivots.length > 0 && (
                        <div>
                          <p className="font-medium text-gray-600">Pivots:</p>
                          <ul className="list-disc list-inside text-gray-700">
                            {result.structure.pivots.map((p: any, i: number) => (
                              <li key={i}>
                                {p.timestamp && <span className="text-gray-500 text-xs">{String(p.timestamp)}</span>}
                                {p.description && <span className="ml-2">{String(p.description)}</span>}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {result.hot_moments && result.hot_moments.length > 0 && (
                  <div>
                    <h4 className="font-medium text-gray-900 mb-2">Hot Moments</h4>
                    <div className="space-y-2">
                      {result.hot_moments.map((moment, i) => (
                        <div key={i} className="p-2 bg-gray-50 rounded text-sm">
                          <p className="font-medium text-gray-900">
                            {moment.timestamp}{" "}
                            <span className="text-gray-500 text-xs">
                              ({moment.comment_count} comments)
                            </span>
                          </p>
                          <p className="text-gray-700">{moment.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 bg-yellow-50 rounded text-sm text-yellow-700">
                Transcript unavailable. Showing engagement metrics and comments.
              </div>
            )}
          </div>

          {result.engagement_stats && (
            <div className="bg-white rounded border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Engagement Stats
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 bg-gray-50 rounded">
                  <p className="text-xs text-gray-600 mb-1">Avg Views</p>
                  <p className="text-lg font-semibold text-gray-900">
                    {(result.engagement_stats.avg_views / 1000).toFixed(1)}k
                  </p>
                </div>
                <div className="p-3 bg-gray-50 rounded">
                  <p className="text-xs text-gray-600 mb-1">Like Ratio</p>
                  <p className="text-lg font-semibold text-gray-900">
                    {(result.engagement_stats.like_ratio * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="p-3 bg-gray-50 rounded">
                  <p className="text-xs text-gray-600 mb-1">Comment Ratio</p>
                  <p className="text-lg font-semibold text-gray-900">
                    {(result.engagement_stats.comment_ratio * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="p-3 bg-gray-50 rounded">
                  <p className="text-xs text-gray-600 mb-1">vs Channel Avg</p>
                  <p className="text-lg font-semibold text-gray-900">
                    {result.engagement_stats.video_vs_avg_multiplier.toFixed(1)}x
                  </p>
                </div>
              </div>
            </div>
          )}

          {result.top_comments && result.top_comments.length > 0 && (
            <div className="bg-white rounded border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Top Comments
              </h3>
              <div className="space-y-3">
                {result.top_comments.slice(0, 5).map((comment: any, i: number) => (
                  <div key={i} className="p-3 bg-gray-50 rounded border border-gray-200">
                    <div className="flex items-start justify-between mb-2">
                      <p className="font-medium text-gray-900 text-sm">
                        {comment.author}
                      </p>
                      <span className="text-xs text-gray-500">
                        {comment.likes} likes
                      </span>
                    </div>
                    <p className="text-gray-700 text-sm mb-1">{comment.text}</p>
                    <p className="text-xs text-gray-500">
                      {new Date(comment.published_at).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
