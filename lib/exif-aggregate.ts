export type ExifSample = {
  focalLengthMm?: number;
  fNumber?: number;
  iso?: number;
  make?: string;
  model?: string;
};

export type BucketCount = { label: string; count: number };

function roundFocal(mm: number): string {
  if (mm < 20) return `${Math.round(mm)}mm`;
  if (mm < 100) return `${Math.round(mm / 5) * 5}mm`;
  return `${Math.round(mm / 10) * 10}mm`;
}

export function aggregateExif(samples: ExifSample[]) {
  const focalBuckets = new Map<string, number>();
  const isoBuckets = new Map<string, number>();
  const fBuckets = new Map<string, number>();
  const cameraBuckets = new Map<string, number>();

  let focalSum = 0;
  let focalCount = 0;
  let isoSum = 0;
  let isoCount = 0;

  for (const s of samples) {
    if (s.focalLengthMm != null && Number.isFinite(s.focalLengthMm)) {
      const label = roundFocal(s.focalLengthMm);
      focalBuckets.set(label, (focalBuckets.get(label) ?? 0) + 1);
      focalSum += s.focalLengthMm;
      focalCount += 1;
    }
    if (s.iso != null && Number.isFinite(s.iso)) {
      const label = String(Math.round(s.iso));
      isoBuckets.set(label, (isoBuckets.get(label) ?? 0) + 1);
      isoSum += s.iso;
      isoCount += 1;
    }
    if (s.fNumber != null && Number.isFinite(s.fNumber)) {
      const label = `f/${Number(s.fNumber.toFixed(1))}`;
      fBuckets.set(label, (fBuckets.get(label) ?? 0) + 1);
    }
    const cam =
      s.make || s.model
        ? [s.make, s.model].filter(Boolean).join(" ").trim()
        : "";
    if (cam) {
      cameraBuckets.set(cam, (cameraBuckets.get(cam) ?? 0) + 1);
    }
  }

  const toSorted = (m: Map<string, number>): BucketCount[] =>
    [...m.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);

  return {
    total: samples.length,
    withFocal: focalCount,
    withIso: isoCount,
    avgFocalMm: focalCount ? focalSum / focalCount : null,
    avgIso: isoCount ? isoSum / isoCount : null,
    focal: toSorted(focalBuckets),
    iso: toSorted(isoBuckets),
    aperture: toSorted(fBuckets),
    cameras: toSorted(cameraBuckets),
  };
}
