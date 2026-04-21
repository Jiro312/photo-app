type Props = {
  model?: string | null;
  specs: string;
  size?: "sm" | "md";
};

export function PolaroidCaption({ model, specs, size = "sm" }: Props) {
  if (!model && !specs) return null;
  const modelCls = size === "md" ? "text-[11px]" : "text-[9px]";
  const specsCls = size === "md" ? "text-[10px]" : "text-[8px]";
  return (
    <div className="flex w-full flex-col items-center gap-0.5">
      {model && (
        <p className={`w-full truncate text-center text-[#444] ${modelCls}`}>
          Shot on <strong>{model}</strong>
        </p>
      )}
      {specs && (
        <p className={`w-full truncate text-center font-mono text-[#999] tabular-nums ${specsCls}`}>
          {specs}
        </p>
      )}
    </div>
  );
}

export function buildSpecs(p: {
  focal_length_mm?: number | null;
  f_number?: number | null;
  shutter_speed?: string | null;
  iso?: number | null;
}): string {
  return [
    p.focal_length_mm != null ? `${p.focal_length_mm}mm` : null,
    p.f_number != null ? `f/${p.f_number}` : null,
    p.shutter_speed ?? null,
    p.iso != null ? `ISO${p.iso}` : null,
  ].filter(Boolean).join("  ");
}
