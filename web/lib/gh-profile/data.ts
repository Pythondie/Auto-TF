// So lieu GitHub that cho the profile (thuan - test duoc, khong import next/*). Doc bang GraphQL; loi / thieu token -> null
// (noi goi dung sampleData + nhan "Sample data"). KHONG bao gio bia so lieu that.

export type Day = { date: string; count: number };
export type Lang = { name: string; size: number };
export type GhData = {
  sample: boolean;
  fetchedAt: string;
  commits: number; // commit trong 1 nam qua (lich dong gop)
  prs: number; // tong PR tu truoc toi nay
  issues: number;
  stars: number;
  repos: number;
  followers: number;
  languages: Lang[];
  days: Day[]; // ~53 tuan, cu -> moi
};

export const QUERY = `query($login:String!){user(login:$login){
followers{totalCount} pullRequests{totalCount} issues{totalCount}
repositories(ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC,first:100){totalCount nodes{stargazerCount languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}
contributionsCollection{totalCommitContributions restrictedContributionsCount contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;

type Gql = {
  data?: {
    user?: {
      followers: { totalCount: number };
      pullRequests: { totalCount: number };
      issues: { totalCount: number };
      repositories: { totalCount: number; nodes: { stargazerCount: number; languages: { edges: { size: number; node: { name: string } }[] } }[] };
      contributionsCollection: { totalCommitContributions: number; contributionCalendar: { weeks: { contributionDays: { date: string; contributionCount: number }[] }[] } };
    } | null;
  };
};

export function parseGraphql(json: Gql, now = Date.now()): GhData | null {
  const u = json?.data?.user;
  if (!u) return null;
  const langs = new Map<string, number>();
  let stars = 0;
  for (const r of u.repositories.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) langs.set(e.node.name, (langs.get(e.node.name) ?? 0) + e.size);
  }
  const days = u.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })));
  if (!days.length) return null;
  return {
    sample: false,
    fetchedAt: new Date(now).toISOString(),
    commits: u.contributionsCollection.totalCommitContributions,
    prs: u.pullRequests.totalCount,
    issues: u.issues.totalCount,
    stars,
    repos: u.repositories.totalCount,
    followers: u.followers.totalCount,
    languages: [...langs].map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size),
    days,
  };
}

export async function fetchGh(login: string, token: string, fetchImpl: typeof fetch = fetch, now = Date.now()): Promise<GhData | null> {
  if (!token || !/^[A-Za-z0-9-]{1,39}$/.test(login)) return null;
  try {
    const res = await fetchImpl("https://api.github.com/graphql", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "auto-tf-gh-profile" },
      body: JSON.stringify({ query: QUERY, variables: { login } }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return parseGraphql((await res.json()) as Gql, now);
  } catch {
    return null;
  }
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** So lieu mau co dinh (PRNG co hat giong) - chi dung khi khong lay duoc so that, the hien nhan "Sample data". */
export function sampleData(now = Date.now()): GhData {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const end = Date.parse(`${iso(now)}T00:00:00Z`);
  const start = end - (364 + new Date(end).getUTCDay()) * 864e5;
  const days: Day[] = [];
  for (let t = start; t <= end; t += 864e5) {
    const r = rnd();
    days.push({ date: iso(t), count: r < 0.35 ? 0 : Math.floor(r * r * 14) });
  }
  return {
    sample: true,
    fetchedAt: new Date(now).toISOString(),
    commits: 420, prs: 64, issues: 12, stars: 18, repos: 9, followers: 5,
    languages: [{ name: "TypeScript", size: 52 }, { name: "JavaScript", size: 28 }, { name: "CSS", size: 11 }, { name: "Python", size: 6 }, { name: "Shell", size: 3 }],
    days,
  };
}

export type Run = { len: number; start: string; end: string };

/** Chuoi ngay: tong dong gop, chuoi hien tai (hom nay chua co thi tinh tu hom qua), chuoi dai nhat (+ danh sach ngay). */
export function streaks(days: Day[]) {
  const total = days.reduce((s, d) => s + d.count, 0);
  let longest: Run = { len: 0, start: "", end: "" };
  let run: Run = { len: 0, start: "", end: "" };
  for (const d of days) {
    if (d.count > 0) {
      run = run.len ? { ...run, len: run.len + 1, end: d.date } : { len: 1, start: d.date, end: d.date };
      if (run.len > longest.len) longest = run;
    } else run = { len: 0, start: "", end: "" };
  }
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  let current: Run = { len: 0, start: "", end: "" };
  for (; i >= 0 && days[i].count > 0; i--) current = { len: current.len + 1, start: days[i].date, end: current.end || days[i].date };
  const longestDates = days.filter((d) => longest.len && d.date >= longest.start && d.date <= longest.end).map((d) => d.date);
  return { total, current, longest, longestDates };
}

/** Muc mau 0..4 kieu GitHub: 0 = khong co, 1..4 theo tu phan vi cua cac ngay co dong gop. */
export function levels(days: Day[]): number[] {
  const nz = days.map((d) => d.count).filter((c) => c > 0).sort((a, b) => a - b);
  if (!nz.length) return days.map(() => 0);
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))];
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  return days.map(({ count: c }) => (c <= 0 ? 0 : c <= q1 ? 1 : c <= q2 ? 2 : c <= q3 ? 3 : 4));
}

/** Ti le ngon ngu thanh `cells` o (mac dinh 100 = 1% / o) theo phan du lon nhat; giu top 4, phan con lai gop "Other". */
export function langCells(langs: Lang[], cells = 100) {
  const total = langs.reduce((s, l) => s + l.size, 0);
  if (!total) return [];
  const top = langs.slice(0, 4);
  const rest = langs.slice(4).reduce((s, l) => s + l.size, 0);
  const items = rest > 0 ? [...top, { name: "Other", size: rest }] : top;
  const raw = items.map((l) => ({ name: l.name, pct: (l.size / total) * 100, exact: (l.size / total) * cells }));
  const out = raw.map((r) => ({ name: r.name, pct: r.pct, cells: Math.floor(r.exact) }));
  let left = cells - out.reduce((s, r) => s + r.cells, 0);
  for (const k of raw.map((r, idx) => ({ idx, f: r.exact - Math.floor(r.exact) })).sort((a, b) => b.f - a.f)) {
    if (left-- <= 0) break;
    out[k.idx].cells++;
  }
  return out;
}
