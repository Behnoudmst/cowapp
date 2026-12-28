# cowApp

A small installable mail app for a mailcow server, with instant notifications for new mail.

## Deploy with Coolify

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
