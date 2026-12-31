# Deploy on the mailcow server

This runs cowApp next to mailcow and uses mailcow's own nginx and certificate, so no other web server is needed.
It assumes mailcow is in `/opt/mailcow-dockerized` and uses ports 80 and 443 itself.
Replace `mail-app.example.com` with your address for the app and `mail.example.com` with your mailcow hostname.

1. Point the DNS of `mail-app.example.com` at the server. If you add an AAAA record, it must be this server's IPv6 address.

2. Download cowApp and create its settings:

   ```bash
   git clone https://github.com/Behnoudmst/cowapp.git /opt/cowapp
   cd /opt/cowapp
   echo "MAIL_HOST=mail.example.com" > .env
   echo "SERVICE_PASSWORD_64_COWAPP=$(openssl rand -hex 32)" >> .env
   chmod 600 .env
   ```

3. Create `/opt/cowapp/docker-compose.override.yaml`, which puts cowApp in mailcow's network:

   ```yaml
   services:
     cowapp:
       networks:
         - mailcow-network

   networks:
     mailcow-network:
       external: true
       name: mailcowdockerized_mailcow-network
   ```

   If `docker network ls` shows a different name for the mailcow network, use that one.

4. Start cowApp:

   ```bash
   docker compose pull
   docker compose up -d
   ```

   The ready-made image is for Intel and AMD servers. On an ARM server, run `docker compose up -d --build` instead, here and for updates.

5. Add the address to mailcow's certificate. In `/opt/mailcow-dockerized/mailcow.conf`, add it to `ADDITIONAL_SAN`.
   Separate several names with commas, without spaces or quotes. Leave `ADDITIONAL_SERVER_NAMES` alone: it would show the mailcow page instead.

   ```ini
   ADDITIONAL_SAN=mail-app.example.com
   ```

6. Create `/opt/mailcow-dockerized/data/conf/nginx/cowapp.conf`:

   ```nginx
   server {
     include /etc/nginx/conf.d/listen_plain.active;
     include /etc/nginx/conf.d/listen_ssl.active;
     server_name mail-app.example.com;

     ssl_certificate /etc/ssl/mail/cert.pem;
     ssl_certificate_key /etc/ssl/mail/key.pem;

     root /web;
     server_tokens off;
     # Room for 25 MB of attachments.
     client_max_body_size 30m;

     location ^~ /.well-known/acme-challenge/ {
       allow all;
       default_type "text/plain";
     }

     location / {
       if ($scheme = http) {
         return 301 https://$host$request_uri;
       }
       # Looked up on each request, so mailcow's nginx also starts while cowApp is down.
       resolver 127.0.0.11 valid=30s;
       set $cowapp cowapp;
       proxy_pass http://$cowapp:3000;
       proxy_set_header Host $http_host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```

7. Check the file first, because a mistake in it also stops the mailcow website. Restart nginx only if the check succeeds:

   ```bash
   cd /opt/mailcow-dockerized
   docker compose exec nginx-mailcow nginx -t && docker compose restart nginx-mailcow
   docker compose up -d
   ```

   The last command requests the new certificate. Follow it with `docker compose logs -f acme-mailcow`.
   Until it is done, the browser warns about the certificate.

8. Open `https://mail-app.example.com` and sign in. No Fail2ban entry is needed: mailcow never bans the private addresses used here.

To update cowApp:

```bash
cd /opt/cowapp && git pull && docker compose pull && docker compose up -d
```

Keep `.env` and the `cowapp-data` volume. If either is lost, everyone has to sign in again.
