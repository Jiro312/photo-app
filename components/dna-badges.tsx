import { computeDna, type PhotoForDna } from "@/lib/shooting-dna";

type Props = {
  photos: PhotoForDna[];
};

export function DnaBadges({ photos }: Props) {
  const tags = computeDna(photos);
  if (tags.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <span
          key={tag.key}
          title={tag.description}
          className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] text-[#b8b3ab] transition hover:border-white/20 hover:text-[#ece8e1]"
        >
          <span>{tag.emoji}</span>
          <span>{tag.label}</span>
        </span>
      ))}
    </div>
  );
}
