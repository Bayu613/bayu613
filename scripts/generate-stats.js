const fs = require('fs');
const path = require('path');

const USERNAME = process.env.GITHUB_REPOSITORY_OWNER || 'bayu613';
const TOKEN = process.env.GITHUB_TOKEN;

if (!TOKEN) {
  console.error('Error: GITHUB_TOKEN is required');
  process.exit(1);
}

const LANG_COLORS = {
  PHP: '#777BB4',
  JavaScript: '#F7DF1E',
  TypeScript: '#3178C6',
  HTML: '#E34F26',
  CSS: '#1572B6',
  'C#': '#239120',
  Python: '#3776AB',
  Go: '#00ADD8',
  Blade: '#F7523F',
  Vue: '#4FC08D',
  Shell: '#89E051',
};

async function fetchGitHubData() {
  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          totalCommitContributions
          restrictedContributionsCount
          totalPullRequestContributions
          totalIssueContributions
        }
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
          totalCount
          nodes {
            stargazerCount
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
  const contrib = data.contributionsCollection;
  const totalCommits = contrib.totalCommitContributions + contrib.restrictedContributionsCount;
  const totalPRs = contrib.totalPullRequestContributions;
  const totalIssues = contrib.totalIssueContributions;
  const totalRepos = data.repositories.totalCount;

  let totalStars = 0;
  const langMap = {};

  for (const repo of data.repositories.nodes) {
    totalStars += repo.stargazerCount;
    for (const edge of repo.languages.edges) {
      const name = edge.node.name;
      const color = LANG_COLORS[name] || edge.node.color || '#38bdf8';
      if (!langMap[name]) {
        langMap[name] = { size: 0, color };
      }
      langMap[name].size += edge.size;
    }
  }

  const sortedLangs = Object.entries(langMap)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 5);

  const totalLangSize = sortedLangs.reduce((acc, [, val]) => acc + val.size, 0) || 1;

  // Generate stacked progress bar segments
  let currentX = 0;
  const barWidth = 360;
  const barSegments = sortedLangs
    .map(([name, info]) => {
      const segmentWidth = (info.size / totalLangSize) * barWidth;
      const rect = `<rect x="${currentX.toFixed(2)}" y="0" width="${segmentWidth.toFixed(2)}" height="8" fill="${info.color}" />`;
      currentX += segmentWidth;
      return rect;
    })
    .join('\n      ');

  // Generate language legend items
  const langLegends = sortedLangs
    .map(([name, info], index) => {
      const pct = ((info.size / totalLangSize) * 100).toFixed(1);
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = 440 + col * 185;
      const y = 92 + row * 28;
      return `
      <g transform="translate(${x}, ${y})">
        <circle cx="5" cy="-4" r="4.5" fill="${info.color}" />
        <text x="16" y="0" fill="#cbd5e1" font-size="12" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">${name}</text>
        <text x="165" y="0" fill="#64748b" font-size="11.5" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">${pct}%</text>
      </g>`;
    })
    .join('');

  return `<svg width="840" height="210" viewBox="0 0 840 210" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="bar-clip">
      <rect x="0" y="0" width="${barWidth}" height="8" rx="4" />
    </clipPath>
  </defs>

  <!-- Main Container -->
  <rect x="0.5" y="0.5" width="839" height="209" rx="10" fill="#0a0a0a" stroke="#1e293b" />

  <!-- Divider -->
  <line x1="410" y1="24" x2="410" y2="186" stroke="#1e293b" stroke-width="1" />

  <!-- LEFT PANEL: TELEMETRY -->
  <text x="28" y="38" fill="#38bdf8" font-size="13" font-weight="bold" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" letter-spacing="0.5">
    // GITHUB_TELEMETRY
  </text>
  <text x="382" y="38" fill="#10b981" font-size="11" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">
    @${USERNAME}
  </text>

  <!-- Metric Rows -->
  <g transform="translate(28, 72)" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="13">
    <text x="0" y="0" fill="#94a3b8">Commits (Year)</text>
    <text x="354" y="0" fill="#f8fafc" font-weight="bold" text-anchor="end">${totalCommits.toLocaleString()}</text>

    <text x="0" y="28" fill="#94a3b8">Public Repositories</text>
    <text x="354" y="28" fill="#f8fafc" font-weight="bold" text-anchor="end">${totalRepos}</text>

    <text x="0" y="56" fill="#94a3b8">Total Stars Earned</text>
    <text x="354" y="56" fill="#10b981" font-weight="bold" text-anchor="end">${totalStars}</text>

    <text x="0" y="84" fill="#94a3b8">Pull Requests &amp; Issues</text>
    <text x="354" y="84" fill="#38bdf8" font-weight="bold" text-anchor="end">${totalPRs + totalIssues}</text>
  </g>

  <!-- RIGHT PANEL: LANGUAGE DISTRIBUTION -->
  <text x="440" y="38" fill="#38bdf8" font-size="13" font-weight="bold" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" letter-spacing="0.5">
    // TOP_LANGUAGES
  </text>

  <!-- Stacked Bar -->
  <g transform="translate(440, 58)" clip-path="url(#bar-clip)">
    <rect x="0" y="0" width="${barWidth}" height="8" fill="#1e293b" />
    ${barSegments}
  </g>

  <!-- Language Legends -->
  ${langLegends}

  <!-- Footer Timestamp -->
  <text x="812" y="190" fill="#475569" font-size="10" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">
    AUTO-GENERATED · ${new Date().toISOString().split('T')[0]}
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
