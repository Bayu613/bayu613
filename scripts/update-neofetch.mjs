import fs from "node:fs";
import { execSync } from "node:child_process";

const USER = "Bayu613";
const headers = process.env.GH_TOKEN
  ? { Authorization: `Bearer ${process.env.GH_TOKEN}` }
  : {};

// 1. GitHub API: repos, stars, releases, size, languages
const reposRes = await fetch(`https://api.github.com/users/${USER}/repos?per_page=100`, { headers });
const reposJson = await reposRes.json();
const repos = Array.isArray(reposJson) ? reposJson.filter((r) => !r.fork) : [];

const repoCount = repos.length;
const starCount = repos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
const totalSizeMb = ((repos.reduce((sum, r) => sum + (r.size || 0), 0)) / 1024).toFixed(0);

let releaseCount = 0;
for (const r of repos) {
  try {
    const relRes = await fetch(`https://api.github.com/repos/${USER}/${r.name}/releases?per_page=100`, { headers });
    const rels = await relRes.json();
    if (Array.isArray(rels)) releaseCount += rels.length;
  } catch {
    // skip per-repo error
  }
}

const langMap = new Map();
for (const r of repos) {
  if (r.language) langMap.set(r.language, (langMap.get(r.language) || 0) + 1);
}
const topLangs = [...langMap.entries()].sort((a, b) => b[1] - a[1]);
const totalLangVal = topLangs.reduce((s, [, c]) => s + c, 0) || 1;

const getLang = (idx, fallback) => {
  const [name, cnt] = topLangs[idx] || [fallback, 0];
  return {
    name: String(name).slice(0, 6),
    pct: Math.round((cnt / totalLangVal) * 100),
  };
};

const l1 = getLang(0, "PHP");
const l2 = getLang(1, "JS");
const l3 = getLang(2, "C#");
const topStack = `${l1.name}/${l2.name}`;
const stackDash = ((l1.pct / 100) * 88).toFixed(1);

// 2. Total Commit & Line of Code from git history
const commits = Number(execSync("git rev-list --count HEAD").toString().trim()) || 0;
const numstat = execSync("git log --numstat --pretty=tformat:").toString().trim();

let added = 0;
let removed = 0;
for (const line of numstat.split("\n")) {
  if (!line.trim()) continue;
  const [a, d] = line.split("\t");
  if (!Number.isNaN(Number(a))) added += Number(a);
  if (!Number.isNaN(Number(d))) removed += Number(d);
}

const net = added - removed;
const totalDiff = Math.max(added + removed, 1);
const addPct = Math.round((added / totalDiff) * 100);
const delPct = 100 - addPct;

const barTotalW = 218;
const addBarW = Math.max(6, Math.round((added / totalDiff) * (barTotalW - 4)));
const delBarW = Math.max(4, barTotalW - 4 - addBarW);
const delBarX = 260 + addBarW + 4;

// 3. Streak calculation from unique commit dates (YYYY-MM-DD)
const rawDates = execSync("git log --format=%ad --date=short").toString().trim().split("\n").filter(Boolean);
const uniqueDates = [...new Set(rawDates)].sort().reverse();

let bestStreak = 0;
let runStreak = 0;
let prevDayMs = null;

const sortedAsc = [...uniqueDates].sort();
for (const dStr of sortedAsc) {
  const dayMs = Date.parse(`${dStr}T00:00:00Z`);
  if (prevDayMs !== null && dayMs - prevDayMs === 86400000) {
    runStreak += 1;
  } else {
    runStreak = 1;
  }
  if (runStreak > bestStreak) bestStreak = runStreak;
  prevDayMs = dayMs;
}

let currentStreak = 0;
if (uniqueDates.length > 0) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (uniqueDates[0] === todayStr || uniqueDates[0] === yesterdayStr) {
    currentStreak = 1;
    let cursorMs = Date.parse(`${uniqueDates[0]}T00:00:00Z`);
    const dateSet = new Set(uniqueDates);
    while (true) {
      cursorMs -= 86400000;
      const checkStr = new Date(cursorMs).toISOString().slice(0, 10);
      if (dateSet.has(checkStr)) {
        currentStreak += 1;
      } else {
        break;
      }
    }
  }
}

// 4. Build Commit Lollipops (14 stems)
const recentCounts = execSync("git log -n 70 --format=%h").toString().trim().split("\n").filter(Boolean);
const stems = [];
const stemCount = 14;
for (let i = 0; i < stemCount; i++) {
  const x = 14 + i * 15.5;
  const weight = ((recentCounts.length - i) % 5) + 2;
  const topY = Math.max(24, 52 - weight * 4.2);
  stems.push(
    `<line x1="${x.toFixed(1)}" y1="53" x2="${x.toFixed(1)}" y2="${topY.toFixed(1)}" stroke="#30363d" stroke-width="1.4" />` +
    `<circle cx="${x.toFixed(1)}" cy="${topY.toFixed(1)}" r="2.7" fill="#58a6ff" />`
  );
}

// 5. Build Streak Pills (12 segments)
const pills = [];
const pillTotal = 12;
const activePills = Math.min(pillTotal, Math.max(currentStreak > 0 ? 1 : 0, currentStreak));
for (let i = 0; i < pillTotal; i++) {
  const x = 10 + i * 18.5;
  const fill = i < activePills ? "#e09f5a" : "#21262d";
  pills.push(`<rect x="${x.toFixed(1)}" y="100" width="14.5" height="12" rx="2.5" fill="${fill}" />`);
}

const fmtK = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

let svg = fs.readFileSync("neofetch.template.svg", "utf8");
const replacements = {
  "{{REPOS}}": String(repoCount),
  "{{STARS}}": String(starCount),
  "{{COMMITS}}": commits.toLocaleString("en-US"),
  "{{RELEASES}}": String(releaseCount),
  "{{SIZE_MB}}": String(totalSizeMb),
  "{{NET}}": net.toLocaleString("en-US"),
  "{{ADDED}}": added.toLocaleString("en-US"),
  "{{REMOVED}}": removed.toLocaleString("en-US"),
  "{{ADD_K}}": fmtK(added),
  "{{DEL_K}}": fmtK(removed),
  "{{ADD_PCT}}": String(addPct),
  "{{DEL_PCT}}": String(delPct),
  "{{ADD_BAR_W}}": String(addBarW),
  "{{DEL_BAR_X}}": String(delBarX),
  "{{DEL_BAR_W}}": String(delBarW),
  "{{STREAK_DAYS}}": String(currentStreak),
  "{{BEST_STREAK}}": String(bestStreak),
  "{{TOP_STACK}}": topStack,
  "{{STACK_DASH}}": String(stackDash),
  "{{L1_NAME}}": l1.name,
  "{{L1_PCT}}": String(l1.pct),
  "{{L2_NAME}}": l2.name,
  "{{L2_PCT}}": String(l2.pct),
  "{{L3_NAME}}": l3.name,
  "{{L3_PCT}}": String(l3.pct),
  "{{COMMIT_LOLLIPOPS}}": stems.join(""),
  "{{STREAK_PILLS}}": pills.join(""),
};

for (const [k, v] of Object.entries(replacements)) {
  svg = svg.replaceAll(k, v);
}
