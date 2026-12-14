import axios from 'axios';

const DAY_MS = 86_400_000;

interface PypiProjectJson {
  releases: Record<
    string,
    Array<{
      upload_time_iso_8601: string;
      yanked: boolean;
    }>
  >;
}

interface Pep440Version {
  epoch: number;
  release: number[];
  pre: [number, number] | null;
  post: number | null;
  dev: number | null;
  local: boolean;
}

const PEP440 =
  /^v?(?:(\d+)!)?(\d+(?:\.\d+)*)(?:[-_.]?(alpha|beta|preview|pre|rc|a|b|c)[-_.]?(\d*))?(?:-(\d+)|[-_.]?(?:post|rev|r)[-_.]?(\d*))?(?:[-_.]?dev[-_.]?(\d*))?(\+[a-z0-9]+(?:[-_.][a-z0-9]+)*)?$/i;

const PRE_RANK: Record<string, number> = { a: 0, alpha: 0, b: 1, beta: 1 };

export function parsePep440(version: string): Pep440Version | null {
  const m = PEP440.exec(version.trim());
  if (!m) {
    return null;
  }
  const [, epoch, release, preLabel, preNum, postImplicit, postNum, devNum, local] = m;
  return {
    epoch: Number(epoch ?? 0),
    release: release.split('.').map(Number),
    // c, rc, pre and preview all normalize to rc
    pre: preLabel ? [PRE_RANK[preLabel.toLowerCase()] ?? 2, Number(preNum || 0)] : null,
    post:
      postImplicit !== undefined
        ? Number(postImplicit)
        : postNum !== undefined
          ? Number(postNum || 0)
          : null,
    dev: devNum !== undefined ? Number(devNum || 0) : null,
    local: local !== undefined,
  };
}

export function isStablePep440(version: string): boolean {
  const v = parsePep440(version);
  return v !== null && v.pre === null && v.dev === null && !v.local;
}

/** PEP 440 ordering; NaN when either side is not a valid version. */
export function comparePep440(a: string, b: string): number {
  const va = parsePep440(a);
  const vb = parsePep440(b);
  if (!va || !vb) {
    return NaN;
  }
  if (va.epoch !== vb.epoch) {
    return va.epoch - vb.epoch;
  }
  for (let i = 0; i < Math.max(va.release.length, vb.release.length); i++) {
    const diff = (va.release[i] ?? 0) - (vb.release[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  // A dev release of a final version (1.0.dev1) sorts before its pre-releases.
  const preKey = (v: Pep440Version): [number, number] =>
    v.pre ?? (v.dev !== null && v.post === null ? [-1, 0] : [Infinity, 0]);
  const [pa, pb] = [preKey(va), preKey(vb)];
  if (pa[0] !== pb[0]) {
    return pa[0] < pb[0] ? -1 : 1;
  }
  if (pa[1] !== pb[1]) {
    return pa[1] - pb[1];
  }
  const postDiff = (va.post ?? -1) - (vb.post ?? -1);
  if (postDiff !== 0) {
    return postDiff;
  }
  const [da, db] = [va.dev ?? Infinity, vb.dev ?? Infinity];
  return da === db ? 0 : da < db ? -1 : 1;
}

export class PypiService {
  private readonly _baseUrl = 'https://pypi.org/pypi';

  /**
   * Highest stable, non-yanked release whose first file was uploaded at least
   * `minAgeDays` ago. `null` when none qualifies or the lookup fails.
   */
  async getLatestStableVersion(packageName: string, minAgeDays: number): Promise<string | null> {
    try {
      const { data } = await axios.get<PypiProjectJson>(
        `${this._baseUrl}/${encodeURIComponent(packageName)}/json`,
      );
      const cutoff = Date.now() - minAgeDays * DAY_MS;
      let best: string | null = null;

      for (const [version, files] of Object.entries(data.releases)) {
        const live = files.filter((f) => !f.yanked);
        if (live.length === 0 || !isStablePep440(version)) {
          continue;
        }
        const uploadedAt = Math.min(...live.map((f) => Date.parse(f.upload_time_iso_8601)));
        if (uploadedAt <= cutoff && (best === null || comparePep440(version, best) > 0)) {
          best = version;
        }
      }
      return best;
    } catch {
      console.warn(`Failed to get stable version for ${packageName} from PyPI`);
      return null;
    }
  }
}
