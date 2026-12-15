# Project documentation

This folder holds supplementary documentation for the **jira-coding-agent-demo** playground. For an overview, setup instructions, and the feature list, start with the [root README](../README.md).

## Overview

A small, dependency-free local issue board used to try out Jira coding agent changes. It consists of a static browser app and a minimal Node.js server. Issues are fictional and stored only in the browser's `localStorage`; nothing connects to Jira.

## Requirements

- Node.js 22 or newer (npm is bundled with it)
- A modern web browser

## Common commands

| Command | Purpose |
| --- | --- |
| `npm start` | Start the server at http://127.0.0.1:3000 |
| `PORT=4000 npm start` | Start on a different port |
| `npm test` | Run the Node built-in test suite |

Set `HOST=0.0.0.0` to listen on all interfaces (for containers or hosted previews). The server has no authentication or TLS and is intended for local development only.

## Project layout

```text
docs/              Supplementary documentation (this folder)
public/
  index.html       Accessible app shell
  styles.css       Responsive board styling
  app.js           Browser events, rendering, and storage integration
  board.js         Pure issue operations and storage helpers
test/              Model and HTTP regression tests
server.js          Allowlisted static server (GET/HEAD only)
package.json       Start and test commands; no dependencies
```

## Contributing

1. Create a branch for your change.
2. Keep changes small and focused.
3. Add or update tests in `test/` and make sure `npm test` passes.
4. Open a pull request and have a person review it before merging.

Never commit API tokens, passwords, customer data, or other secrets.
