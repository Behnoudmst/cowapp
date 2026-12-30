<div align="center">
  <img src="public/icon-192.png" alt="" width="88">

  # cowApp

  **Your mailcow mail on your phone, with instant notifications.**

  [![CI](https://github.com/Behnoudmst/cowapp/actions/workflows/ci.yml/badge.svg)](https://github.com/Behnoudmst/cowapp/actions/workflows/ci.yml)
  [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
</div>

cowApp is a small mail app for people who run their own [mailcow](https://mailcow.email) server.
You host it yourself, open it in the browser and add it to your Home Screen. There is no app store involved.

<p align="center">
  <img src="docs/screenshots/inbox.png" alt="The inbox, with unread messages highlighted" width="30%">
  <img src="docs/screenshots/message.png" alt="An open message with an attachment" width="30%">
  <img src="docs/screenshots/menu-dark.png" alt="The menu with inboxes and folders, in dark mode" width="30%">
</p>

## Features

- **Instant notifications** when mail arrives in the Inbox, on iPhone, Android and desktop browsers that support web push
- **Several mailboxes** of the same server, separately or together in one list
- **Everyday mail:** read, search, write, reply, reply all and forward, with up to 25 MB of attachments
- **Tidy up:** archive, delete, move, mark as spam or mark as unread
- **Private reading:** scripts in emails never run, and remote images load only when you ask
- **Dark mode** that also adapts the emails themselves
- **One container** with a small SQLite file, and no separate database to run

## How it works

```mermaid
flowchart LR
  phone[Your phone or browser] <-->|HTTPS| app[cowApp]
  app <-->|IMAP 993, SMTP 465| mail[mailcow]
  app -->|Web push| push[Apple, Google, Mozilla or Microsoft]
  push --> phone
```

cowApp keeps a connection open to each signed-in inbox, so it hears about new mail right away.
Your mail stays on the mail server: cowApp fetches it when you open it and doesn't store a copy.

## Security

- **Passwords:** cowApp has to store your mail password to watch for new mail. It is encrypted with AES-256-GCM,
  using a key that is kept in the server's settings and not in the database.
  Anyone with access to both can read the passwords, so only use a cowApp server you trust.
- **Sign-in:** attempts are limited per mailbox and per IP address.
- **Notifications:** the sender and subject go through your browser's push service, encrypted so that only your device can read them.

Found a vulnerability? See the [security policy](SECURITY.md).

## Get started

You need a mailcow server, a domain name for the app and Docker. HTTPS is required for sign-in and notifications.

- **With Coolify:** follow the steps below.
- **On the mailcow server itself:** follow the [mailcow server guide](docs/deploy-on-mailcow.md).

### Deploy with Coolify

1. Create an app from this repository with the **Docker Compose** build pack and base directory `/`.
   Don't use the Dockerfile build pack: its rolling updates briefly run two copies, which sends duplicate notifications.
2. Set the domain of the `cowapp` service to `https://mail-app.example.com:3000`.
   `:3000` is the container port; the public address has no port. Point the subdomain's DNS at the server.
3. Set `MAIL_HOST` to your mailcow hostname and deploy. Coolify generates the encryption key.
4. In mailcow, add this server's IP address to the Fail2ban allowlist.
   All sign-ins come from this address, so one person's typos could otherwise lock everyone out.

Keep the `cowapp-data` volume and the generated key. If either is lost, everyone has to sign in again.

## Install on a phone

- **iPhone (iOS 16.4 or later):** open the site in Safari, tap Share, then Add to Home Screen. Open the app from there, sign in and turn on notifications.
- **Android:** open the site in Chrome, choose Install app from the menu, sign in and turn on notifications.

Mailboxes with two-factor sign-in need a mailcow app password with IMAP and SMTP access.
Use the same password on all your devices: signing in with a different one removes that inbox from the others.
To use several mailboxes of the same server, open the menu and choose Add inbox.
Only mail that arrives in the Inbox sends a notification.

## Develop

Requires Node 24 and pnpm.

```bash
cp .env.example .env.local   # then fill it in
pnpm install
pnpm dev
pnpm test
```

## Contribute

Bug reports, ideas and pull requests are welcome. Start with the [contributing guide](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Behnoud Mostafaie

cowApp is an independent project. It is not affiliated with or endorsed by mailcow.
