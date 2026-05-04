"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export function NotionInitButton() {
  const qc = useQueryClient();
  const { data: status } = useQuery({
    queryKey: ["settings-status"],
    queryFn: api.settings.status,
  });

  const mutation = useMutation({
    mutationFn: api.notion.initialize,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings-status"] }),
  });

  const canInit =
    status?.notion_token.is_set && status?.notion_parent_page_id.is_set;

  return (
    <div className="space-y-2">
      {status?.notion_dbs_initialized ? (
        <p className="text-sm text-green-600">
          Notion databases initialized.
        </p>
      ) : (
        <p className="text-sm text-gray-500">
          Creates three databases under your parent page: Ideas, Approved Scripts, Repurposing.
        </p>
      )}
      <button
        onClick={() => mutation.mutate()}
        disabled={!canInit || mutation.isPending}
        title={!canInit ? "Set Notion token and parent page ID first" : undefined}
        className="px-4 py-1.5 bg-gray-900 text-white text-sm rounded disabled:opacity-40 hover:bg-gray-700"
      >
        {mutation.isPending
          ? "Initializing..."
          : status?.notion_dbs_initialized
          ? "Re-initialize Notion DBs"
          : "Initialize Notion DBs"}
      </button>
      {mutation.isError && (
        <p className="text-xs text-red-500">
          {(mutation.error as Error).message}
        </p>
      )}
      {!canInit && (
        <p className="text-xs text-gray-400">
          Requires Notion token and parent page ID to be set above.
        </p>
      )}
    </div>
  );
}
