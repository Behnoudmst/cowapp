# Contributing to cowApp

Bug reports, ideas and pull requests are welcome.
Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Before you start

For anything larger than a small fix, open an issue first so we can agree on the approach.
cowApp aims to stay small, so not every feature will fit.

## Set up

You need Node 24, pnpm and a mailbox on a mailcow server to sign in with.

```bash
git clone https://github.com/Behnoudmst/cowapp.git
cd cowapp
cp .env.example .env.local   # then fill it in
pnpm install
pnpm dev
```

Open http://localhost:3000. Use a test mailbox if you can: the app changes and sends real mail.

## Find your way around

- `app/`: pages, and the server actions they call (`actions.ts`)
- `components/`: interface, with the basic building blocks in `components/ui/`
- `lib/`: mail (IMAP and SMTP), storage, sessions, notifications, and their tests
- `public/sw.js`: the service worker that shows notifications

## Before you open a pull request

Run the same checks as CI:

```bash
pnpm lint
pnpm test
pnpm build   # also checks types
```

- Keep each pull request to one change, and say why it is needed.
- Add a test when you change logic in `lib/`.
- Use the components in `components/ui/` instead of plain HTML controls.
- Include a screenshot if the change is visible.
- Never include real mail, addresses or passwords in issues, tests or screenshots.

Contributions are published under the project's [MIT license](LICENSE).
