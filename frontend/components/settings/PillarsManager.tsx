"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2, Plus, Pencil, Check, X } from "lucide-react";
import { api } from "@/lib/api";
import type { Pillar } from "@/lib/types";

export function PillarsManager() {
  const qc = useQueryClient();
  const { data: pillars = [], isLoading } = useQuery({
    queryKey: ["pillars"],
    queryFn: api.pillars.list,
  });

  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editName, setEditName] = useState("");

  const createMut = useMutation({
    mutationFn: () => api.pillars.create({ name: newName.trim(), description: newDesc.trim() || undefined }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pillars"] });
      setNewName("");
      setNewDesc("");
    },
  });

  const updateMut = useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) =>
      api.pillars.update(id, { name }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pillars"] });
      setEditing(null);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => api.pillars.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pillars"] }),
  });

  if (isLoading) return <p className="text-sm text-gray-400">Loading...</p>;

  return (
    <div className="space-y-3">
      {pillars.length === 0 && (
        <p className="text-sm text-gray-400">No pillars yet.</p>
      )}
      <ul className="space-y-1">
        {pillars.map((p: Pillar) => (
          <li key={p.id} className="flex items-center gap-2 group">
            {editing === p.id ? (
              <>
                <input
                  autoFocus
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="flex-1 border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:border-gray-500"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") updateMut.mutate({ id: p.id, name: editName });
                    if (e.key === "Escape") setEditing(null);
                  }}
                />
                <button
                  onClick={() => updateMut.mutate({ id: p.id, name: editName })}
                  className="text-gray-500 hover:text-gray-900"
                >
                  <Check size={13} />
                </button>
                <button onClick={() => setEditing(null)} className="text-gray-400 hover:text-gray-700">
                  <X size={13} />
                </button>
              </>
            ) : (
              <>
                <span className="flex-1 text-sm text-gray-800">{p.name}</span>
                {p.description && (
                  <span className="text-xs text-gray-400 truncate max-w-[160px]">{p.description}</span>
                )}
                <button
                  onClick={() => { setEditing(p.id); setEditName(p.name); }}
                  className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-gray-700"
                >
                  <Pencil size={12} />
                </button>
                <button
                  onClick={() => deleteMut.mutate(p.id)}
                  className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500"
                >
                  <Trash2 size={12} />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>

      <div className="flex gap-2 pt-1">
        <input
          placeholder="New pillar name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && newName.trim() && createMut.mutate()}
          className="flex-1 border border-gray-200 rounded px-3 py-1.5 text-sm focus:outline-none focus:border-gray-400"
        />
        <input
          placeholder="Description (optional)"
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
          className="w-48 border border-gray-200 rounded px-3 py-1.5 text-sm focus:outline-none focus:border-gray-400"
        />
        <button
          onClick={() => createMut.mutate()}
          disabled={!newName.trim() || createMut.isPending}
          className="flex items-center gap-1 px-3 py-1.5 bg-gray-900 text-white text-sm rounded disabled:opacity-40 hover:bg-gray-700"
        >
          <Plus size={13} />
          Add
        </button>
      </div>
    </div>
  );
}
