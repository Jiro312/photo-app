"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Loader2, Send, Trash2, X } from "lucide-react";
import { getComments, addComment, deleteComment, type Comment } from "@/app/actions/comments";

export function CommentSheet({
  photoId,
  myProfileId,
  onClose,
  onCountChange,
  zIndex = 50,
}: {
  photoId: string;
  myProfileId: string | null;
  onClose: () => void;
  onCountChange?: (n: number) => void;
  zIndex?: number;
}) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    getComments(photoId).then((list) => {
      if (!cancelled) { setComments(list); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [photoId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || submitting || !myProfileId) return;
    setSubmitting(true);
    const result = await addComment(photoId, text);
    if (result.comment) {
      const next = [...comments, result.comment];
      setComments(next);
      onCountChange?.(next.length);
      setText("");
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
    setSubmitting(false);
  }

  async function handleDelete(commentId: string) {
    await deleteComment(commentId);
    const next = comments.filter((c) => c.id !== commentId);
    setComments(next);
    onCountChange?.(next.length);
  }

  return (
    <div
      className="fixed inset-0 flex flex-col justify-end md:left-[72px]"
      style={{ zIndex }}
    >
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative flex max-h-[70vh] flex-col rounded-t-2xl border-t border-white/10 bg-[#121214]">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h3 className="text-sm font-semibold text-[#ece8e1]">コメント</h3>
          <button type="button" onClick={onClose}>
            <X className="h-4 w-4 text-[#7a756d] transition hover:text-[#ece8e1]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 px-4 py-3">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-[#7a756d]" />
            </div>
          ) : comments.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#7a756d]">まだコメントがありません</p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="flex gap-3">
                <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full bg-[#1d1d22]">
                  {c.author.avatar_url ? (
                    <Image src={c.author.avatar_url} alt="" fill className="object-cover" sizes="32px" unoptimized />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-xs text-[#7a756d]">
                      {c.author.display_name?.[0]?.toUpperCase() ?? "?"}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs font-medium text-[#ece8e1]">
                      {c.author.display_name ?? c.author.username ?? "—"}
                    </span>
                    <span className="text-[10px] text-[#7a756d]">
                      {new Date(c.created_at).toLocaleDateString("ja-JP")}
                    </span>
                  </div>
                  <p className="mt-0.5 break-words text-sm text-[#ece8e1]">{c.body}</p>
                </div>
                {myProfileId === c.author.id && (
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    className="shrink-0 text-[#7a756d] transition hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {myProfileId ? (
          <form onSubmit={handleSubmit} className="flex gap-2 border-t border-white/10 px-4 py-3">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="コメントを追加..."
              maxLength={500}
              className="flex-1 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-[#ece8e1] placeholder-[#7a756d] outline-none focus:border-white/30"
            />
            <button
              type="submit"
              disabled={!text.trim() || submitting}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d4b16a] text-[#0a0a0b] transition disabled:opacity-40"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        ) : (
          <div className="border-t border-white/10 px-4 py-3 text-center">
            <Link href="/sign-in" className="text-xs text-[#d4b16a] hover:underline">
              ログインしてコメントする
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
