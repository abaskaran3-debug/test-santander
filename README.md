# test-santander · Jira coding agent playground

A small, dependency-free demo for trying Jira coding agent changes in a real repository. Built for [TS-12](https://one-atlas-lupb.atlassian.net/browse/TS-12): document the agent and provide a demo app to test it.

## What is the Jira coding agent?

The Jira coding agent helps turn a clearly scoped Jira work item into proposed code changes. With access to the relevant repository and issue context, an agent can inspect code, implement a change, run available checks, and prepare changes for human review. Availability, permissions, and the way you invoke an agent depend on your organization's Jira and repository integration.

The agent is an assistant, not a replacement for review: provide acceptance criteria, examine the diff and test results, and have a person approve changes before merging. Never include API tokens, passwords, customer data, or other secrets in issues or prompts.

**This repository is a local playground, not an implementation of the coding agent or a Jira API integration.** It does not authenticate with Jira, download real issues, or change TS-12. Its `DEMO-*` issues are fictional and are stored only in your browser.

## Quick start

Requirements: **Node.js 22 or newer** and its bundled npm. No packages, API keys, Jira account, or build step are needed to run the demo.

```sh
npm start
```

Open **http://127.0.0.1:3000** in a modern browser. Stop the server with `Ctrl+C`.

To use a different port on macOS/Linux:

```sh
PORT=4000 npm start
```

PowerShell equivalent:

```powershell
$env:PORT=4000; npm start
```

The server binds to loopback by default. For a container or hosted preview, set `HOST=0.0.0.0` as well. This is a development server without authentication or TLS; do not expose it as a production service. If the port is occupied, stop the other process or choose another port.

## Demo features

- Three-column board: **To Do**, **In Progress**, and **Done**.
- Create issues with a trimmed title (1–120 characters) and Low, Medium, or High priority.
- Move issues between statuses using each card's status selector.
- Search by title or issue ID and filter by priority together.
- Save the board automatically in browser `localStorage` and restore it on reload.
- Reset the board to sample data after a confirmation prompt.
- Responsive layout, labeled inputs, keyboard controls, and live status messages.

Storage is specific to the browser profile and origin (including port), not shared across users or devices. If storage is blocked, changes still work for the current page session and a warning is shown. Malformed saved data falls back to sample issues. Reset replaces all local demo issues; it never affects Jira.

## Try an agent-assisted change

1. Run the app and tests to establish a working baseline.
2. In your connected Jira project, write a small work item with the desired behavior and explicit acceptance criteria.
3. Invoke your configured coding agent for this repository using your organization's workflow. Provide the issue context and ask it to run `npm test`.
4. Review the proposed code, check the test output, and exercise the app manually. Merge only after human approval.

Example work item for a future change (not implemented here):

> **Add a Done-only view**
>
> Add a checkbox that shows only Done issues. It must combine with the existing text and priority filters, preserve all saved issues, and be usable with a keyboard. Include automated tests for the filtering logic and keep `npm test` passing.

Other small exercises include adding issue descriptions or a priority sort. Keep each experiment focused so the result is easy to review.

## Testing

```sh
npm test
```

Tests use Node's built-in test runner: model validation, creation, transitions, combined filtering, persistence failures, and HTTP serving. No external services are contacted. Browser interactions are not covered by the Node tests; use this manual smoke checklist:

1. Open the app and verify three sample issues, one in each column.
2. Create an issue and confirm it appears in To Do with the chosen priority.
3. Change its status, reload, and confirm the change persists when storage is enabled.
4. Search by its ID; combine the search with matching and nonmatching priority filters.
5. Clear the filters. Create a title containing `<b>example</b>` and confirm it appears as literal text, not markup.
6. Use Tab and Enter to create and move issues; check the layout at a narrow window width.
7. Reset: cancel once to retain the board, then confirm to restore the three sample issues.

## Repository map

```text
public/
  index.html       Accessible app shell
  styles.css       Responsive board styling
  app.js           Browser events, rendering, and storage integration
  board.js         Pure issue operations and storage helpers
test/              Model and HTTP regression tests
server.js          Allowlisted static server (GET/HEAD only)
package.json       Start and test commands; no dependencies
```

The server serves only the four public assets above (with `index.html` at `/`), not arbitrary repository files. Issue titles are rendered with `textContent`, and a restrictive Content Security Policy disallows inline scripts. These safeguards support a local demo; they are not a production security assessment.
