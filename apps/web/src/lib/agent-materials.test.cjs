const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { parse } = require("yaml");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const skillsRoot = path.join(__dirname, "..", "..", "public", "skills");
const skillRoot = path.join(skillsRoot, "xmatrix");

function publicMaterial(relativePath) {
  return fs.readFileSync(path.join(__dirname, "..", "..", "public", relativePath), "utf8");
}

const agentOnboardingPrompt = publicMaterial("prompts/agent-cli-onboarding.md");
const xmatrixSkill = publicMaterial("skills/xmatrix/SKILL.md");
// The onboarding prompt's own install loop is the list of files an agent downloads.
const xmatrixSkillFiles = agentOnboardingPrompt.match(/for skill_file in (.+); do/)[1].split(" ");
const skillBundle = xmatrixSkillFiles.filter((file) => file.endsWith(".md"))
  .map((file) => fs.readFileSync(path.join(skillRoot, file), "utf8")).join("\n");

for (const skill of fs.readdirSync(skillsRoot, { withFileTypes: true })) {
  if (!skill.isDirectory()) continue;
  test(`public skill ${skill.name} has discoverable YAML metadata`, () => {
    const text = publicMaterial(`skills/${skill.name}/SKILL.md`);
    const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(text);
    assert.ok(header, "missing SKILL.md frontmatter");
    const metadata = parse(header[1]);
    assert.equal(metadata.name, skill.name);
    assert.equal(typeof metadata.description, "string");
    assert.ok(metadata.description.trim());
  });
}

test("agent materials carry secret guidance", () => {
  const canonicalPromptDoc = fs.readFileSync(
    path.join(__dirname, "..", "..", "..", "..", "docs", "prompts", "agent-cli-onboarding.md"),
    "utf8"
  ).replace(/\r\n/g, "\n");
  const publicPrompt = fs.readFileSync(
    path.join(__dirname, "..", "..", "public", "prompts", "agent-cli-onboarding.md"),
    "utf8"
  ).replace(/\r\n/g, "\n").trimEnd();
  assert.ok(
    canonicalPromptDoc.includes(`\`\`\`\`text\n${publicPrompt}\n\`\`\`\``),
    "canonical and public onboarding prompts must stay in lockstep"
  );

  for (const material of [agentOnboardingPrompt, skillBundle]) {
    assert.doesNotMatch(material, /xmatrix request run|--with-secret|approval card/);
    assert.match(material, /xmatrix request secrets/);
    assert.match(material, /xmatrix secret exec --secret <secretRef>\[=<ENV_NAME>\]/);
    assert.match(material, /Secret values are never printed|values are never printed/);
    assert.match(material, /Settings -> Secrets/);
    assert.match(material, /Windows PowerShell 5\.1/);
    assert.match(material, /one complete (script )?argv/);
  }

  assert.match(agentOnboardingPrompt, /agent add <harness> --space <space-id>/);
  // `agent add --access full` is the owner's confirmation; the retired Profile flag took other values.
  assert.doesNotMatch(agentOnboardingPrompt, /agent (create|approve|requests|edit)\b|Agent Profile|--access (?!(full|ask)\b)/);
  assert.match(agentOnboardingPrompt, /Never pass `--access full` on your own judgment/);
  assert.match(agentOnboardingPrompt, /its own included/);
  assert.doesNotMatch(`${agentOnboardingPrompt}\n${skillBundle}`, /decides when (to stop|its work is complete)|stop work complete|stop itself/);
  assert.doesNotMatch(`${agentOnboardingPrompt}\n${skillBundle}`, /page automation (create|edit|attach)|xmatrix:automation\//);
  assert.match(skillBundle, /agent add <harness> --space <space-id>/);
  assert.doesNotMatch(skillBundle, /agent (create|approve|requests|edit)\b|management agents|Agent Profile|--access /);
  // Roles are retired: no material teaches Role Packages, Role Cards, or `xmatrix role`.
  for (const material of [agentOnboardingPrompt, skillBundle]) {
    assert.doesNotMatch(material, /Role (Package|Card)|references\/roles\.md|xmatrix role\b|\brole (assign|summon|publish|visibility)\b/);
  }
});

test("product materials teach tagged launches and reject retired suffixes", () => {
  const startMd = fs.readFileSync(
    path.join(__dirname, "..", "..", "public", "start.md"),
    "utf8"
  );

  for (const material of [agentOnboardingPrompt, xmatrixSkill, startMd]) {
    assert.match(
      material,
      /@auto repo:<owner\/repo>/,
      "materials must teach tagged launches with explicit repo selection"
    );
    assert.doesNotMatch(material, /oneshot:/, "materials must not expose a lifetime option");
    assert.match(
      material,
      /suffixes are rejected|are rejected, not translated/,
      "materials must state the retired :new/:once suffixes are rejected"
    );
    assert.doesNotMatch(
      material,
      /@<agent(?:-name)?>:new:/,
      "materials must not teach the retired :new suffix"
    );
    assert.doesNotMatch(
      material,
      /@<agent(?:-name)?>:once:/,
      "materials must not teach the retired :once suffix"
    );
    assert.doesNotMatch(
      material,
      /With no repo\/workspace parameter, xMatrix creates a run-scoped managed directory/,
      "materials must not teach no-workspace managed-directory auto-create"
    );
    assert.doesNotMatch(
      material,
      /creates one in a new xMatrix-managed directory unless a repo\/workspace is explicitly selected/,
      "materials must not describe optional workspace with managed-directory default"
    );
  }

  assert.match(
    agentOnboardingPrompt,
    /local path\s+directly, never an opaque workspace ID/,
    "onboarding should teach visible local paths rather than workspace IDs"
  );
  assert.match(
    xmatrixSkill,
    /local path\s+directly, never an opaque workspace ID/,
    "skill should teach visible local paths rather than workspace IDs"
  );
});

test("skill installation includes every distributed file and resolves workflow links", () => {
  const distributed = fs.readdirSync(skillRoot, { recursive: true })
    .filter((file) => fs.statSync(path.join(skillRoot, file)).isFile())
    .map((file) => file.replaceAll(path.sep, "/"));
  assert.deepEqual([...xmatrixSkillFiles].sort(), distributed.sort());
  assert.equal(new Set(xmatrixSkillFiles).size, xmatrixSkillFiles.length);
  for (const file of xmatrixSkillFiles) {
    assert.ok(!file.startsWith("/") && !file.split("/").includes(".."));
    const powershell = agentOnboardingPrompt.split("```powershell")[1].split("```")[0];
    assert.ok(powershell.includes(file), `PowerShell onboarding misses ${file}`);
    if (!file.endsWith(".md")) continue;
    const content = fs.readFileSync(path.join(skillRoot, file), "utf8");
    for (const [, href] of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(href)) continue;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), href));
      assert.ok(xmatrixSkillFiles.includes(target), `${file} links to uninstalled ${target}`);
    }
  }
});

const { agentDocFiles, aiAskLinks } = require("./agent-docs.ts");

const productionWebProfile = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "..", "..", "..", "deploy", "profiles", "production.json"), "utf8"),
).web;
const productionSiteOrigin = new URL(
  productionWebProfile.siteOrigin ?? productionWebProfile.origin,
).origin;
const escapedSiteOrigin = productionSiteOrigin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const agentDocsDir = path.join(__dirname, "..", "..", "public");
const read = (file) => fs.readFileSync(path.join(agentDocsDir, file), "utf8");
const agentGuideFiles = agentDocFiles.filter((file) => file.endsWith(".md"));
const joinAgentGuides = (files) =>
  files.map((file) => `<!-- ${productionSiteOrigin}/${file} -->\n${read(file).trim()}\n`).join("\n---\n\n");

test("every agent doc the footer lists is published", () => {
  for (const file of agentDocFiles) assert.ok(fs.existsSync(path.join(agentDocsDir, file)), file);
});

test("llms.txt links every guide and only published guides", () => {
  const linked = [...read("llms.txt").matchAll(new RegExp(`\\(${escapedSiteOrigin}/([a-z0-9-]+\\.md)\\)`, "g"))].map((m) => m[1]);
  for (const file of agentGuideFiles) assert.ok(linked.includes(file), `llms.txt does not link ${file}`);
  for (const file of linked) assert.ok(fs.existsSync(path.join(agentDocsDir, file)), `llms.txt links missing ${file}`);
});

test("llms-full.txt joins the current guides", () => {
  const expected = joinAgentGuides(agentGuideFiles);
  if (process.env.UPDATE_AGENT_DOCS === "1") fs.writeFileSync(path.join(agentDocsDir, "llms-full.txt"), expected);
  assert.equal(read("llms-full.txt"), expected, "run with UPDATE_AGENT_DOCS=1 to regenerate public/llms-full.txt");
});

test("ask-AI links prefill a question that cites llms.txt", () => {
  assert.deepEqual(aiAskLinks.map((link) => link.label), ["ChatGPT", "Claude", "Perplexity", "Gemini", "Grok"]);
  for (const { href } of aiAskLinks) {
    assert.match(new URL(href).searchParams.get("q"), new RegExp(`${escapedSiteOrigin}/llms\\.txt`));
  }
});
