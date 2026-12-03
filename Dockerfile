# syntax=docker/dockerfile:1
FROM dunglas/frankenphp:1.14.1-php8.4.28-bookworm

RUN install-php-extensions bcmath intl opcache pcntl pdo_pgsql redis zip \
    && apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2.9.5 /usr/bin/composer /usr/local/bin/composer

WORKDIR /app

COPY composer.json composer.lock ./
RUN composer install --no-dev --no-autoloader --no-scripts --no-interaction --prefer-dist

COPY . .
# Bind mounts from 05 §3.3 and cached views/logs need these dirs; keep the image standalone-runnable.
RUN mkdir -p storage/app/private storage/framework/cache storage/framework/sessions storage/framework/views storage/logs storage/license bootstrap/cache \
    && chmod -R 775 storage bootstrap/cache
RUN composer dump-autoload --optimize --no-dev --no-interaction

EXPOSE 8000

# Migrations are an explicit release step (05 §3.7: `docker compose run --rm app php artisan migrate --force`),
# not an entrypoint side effect, so workers never race schema changes.
CMD ["php", "artisan", "octane:start", "--server=frankenphp", "--host=0.0.0.0", "--port=8000", "--workers=auto"]
