const assert = require("node:assert/strict");
const test = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  DraftStandbyCollaboratorBar,
  DraftStandbyCollaboratorSection,
} = require("./draft-standby-collaborator.tsx");

const baseProps = {
  locale: "zh",
  collaborator: null,
  candidates: [],
  loading: false,
  switching: false,
  onConnectAgent: () => {},
  onRetry: () => {},
};

test("DraftStandbyCollaboratorSection and Bar show retry state on load error, never connect-agent onboarding", () => {
  const sectionHtml = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, { ...baseProps, error: true, loaded: false }),
  );
  assert.match(sectionHtml, /draft-standby-error/);
  assert.match(sectionHtml, /draft-standby-retry/);
  assert.doesNotMatch(sectionHtml, /draft-standby-empty/);
  assert.doesNotMatch(sectionHtml, /接入我的 Agent/);

  const barHtml = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorBar, { ...baseProps, error: true, loaded: false }),
  );
  assert.match(barHtml, /draft-standby-error/);
  assert.match(barHtml, /draft-standby-retry/);
  assert.doesNotMatch(barHtml, /接入 Agent/);
});

test("DraftStandbyCollaboratorSection hides empty-slot CTA before first load succeeds and shows it once confirmed empty", () => {
  const unloadedHtml = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, { ...baseProps, error: false, loaded: false }),
  );
  assert.equal(unloadedHtml, "");

  const confirmedEmptyHtml = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, { ...baseProps, error: false, loaded: true }),
  );
  assert.match(confirmedEmptyHtml, /draft-standby-empty/);
  assert.match(confirmedEmptyHtml, /接入我的 Agent/);
});

test("DraftStandbyCollaboratorSection renders ready collaborator and switch control", () => {
  const codex = {
    ownerUserId: "u1",
    machineId: "m1",
    machineName: "Workstation",
    harness: "codex",
    agentName: "codex",
    standbyState: "ready",
    warmCapable: true,
  };
  const claude = {
    ownerUserId: "u1",
    machineId: "m2",
    machineName: "Laptop",
    harness: "claude",
    agentName: "claude",
    standbyState: "online",
    warmCapable: true,
  };
  const html = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, {
      ...baseProps,
      collaborator: codex,
      candidates: [codex, claude],
      loaded: true,
      onSelectCollaborator: () => {},
    }),
  );
  assert.match(html, /@codex/);
  assert.match(html, /已待命/);
  assert.match(html, /draft-standby-switch/);
});
