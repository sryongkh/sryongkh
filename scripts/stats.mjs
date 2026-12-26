// Draws the GitHub numbers in this README as SVGs. Runs daily from .github/workflows/stats.yml.
// Local test: node scripts/stats.mjs path/to/response.json
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const LOGIN = "sryongkh";
const FEATURED = "colorceil-react";
const FEATURED_TEXT = ["Find and build five-color palettes.", "Angular app, Express API and", "MongoDB, with tests."];
const C = { blush: "#fcefef", sage: "#7fd8be", mint: "#a1fcdf", peach: "#fcd29f", tangerine: "#fcab64", ink: "#162423" };

const glyphs = JSON.parse(readFileSync(new URL("./glyphs.json", import.meta.url)));
const out = new URL("../assets/stats/", import.meta.url);

async function load() {
  if (process.argv[2]) return JSON.parse(readFileSync(process.argv[2], "utf8")).data.user;
  const query = `query($login: String!, $repo: String!) {
    user(login: $login) {
      repositories(ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) { totalCount }
      repository(name: $repo) { stargazerCount primaryLanguage { name } }
      contributionsCollection {
        contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
      }
    }
  }`;
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { login: LOGIN, repo: FEATURED } }),
  });
  const body = await response.json();
  if (!response.ok || body.errors) throw new Error(JSON.stringify(body.errors ?? body));
  // The profile page and the REST API agree on followers; GraphQL can count fewer.
  const profile = await fetch(`https://api.github.com/users/${LOGIN}`, {
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}` },
  });
  if (!profile.ok) throw new Error(`Followers request failed: ${profile.status}`);
  return { ...body.data.user, followers: { totalCount: (await profile.json()).followers } };
}

const spacing = { head: -5, body: 0 };
const width = (text, size, font) =>
  [...text].reduce((sum, ch) => sum + (glyphs[font][ch] ?? glyphs[font]["?"])[0] + spacing[font], 0) * (size / 100);

function text(value, x, y, size, { font = "body", anchor = "start", fill = C.ink } = {}) {
  const line = String(value);
  let pen = 0;
  const start = x - width(line, size, font) * { start: 0, middle: 0.5, end: 1 }[anchor];
  const paths = [...line].map((ch) => {
    const [advance, d] = glyphs[font][ch] ?? glyphs[font]["?"];
    const path = d ? `<path transform="translate(${pen.toFixed(1)})" d="${d}"/>` : "";
    pen += advance + spacing[font];
    return path;
  });
  return `<g fill="${fill}" transform="translate(${start.toFixed(1)} ${y}) scale(${size / 100})">${paths.join("")}</g>`;
}

const rect = (x, y, w, h, fill, stroke = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${stroke ? ` stroke="${C.ink}" stroke-width="${stroke}"` : ""}/>`;

// A pixel window: coloured shadow, ink border and title bar, like the cards on sirinya.co.
function card(x, y, w, h, color, title) {
  const dots = [0, 1, 2].map((i) => rect(x + w - 44 + i * 12, y + 16, 7, 7, C.blush, 2)).join("");
  return [
    rect(x + 5, y + 5, w, h, color),
    rect(x, y, w, h, "#fff", 2),
    rect(x, y, w, 38, color, 2),
    text(title, x + 14, y + 25, 15),
    dots,
  ].join("");
}

const svg = (w, h, title, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>${title}</title>${body}</svg>\n`;

const day = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const range = (days) => (days.length ? (days.length > 1 ? `${day(days[0].date)} - ${day(days.at(-1).date)}` : day(days[0].date)) : "None yet");

function streaks(days) {
  let run = [];
  let longest = [];
  for (const d of days) {
    run = d.contributionCount ? [...run, d] : [];
    if (run.length > longest.length) longest = run;
  }
  // Today still counts as open, so a streak that ended yesterday is current.
  let end = days.length;
  if (!days[end - 1].contributionCount) end -= 1;
  let start = end;
  while (start > 0 && days[start - 1].contributionCount) start -= 1;
  return { longest, current: days.slice(start, end) };
}

function badge(label, value, color) {
  const labelW = Math.ceil(width(label, 15, "body")) + 22;
  const valueW = Math.ceil(width(String(value), 15, "body")) + 20;
  const w = labelW + valueW + 2;
  return svg(w, 32, `${label}: ${value}`, [
    rect(1, 1, labelW, 30, color, 2),
    rect(labelW + 1, 1, valueW, 30, C.blush, 2),
    text(label, 1 + labelW / 2, 21, 15, { anchor: "middle" }),
    text(value, labelW + 1 + valueW / 2, 21, 15, { anchor: "middle" }),
  ].join(""));
}

function chart(days, w, h, labelEvery) {
  const [left, right, top, bottom] = [46, w - 22, 74, h - 44];
  const peak = Math.max(...days.map((d) => d.contributionCount), 1);
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => peak / s <= 5) ?? Math.ceil(peak / 5);
  const max = Math.ceil(peak / step) * step;
  const y = (v) => Math.round(bottom - (v / max) * (bottom - top));
  const slot = (right - left) / days.length;
  const parts = [card(2, 2, w - 10, h - 10, C.mint, "Contributions per day, last 30 days")];
  for (let v = 0; v <= max; v += step) {
    parts.push(`<path d="M${left} ${y(v)}H${right}" stroke="${C.ink}" ${v ? 'stroke-opacity=".18" stroke-dasharray="4 4"' : 'stroke-width="2"'}/>`);
    parts.push(text(v, left - 8, y(v) + 5, 13, { anchor: "end" }));
  }
  const best = days.findLastIndex((d) => d.contributionCount === peak);
  days.forEach((d, i) => {
    const x = Math.round(left + i * slot + slot * 0.16);
    const barW = Math.round(slot * 0.68);
    if (d.contributionCount) parts.push(rect(x, y(d.contributionCount), barW, bottom - y(d.contributionCount), i === best ? C.tangerine : C.sage, 2));
    if (i === best && d.contributionCount) parts.push(text(peak, x + barW / 2, y(peak) - 7, 15, { anchor: "middle" }));
    if ((days.length - 1 - i) % labelEvery === 0) {
      const last = i === days.length - 1;
      parts.push(text(day(d.date), last ? right : x + barW / 2, bottom + 21, 13, { anchor: last ? "end" : "middle" }));
    }
  });
  const total = days.reduce((sum, d) => sum + d.contributionCount, 0);
  return svg(w, h, `${total} contributions from ${range(days)}, at most ${peak} in one day`, parts.join(""));
}

function side(user, days, total) {
  const { longest, current } = streaks(days);
  const repo = user.repository;
  const stats = [
    [total, "Contributions", "Past year", C.sage],
    [current.length, "Day streak", range(current), C.tangerine],
    [longest.length, "Longest streak", range(longest), C.peach],
  ];
  const parts = [
    card(2, 2, 402, 196, C.peach, "Featured repo"),
    text(FEATURED, 18, 72, 20, { font: "head" }),
    ...FEATURED_TEXT.map((line, i) => text(line, 18, 100 + i * 23, 16)),
    rect(19, 170, 11, 11, C.tangerine, 2),
    text(repo.primaryLanguage?.name ?? "", 38, 181, 15),
    repo.stargazerCount ? text(`Stars ${repo.stargazerCount}`, 150, 181, 15) : "",
    text("View code", 388, 181, 15, { anchor: "end" }),
    card(2, 216, 402, 180, C.sage, "GitHub activity"),
  ];
  stats.forEach(([value, label, note, color], i) => {
    const x = 14 + i * 127;
    parts.push(rect(x, 270, 122, 60, color, 2));
    parts.push(text(value, x + 61, 312, 34, { font: "head", anchor: "middle" }));
    parts.push(text(label, x + 61, 353, 14, { anchor: "middle" }));
    parts.push(text(note, x + 61, 376, 12, { anchor: "middle" }));
  });
  return svg(412, 404, `Featured repo ${FEATURED}. ${stats.map(([v, l, n]) => `${l}: ${v} (${n})`).join(". ")}`, parts.join(""));
}

const user = await load();
const calendar = user.contributionsCollection.contributionCalendar;
const days = calendar.weeks.flatMap((week) => week.contributionDays);
const recent = days.slice(-30);

mkdirSync(out, { recursive: true });
const files = {
  "contributions-badge.svg": badge("Contributions", calendar.totalContributions, C.sage),
  "repos-badge.svg": badge("Public repos", user.repositories.totalCount, C.peach),
  "followers-badge.svg": badge("Followers", user.followers.totalCount, C.mint),
  "chart.svg": chart(recent, 824, 300, 5),
  "chart-mobile.svg": chart(recent, 412, 300, 10),
  "activity.svg": side(user, days, calendar.totalContributions),
};
for (const [name, content] of Object.entries(files)) writeFileSync(new URL(name, out), content);
console.log(`${calendar.totalContributions} contributions, ${days.length} days, ${Object.keys(files).length} files`);
