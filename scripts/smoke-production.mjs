#!/usr/bin/env node
// Non-destructive production smoke check. Usage: pnpm smoke:production [base-url]

const base = (process.argv[2] || process.env.SMOKE_BASE_URL || "https://megele.art").replace(/\/$/, "");
const failures = [];

async function fetchText(path) {
  const response = await fetch(base + path, {
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
    headers: { "user-agent": "ajja-production-smoke/1.0" },
  });
  return { response, text: await response.text() };
}

function check(name, condition, detail = "") {
  if (condition) console.log(`ok ${name}`);
  else {
    failures.push(`${name}${detail ? `: ${detail}` : ""}`);
    console.error(`fail ${name}${detail ? `: ${detail}` : ""}`);
  }
}

try {
  const home = await fetchText("/");
  check("home responds", home.response.status === 200, `status ${home.response.status}`);
  const headEnd = home.text.toLowerCase().indexOf("</head>");
  const head = headEnd >= 0 ? home.text.slice(0, headEnd) : "";
  check("home head closes in initial HTML", headEnd >= 0);
  check("home title in initial head", head.includes("<title>"));
  check("home description in initial head", /name=["']description["']/.test(head));
  check("home Open Graph title in initial head", /property=["']og:title["']/.test(head));

  const category = await fetchText("/category/all");
  check("catalog responds", category.response.status === 200, `status ${category.response.status}`);
  const categoryHeadEnd = category.text.toLowerCase().indexOf("</head>");
  const categoryHead = categoryHeadEnd >= 0 ? category.text.slice(0, categoryHeadEnd) : "";
  check("catalog title in initial head", categoryHead.includes("<title>"));
  check("catalog description in initial head", /name=["']description["']/.test(categoryHead));
  check("catalog Open Graph title in initial head", /property=["']og:title["']/.test(categoryHead));

  const healthResponse = await fetch(base + "/api/health", {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: { "user-agent": "ajja-production-smoke/1.0" },
  });
  const health = await healthResponse.json().catch(() => null);
  check("health endpoint responds healthy", healthResponse.status === 200, `status ${healthResponse.status}`);
  check("health database ok", health?.checks?.database === "ok", JSON.stringify(health?.checks ?? null));
  check("health storage ok", health?.checks?.storage === "ok", JSON.stringify(health?.checks ?? null));
  check("health backup not failed", health?.checks?.backup !== "failed", health?.checks?.backupError || "");

  const desk = await fetchText("/desk");
  check("desk sign-in responds", desk.response.status === 200, `status ${desk.response.status}`);
  check("desk email field available", /name=["']email["']/.test(desk.text));
  check("desk password field available", /name=["']password["']/.test(desk.text));
} catch (error) {
  failures.push(error instanceof Error ? error.message : String(error));
  console.error("fail smoke check crashed", failures.at(-1));
}

if (failures.length) {
  console.error(`smoke failed: ${failures.length} check(s)`);
  process.exit(1);
}
console.log(`smoke passed for ${base}`);
