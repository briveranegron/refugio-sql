# Desplegar Refugio SQL en refugiosql.grupoveltrix.com

El paquete `refugio-sql-deploy.tar.gz` ya trae `vendor/` (sin dependencias de desarrollo) y los assets
compilados (`public/build`). En el servidor **no hace falta Node ni npm**.

## Requisitos del servidor

- PHP **8.4** (CLI y web), con `sqlite3`, `pdo_sqlite`, `mbstring`, `openssl`, `tokenizer`, `xml`, `ctype`, `fileinfo`.
- `proc_open` **habilitado** (el sandbox SQL ejecuta cada consulta en un proceso PHP aparte).
- Acceso SSH o Terminal de cPanel (para los comandos `php artisan`).

## Pasos

1. **Subir y descomprimir** el `.tar.gz` en una carpeta **fuera** de `public_html`, por ejemplo `~/refugiosql`:
   ```bash
   mkdir -p ~/refugiosql && tar -xzf refugio-sql-deploy.tar.gz -C ~/refugiosql
   ```
2. **Raíz del subdominio**: en cPanel → Dominios → `refugiosql.grupoveltrix.com` → *Document Root* = `refugiosql/public`.
   (Debe apuntar a la carpeta `public`, nunca a la raíz del proyecto.)
3. **Configurar**:
   ```bash
   cd ~/refugiosql
   cp .env.production.example .env
   php artisan key:generate
   touch database/database.sqlite
   php artisan migrate --force
   php artisan levels:sync
   php artisan sandbox:check
   php artisan optimize
   chmod -R 775 storage bootstrap/cache
   ```
   - Si `sandbox:check` falla, pon en `.env` la ruta del PHP CLI (`which php`, o en cPanel
     `/opt/cpanel/ea-php84/root/usr/bin/php`) en `SANDBOX_PHP_BINARY=` y vuelve a probar
     (`php artisan config:clear && php artisan sandbox:check`). Si dice que sqlite3 ya está cargado,
     pon `SANDBOX_LOAD_SQLITE_EXT=false`.
4. **HTTPS**: activa AutoSSL / Let's Encrypt para el subdominio (`.env` usa cookies seguras).
5. **Cron** (limpia invitados inactivos), en cPanel → Cron Jobs, cada minuto:
   ```
   * * * * * cd ~/refugiosql && php artisan schedule:run >> /dev/null 2>&1
   ```

## Actualizar más adelante

Sube el nuevo paquete encima (conserva `.env` y `database/database.sqlite`) y ejecuta:
```bash
php artisan migrate --force && php artisan levels:sync && php artisan optimize
```

## Créditos

Creado por AngelinS y BryanR. Sonidos y partículas: Kenney (CC0). Arte de dragones y escenarios: propio.
