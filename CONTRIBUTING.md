# Contributing

## Local setup

```powershell
npm install
npm run check
npm run dev
```

## Pull request checklist

- Keep CODEX and WorkBuddy operations isolated.
- Never read or add credentials, cookies, tokens, backups, logs, or local Skill data to the repository.
- Add or update tests for parsing and file-operation behavior.
- Run `npm run check` and `npm audit --omit=dev` before opening a pull request.
- Verify desktop and a 390px-wide mobile viewport for UI changes.

## Reporting security issues

Do not publish a security issue with reproduction details in a public Issue. Contact the maintainer privately first.
