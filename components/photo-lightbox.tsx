"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Eye, EyeOff, Heart, Link2, Loader2, MessageCircle, MoreHorizontal, Pencil, Share2, Trash2, X } from "lucide-react";
import { PolaroidCaption } from "@/components/polaroid-caption";
import { CommentSheet } from "@/components/comment-sheet";
import { togglePick } from "@/app/actions/pick";
import { toggleFollow } from "@/app/actions/follow";
import { getPhotoActions } from "@/app/actions/interactions";

function PosterAvatar({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  if (avatarUrl) {
    return <Image src={avatarUrl} alt={name} width={24} height={24} className="rounded-full object-cover" unoptimized />;
  }
  return (
    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#e8e4df] text-[10px] font-medium text-[#555]">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

const CARD_PAD_H = 24;
const REF_IMG_W = 480 - CARD_PAD_H;
const REF_IMG_H = Math.round(REF_IMG_W * (4 / 3));

function useLightboxDims(w: number | null | undefined, h: number | null | undefined) {
  const [dims, setDims] = useState({ imgW: REF_IMG_W, imgH: REF_IMG_H });

  useEffect(() => {
    const calc = () => {
      const ratio = w && h ? h / w : 4 / 3;
      const maxImgW = Math.min(window.innerWidth * 0.90, 900) - CARD_PAD_H;
      let imgH = REF_IMG_H;
      let imgW = Math.round(imgH / ratio);
      if (imgW > maxImgW) {
        imgW = Math.round(maxImgW);
        imgH = Math.round(imgW * ratio);
      }
      setDims({ imgW, imgH });
    };
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, [w, h]);

  return dims;
}

export type LightboxPhoto = {
  id: string;
  imageUrl: string | null;
  title: string | null;
  camera_model: string | null;
  specs: string;
  isPublic?: boolean;
  width?: number | null;
  height?: number | null;
  posterName?: string | null;
  posterAvatarUrl?: string | null;
  posterId?: string | null;
};

type Props = {
  photos: LightboxPhoto[];
  index: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onDelete?: (id: string) => Promise<void>;
  onEdit?: (id: string) => void;
  onToggleVisibility?: (id: string, isPublic: boolean) => Promise<void>;
};

export function PhotoLightbox({ photos, index, onClose, onPrev, onNext, onDelete, onEdit, onToggleVisibility }: Props) {
  const p = photos[index];
  const { imgW, imgH } = useLightboxDims(p.width, p.height);
  const cardW = imgW + CARD_PAD_H;

  // Own-photo menu state
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [togglingVis, setTogglingVis] = useState(false);
  const [showControls, setShowControls] = useState(true);

  // Social action state
  const [myProfileId, setMyProfileId] = useState<string | null>(null);
  const [picked, setPicked] = useState(false);
  const [pickCount, setPickCount] = useState(0);
  const [following, setFollowing] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [actionsLoading, setActionsLoading] = useState(false);
  const [showComments, setShowComments] = useState(false);

  const showMenu = !!onDelete || !!onEdit || !!onToggleVisibility;
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    const shareUrl = p.posterId
      ? `${window.location.origin}/u/${p.posterId}`
      : (p.imageUrl ?? window.location.href);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: p.title ?? "P1cks", url: shareUrl });
      } catch {
        // user cancelled — do nothing
      }
    } else {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  // Reset UI on photo change
  useEffect(() => {
    setMenuOpen(false);
    setConfirmDelete(false);
    setShowControls(true);
    setShowComments(false);
  }, [index]);

  // Fetch social actions on photo change
  const photoId = p?.id;
  const posterId = p?.posterId;
  useEffect(() => {
    if (!photoId) return;
    setActionsLoading(true);
    getPhotoActions(photoId, posterId ?? undefined).then((result) => {
      setMyProfileId(result.myProfileId);
      setPicked(result.isPicked);
      setPickCount(result.pickCount);
      setFollowing(result.isFollowing);
      setCommentCount(result.commentCount);
      setActionsLoading(false);
    });
  }, [photoId, posterId]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showComments) { setShowComments(false); return; }
        if (menuOpen || confirmDelete) { setMenuOpen(false); setConfirmDelete(false); return; }
        onClose();
      }
      if (e.key === "ArrowLeft") onPrev();
      if (e.key === "ArrowRight") onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onPrev, onNext, menuOpen, confirmDelete, showComments]);

  async function handlePick() {
    if (!myProfileId) return;
    const newPicked = !picked;
    setPicked(newPicked);
    setPickCount((c) => newPicked ? c + 1 : Math.max(0, c - 1));
    const result = await togglePick(p.id);
    if (!result.error) {
      setPicked(result.picked);
      setPickCount(result.count);
    } else {
      setPicked(!newPicked);
      setPickCount(pickCount);
    }
  }

  async function handleFollow() {
    if (!myProfileId || !p.posterId) return;
    const result = await toggleFollow(p.posterId);
    if (!result.error) setFollowing(result.following);
  }

  const canFollow = !!(myProfileId && p.posterId && p.posterId !== myProfileId);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      {/* CommentSheet */}
      {showComments && (
        <CommentSheet
          photoId={p.id}
          myProfileId={myProfileId}
          onClose={() => setShowComments(false)}
          onCountChange={setCommentCount}
          zIndex={250}
        />
      )}

      {/* 閉じるボタン */}
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 rounded-full bg-black/50 p-2 text-white transition hover:bg-black/70"
        aria-label="閉じる"
      >
        <X className="h-5 w-5" />
      </button>

      {/* カード＋アクションバー */}
      <div className="flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>

        {/* ポラロイドカード */}
        <div
          className="group/card relative bg-white p-3 pb-5 shadow-2xl"
          style={{ width: cardW }}
          onClick={() => setShowControls((s) => !s)}
        >
          {/* 左矢印 */}
          {index > 0 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onPrev(); }}
              aria-label="前の写真"
              className={`absolute -left-5 top-1/2 z-10 -translate-y-1/2 transition-opacity duration-150 ${showControls ? "opacity-100" : "opacity-0 md:group-hover/card:opacity-100"}`}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white shadow-lg hover:bg-black/80">
                <ChevronLeft className="h-6 w-6" />
              </span>
            </button>
          )}

          {/* 右矢印 */}
          {index < photos.length - 1 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onNext(); }}
              aria-label="次の写真"
              className={`absolute -right-5 top-1/2 z-10 -translate-y-1/2 transition-opacity duration-150 ${showControls ? "opacity-100" : "opacity-0 md:group-hover/card:opacity-100"}`}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white shadow-lg hover:bg-black/80">
                <ChevronRight className="h-6 w-6" />
              </span>
            </button>
          )}

          {/* プリロード */}
          <div aria-hidden style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
            {photos[index - 1]?.imageUrl && (
              <div style={{ position: "relative", width: 1, height: 1 }}>
                <Image src={photos[index - 1].imageUrl!} alt="" fill sizes="480px" />
              </div>
            )}
            {photos[index + 1]?.imageUrl && (
              <div style={{ position: "relative", width: 1, height: 1 }}>
                <Image src={photos[index + 1].imageUrl!} alt="" fill sizes="480px" />
              </div>
            )}
          </div>

          {/* 画像 */}
          <div key={p.id} className="group/img relative overflow-hidden bg-[#e8e4df]" style={{ width: imgW, height: imgH }}>
            {p.imageUrl ? (
              <Image src={p.imageUrl} alt={p.title ?? "photo"} fill sizes="480px" className="object-cover" priority />
            ) : (
              <div className="flex h-full items-center justify-center text-[#aaa]">—</div>
            )}

            {/* 3点ドット（オーナー操作） */}
            {showMenu && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setMenuOpen((o) => !o); setConfirmDelete(false); }}
                className={`absolute right-2 top-2 z-10 rounded-full bg-black/50 p-1.5 text-white transition-opacity hover:bg-black/70 ${showControls ? "opacity-100" : "opacity-0 md:group-hover/img:opacity-100"}`}
                aria-label="メニュー"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* ドロップダウンメニュー */}
          {showMenu && menuOpen && !confirmDelete && (
            <>
              <div className="fixed inset-0 z-[10]" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-5 top-5 z-[20] min-w-[140px] overflow-hidden rounded-xl border border-black/10 bg-white shadow-xl">
                {onEdit && (
                  <button type="button" onClick={() => { setMenuOpen(false); onEdit(p.id); }}
                    className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-xs text-[#333] hover:bg-[#f5f5f5]">
                    <Pencil className="h-3.5 w-3.5" />編集
                  </button>
                )}
                {onToggleVisibility && (
                  <button type="button" disabled={togglingVis}
                    onClick={async () => { setMenuOpen(false); setTogglingVis(true); await onToggleVisibility(p.id, !p.isPublic); setTogglingVis(false); }}
                    className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-xs text-[#333] hover:bg-[#f5f5f5] disabled:opacity-50">
                    {togglingVis ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : p.isPublic ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {p.isPublic ? "非公開にする" : "公開にする"}
                  </button>
                )}
                {onDelete && (
                  <button type="button" onClick={() => { setMenuOpen(false); setConfirmDelete(true); }}
                    className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-xs text-red-500 hover:bg-red-50">
                    <Trash2 className="h-3.5 w-3.5" />削除
                  </button>
                )}
              </div>
            </>
          )}

          {/* 削除確認 */}
          {showMenu && confirmDelete && (
            <div className="absolute right-5 top-5 z-[20] rounded-xl border border-black/10 bg-white p-3 shadow-xl">
              <p className="mb-3 text-xs font-medium text-[#333]">この写真を削除しますか？</p>
              <div className="flex gap-2">
                <button type="button" disabled={deleting}
                  onClick={async () => { setDeleting(true); await onDelete!(p.id); setDeleting(false); setConfirmDelete(false); }}
                  className="flex items-center gap-1 rounded bg-red-500 px-3 py-1.5 text-[10px] font-medium text-white hover:bg-red-600 disabled:opacity-50">
                  {deleting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}削除する
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)}
                  className="rounded border border-black/10 px-3 py-1.5 text-[10px] text-[#666] hover:bg-[#f5f5f5]">
                  キャンセル
                </button>
              </div>
            </div>
          )}

          {/* キャプション */}
          <div className="mt-3 flex flex-col items-center gap-1 px-1">
            {p.title && <p className="text-center text-sm font-medium text-[#333]">{p.title}</p>}
            <PolaroidCaption model={p.camera_model} specs={p.specs} size="md" />
          </div>
        </div>

        {/* アクションバー */}
        <div style={{ width: cardW }} className="flex items-center justify-between px-1">
          {/* 投稿者 + フォロー */}
          <div className="flex items-center gap-2">
            {p.posterId ? (
              <Link
                href={`/u/${p.posterId}`}
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-2 rounded-full px-2 py-1 transition hover:bg-white/10"
              >
                <PosterAvatar name={p.posterName ?? "?"} avatarUrl={p.posterAvatarUrl ?? null} />
                <span className="text-sm text-[#ece8e1]">{p.posterName}</span>
              </Link>
            ) : null}
            {canFollow && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleFollow(); }}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  following
                    ? "border-white/15 text-[#7a756d] hover:border-red-400/30 hover:text-red-300"
                    : "border-[rgba(212,177,106,0.4)] text-[#d4b16a] hover:border-[rgba(212,177,106,0.7)]"
                }`}
              >
                {following ? "フォロー中" : "フォロー"}
              </button>
            )}
          </div>

          {/* シェア + コメント + Pick */}
          <div className="flex items-center gap-2">
            {/* シェアボタン */}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); void handleShare(); }}
              title={copied ? "コピーしました" : "シェア"}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#7a756d] transition hover:bg-white/20 hover:text-[#ece8e1]"
            >
              {copied ? <Link2 className="h-5 w-5 text-[#d4b16a]" /> : <Share2 className="h-5 w-5" />}
            </button>

            {actionsLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#7a756d]" />
            ) : (
              <>
                <div className="flex flex-col items-center gap-0.5">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setShowComments(true); }}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#7a756d] transition hover:bg-white/20 hover:text-[#ece8e1]"
                  >
                    <MessageCircle className="h-5 w-5" />
                  </button>
                  {commentCount > 0 && <span className="text-xs text-[#7a756d]">{commentCount}</span>}
                </div>

                <div className="flex flex-col items-center gap-0.5">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handlePick(); }}
                    disabled={!myProfileId}
                    className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                      picked ? "bg-red-500/20 text-red-400" : "bg-white/10 text-[#7a756d] hover:bg-white/20 hover:text-[#ece8e1]"
                    } disabled:opacity-40`}
                  >
                    <Heart className={`h-5 w-5 transition-transform ${picked ? "fill-red-400 scale-110" : ""}`} />
                  </button>
                  {pickCount > 0 && <span className="text-xs text-[#7a756d]">{pickCount}</span>}
                </div>
              </>
            )}
          </div>
        </div>

        {/* インジケーター */}
        <p className="text-xs text-white/60">{index + 1} / {photos.length}</p>
      </div>
    </div>
  );
}
