const fs = require('fs');
const path = require('path');

const USERNAME = process.env.GITHUB_REPOSITORY_OWNER || 'bayu613';
const TOKEN = process.env.GITHUB_TOKEN;

if (!TOKEN) {
  console.error('Error: GITHUB_TOKEN is required');
  process.exit(1);
}

const LANG_COLORS = {
  HTML: '#e34f26',
  PHP: '#777bb4',
  CSS: '#38bdf8',
  SCSS: '#c6538c',
  JavaScript: '#facc15',
  TypeScript: '#38bdf8',
  'C#': '#10b981',
  Python: '#38bdf8',
  Go: '#22d3ee',
  Blade: '#f87171',
  Vue: '#10b981',
};

function dotLine(label, value, totalWidth = 44) {
  const cleanLabel = ` ${label} `;
  const cleanValue = ` ${value}`;
  const dotsCount = Math.max(3, totalWidth - cleanLabel.length - cleanValue.length);
  return `${cleanLabel}${'·'.repeat(dotsCount)}${cleanValue}`;
}

async function fetchGitHubData() {
  const query = `
    query($login: String!) {
      user(login: $login) {
        login
        contributionsCollection {
          totalCommitContributions
          restrictedContributionsCount
          totalPullRequestContributions
          totalIssueContributions
        }
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: {field: PUSHED_AT, direction: DESC}) {
          totalCount
          nodes {
            name
            stargazerCount
            defaultBranchRef {
              target {
                ... on Commit {
                  history(first: 50, author: { emails: [] }) {
                    nodes {
                      additions
                      deletions
                    }
                  }
                }
              }
            }
            languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
              edges {
                size
                node {
                  name
                  color
                }
              }
            }
          }
        }
      }
    }
  `;

  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables: { login: USERNAME } }),
  });

  const json = await response.json();
  if (json.errors) {
    throw new Error(JSON.stringify(json.errors));
  }
  return json.data.user;
}

function generateSVG(data) {
  const login = data.login;
  const contrib = data.contributionsCollection;
  const commitsYear = contrib.totalCommitContributions + contrib.restrictedContributionsCount;
  const prsAndIssues = contrib.totalPullRequestContributions + contrib.totalIssueContributions;
  const totalRepos = data.repositories.totalCount;

  let totalStars = 0;
  let totalAdditions = 0;
  let totalDeletions = 0;
  const langMap = {};

  for (const repo of data.repositories.nodes) {
    totalStars += repo.stargazerCount;

    const commitNodes = repo.defaultBranchRef?.target?.history?.nodes || [];
    for (const c of commitNodes) {
      totalAdditions += c.additions || 0;
      totalDeletions += c.deletions || 0;
    }

    for (const edge of repo.languages.edges) {
      const name = edge.node.name;
      const color = LANG_COLORS[name] || edge.node.color || '#38bdf8';
      if (!langMap[name]) {
        langMap[name] = { size: 0, color };
      }
      langMap[name].size += edge.size;
    }
  }

  const netLines = totalAdditions - totalDeletions;
  const netFormatted = `${netLines >= 0 ? '+' : ''}${netLines.toLocaleString()}`;
  const plusFormatted = `${totalAdditions.toLocaleString()}++`;
  const minusFormatted = `${totalDeletions.toLocaleString()}--`;

  const sortedLangs = Object.entries(langMap)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 5);

  const totalLangSize = sortedLangs.reduce((acc, [, val]) => acc + val.size, 0) || 1;

  // Stacked bar segments (sudut tajam, nyatu sama tema)
  const barWidth = 370;
  let currentX = 0;
  const segments = sortedLangs
    .map(([, info]) => {
      const w = (info.size / totalLangSize) * barWidth;
      const rect = `<rect x="${currentX.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="6" fill="${info.color}" />`;
      currentX += w;
      return rect;
    })
    .join('\n      ');

  // Language list bergaya neofetch
  const langRows = sortedLangs
    .map(([name, info], idx) => {
      const pct = `${((info.size / totalLangSize) * 100).toFixed(1)}%`;
      const y = 92 + idx * 21;
      const rowText = dotLine(name, pct, 43);
      return `
      <g transform="translate(442, ${y})">
        <rect x="0" y="-9" width="8" height="8" fill="${info.color}" />
        <text x="14" y="0" fill="#94a3b8" font-size="11.5" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">${rowText}</text>
      </g>`;
    })
    .join('');

  const row1 = dotLine('Commits (Year)', commitsYear.toLocaleString(), 44);
  const row2 = dotLine('Repos & Stars', `${totalRepos} Repos · ${totalStars} Stars`, 44);
  const row3 = dotLine('PRs & Issues', prsAndIssues.toLocaleString(), 44);

  return `<svg width="860" height="218" viewBox="0 0 860 218" fill="none" xmlns="http://www.w3.org/2000/svg">
  <!-- Sharp-edged neofetch-aligned frame -->
  <rect x="0.5" y="0.5" width="859" height="217" fill="#090d13" stroke="#1b222c" />

  <!-- Top header bar -->
  <rect x="0.5" y="0.5" width="859" height="28" fill="#0d131c" stroke="#1b222c" />
  <text x="16" y="20" fill="#10b981" font-size="11.5" font-weight="bold" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">
    ${login}@github
  </text>
  <text x="844" y="20" fill="#64748b" font-size="11" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">
    telemetry.sys
  </text>

  <!-- Center divider -->
  <line x1="424" y1="40" x2="424" y2="202" stroke="#1b222c" />

  <!-- LEFT: TELEMETRY & LINES OF CODE -->
  <text x="16" y="54" fill="#38bdf8" font-size="12" font-weight="bold" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">
    // TELEMETRY
  </text>

  <g transform="translate(16, 78)" font-size="11.5" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">
    <text x="0" y="0" fill="#cbd5e1">${row1}</text>
    <text x="0" y="22" fill="#cbd5e1">${row2}</text>
    <text x="0" y="44" fill="#cbd5e1">${row3}</text>

    <!-- Lines of Code row -->
    <text x="0" y="72" fill="#94a3b8"> Lines of Code </text>
    <text x="394" y="72" fill="#e2e8f0" font-weight="bold" text-anchor="end">${netFormatted}</text>
    <text x="394" y="90" font-size="11" text-anchor="end">
      <tspan fill="#10b981">${plusFormatted}</tspan><tspan fill="#64748b">, </tspan><tspan fill="#f87171">${minusFormatted}</tspan>
    </text>
  </g>

  <!-- RIGHT: LANGUAGES -->
  <text x="442" y="54" fill="#38bdf8" font-size="12" font-weight="bold" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">
    // LANGUAGES
  </text>

  <g transform="translate(442, 66)">
    ${segments}
  </g>

  ${langRows}

  <!-- Bottom subtle status -->
  <text x="16" y="206" fill="#475569" font-size="10" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">
    sampled: recent commits across public repos
  </text>
  <text x="844" y="206" fill="#475569" font-size="10" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">
    ${new Date().toISOString().split('T')[0]}
  </text>
</svg>`;
}

(async () => {
  try {
    const userData = await fetchGitHubData();
    const svgContent = generateSVG(userData);
    const outPath = path.join(__dirname, '..', 'stats.svg');
    fs.writeFileSync(outPath, svgContent, 'utf8');
    console.log('Successfully generated stats.svg');
  } catch (err) {
    console.error('Failed to generate stats:', err);
    process.exit(1);
  }
})();
