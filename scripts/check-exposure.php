#!/usr/bin/env php
<?php
/**
 * Static exposure contract for the PLAT-02 runtime (DO-03/DO-05, QA-01, SEC-05).
 *
 * Proves from committed files, without a Docker daemon or credentials:
 *   - only Caddy publishes a host port, and it publishes 443;
 *   - app/worker/scheduler/biometric/db/valkey stay on the internal network;
 *   - the biometric model volume is mounted read-only;
 *   - Caddy's public portal host answers 404 for /kiosk* and /api/v1/kiosk*;
 *   - a Cloudflare Tunnel map, when present, targets only Caddy, never the
 *     kiosk host, and never a path pattern that can match kiosk paths.
 *
 * Usage:
 *   php scripts/check-exposure.php [--self-test] [--tunnel=FILE ...]
 *
 * The tunnel map is deployment-specific (05 §3.5) and is not committed here.
 * With no map, the tunnel check reports SKIP instead of inventing config.
 */
declare(strict_types=1);

$root = dirname(__DIR__);
$autoload = $root . '/vendor/autoload.php';
if (!is_file($autoload)) {
    fwrite(STDERR, "FAIL: vendor/autoload.php missing; run composer install\n");
    exit(1);
}
require $autoload;

use Symfony\Component\Yaml\Yaml;

$failures = [];
$checks = 0;

function fail(string $message): void
{
    global $failures;
    $failures[] = $message;
    fwrite(STDERR, "FAIL: {$message}\n");
}

function pass(string $message): void
{
    global $checks;
    $checks++;
    echo "OK: {$message}\n";
}

function normalizeNames(mixed $value): array
{
    if (is_array($value)) {
        return array_is_list($value) ? array_map('strval', $value) : array_map('strval', array_keys($value));
    }
    return $value === null ? [] : [(string) $value];
}

/** Caddyfile top-level site blocks, brace-aware for nested header blocks. */
function caddyBlocks(string $text): array
{
    $blocks = [];
    $current = null;
    $depth = 0;
    foreach (preg_split('/\R/', $text) as $line) {
        if ($current === null) {
            if (preg_match('/^([^\s#][^{}]*?)\s*\{\s*$/', $line, $m)) {
                $current = ['address' => trim($m[1]), 'body' => ''];
                $depth = 1;
            }
            continue;
        }
        $depth += substr_count($line, '{') - substr_count($line, '}');
        if ($depth <= 0) {
            $blocks[] = $current;
            $current = null;
            $depth = 0;
            continue;
        }
        $current['body'] .= $line . "\n";
    }
    return $blocks;
}

/** True when a cloudflared path pattern can match a kiosk or kiosk-API path. */
function pathExposesKiosk(string $pattern): bool
{
    $pattern = trim($pattern);
    $samples = ['/kiosk', '/kiosk/verify-face', '/api/v1/kiosk', '/api/v1/kiosk/health'];

    // cloudflared accepts glob-like paths; test that reading first.
    $glob = '#^' . str_replace('\*', '.*', preg_quote($pattern, '#')) . '$#i';
    foreach ($samples as $probe) {
        if (preg_match($glob, $probe) === 1) {
            return true;
        }
    }

    // cloudflared also accepts regex paths; fail closed on both readings.
    $regex = '~^(?:' . str_replace('~', '\~', $pattern) . ')$~i';
    foreach ($samples as $probe) {
        if (@preg_match($regex, $probe) === 1) {
            return true;
        }
    }

    return str_contains(strtolower($pattern), '/kiosk');
}


function serviceHost(string $service): ?string
{
    if (preg_match('#^(?:https?|tcp)://([^/:]+)#', $service, $m) === 1) {
        return strtolower($m[1]);
    }
    return null;
}

/** @return list<string> failures for one tunnel map file */
function checkTunnel(array $tunnel): array
{
    $bad = [];
    $ingress = $tunnel['ingress'] ?? null;
    if (!is_array($ingress) || !array_is_list($ingress) || $ingress === []) {
        return ['ingress must be a non-empty list'];
    }

    $last = $ingress[array_key_last($ingress)];
    if (!is_array($last) || ($last['service'] ?? null) !== 'http_status:404') {
        $bad[] = 'final ingress rule must be the http_status:404 catch-all';
    }

    foreach ($ingress as $i => $rule) {
        if (!is_array($rule)) {
            $bad[] = "ingress[{$i}] is not a mapping";
            continue;
        }
        $service = $rule['service'] ?? null;
        if (!is_string($service) || $service === '') {
            $bad[] = "ingress[{$i}] has no service";
            continue;
        }

        $host = serviceHost($service);
        if ($service !== 'http_status:404' && $host !== 'caddy') {
            $bad[] = "ingress[{$i}] targets '{$service}', not caddy";
        }
        if (stripos($service, '/kiosk') !== false || stripos($service, '/api/v1/kiosk') !== false) {
            $bad[] = "ingress[{$i}] service embeds a kiosk path";
        }

        $hostname = $rule['hostname'] ?? null;
        if (is_string($hostname)) {
            $lower = strtolower($hostname);
            if (str_ends_with($lower, '.internal')) {
                $bad[] = "ingress[{$i}] exposes local hostname '{$hostname}'";
            }
            if (preg_match('/(^|[.-])kiosk([.-]|$)/i', $hostname) === 1) {
                $bad[] = "ingress[{$i}] exposes kiosk hostname '{$hostname}'";
            }
        }

        $hostHeader = $rule['originRequest']['httpHostHeader'] ?? null;
        if (is_string($hostHeader)) {
            if (str_ends_with(strtolower($hostHeader), '.internal')
                || preg_match('/(^|[.-])kiosk([.-]|$)/i', $hostHeader) === 1) {
                $bad[] = "ingress[{$i}] overrides Host to local/kiosk host '{$hostHeader}'";
            }
        }

        $paths = [];
        if (isset($rule['path'])) {
            $paths[] = $rule['path'];
        }
        if (isset($rule['paths'])) {
            $paths = array_merge($paths, (array) $rule['paths']);
        }
        foreach ($paths as $path) {
            if (!is_string($path) || pathExposesKiosk($path)) {
                $bad[] = "ingress[{$i}] path '" . (is_string($path) ? $path : gettype($path)) . "' can expose kiosk paths";
            }
        }
    }

    return $bad;
}

$selfTest = false;
$tunnelPaths = [];
foreach (array_slice($argv, 1) as $arg) {
    if ($arg === '--self-test') {
        $selfTest = true;
    } elseif (str_starts_with($arg, '--tunnel=')) {
        $tunnelPaths[] = substr($arg, strlen('--tunnel='));
    } elseif ($arg === '--help' || $arg === '-h') {
        echo "Usage: php scripts/check-exposure.php [--self-test] [--tunnel=FILE ...]\n";
        exit(0);
    } else {
        fwrite(STDERR, "FAIL: unknown argument {$arg}\n");
        exit(2);
    }
}

// --- Self-test: fixtures prove the checker itself fails closed. ---------------
if ($selfTest) {
    $fixtures = [
        'portal-only.yml' => true,
        'kiosk-path.yml' => false,
        'broad-api-path.yml' => false,
        'regex-api-path.yml' => false,
        'kiosk-host.yml' => false,
        'host-header-kiosk.yml' => false,
        'direct-app.yml' => false,
        'no-catchall.yml' => false,
    ];
    foreach ($fixtures as $file => $expectedOk) {
        $path = __DIR__ . '/fixtures/tunnel/' . $file;
        try {
            $bad = checkTunnel(Yaml::parseFile($path));
        } catch (Throwable $e) {
            $bad = ['parse error: ' . $e->getMessage()];
        }
        $ok = $bad === [];
        if ($ok !== $expectedOk) {
            fail("self-test fixture {$file} expected " . ($expectedOk ? 'pass' : 'fail') . ', got ' . ($ok ? 'pass' : 'fail'));
        } else {
            pass("self-test fixture {$file} " . ($expectedOk ? 'accepted' : 'rejected'));
        }
    }
}

// --- Compose: host ports, internal network, model mount ----------------------
try {
    $compose = Yaml::parseFile($root . '/docker-compose.yml');
} catch (Throwable $e) {
    fail('docker-compose.yml parse error: ' . $e->getMessage());
    $compose = [];
}
$services = $compose['services'] ?? [];

if (!is_array($services) || $services === []) {
    fail('docker-compose.yml has no services');
} else {
    $publishers = [];
    foreach ($services as $name => $service) {
        if (!is_array($service)) {
            fail("service {$name} is not a mapping");
            continue;
        }
        if (!empty($service['ports'])) {
            $publishers[] = (string) $name;
        }
        if (($service['network_mode'] ?? null) === 'host') {
            fail("service {$name} uses host networking");
        }
        if (($service['pid'] ?? null) === 'host' || ($service['privileged'] ?? false) === true) {
            fail("service {$name} opts out of container isolation");
        }
        if (!in_array('no-new-privileges:true', (array) ($service['security_opt'] ?? []), true)) {
            fail("service {$name} lacks no-new-privileges");
        }
        $networks = normalizeNames($service['networks'] ?? []);
        if (!in_array('internal', $networks, true)) {
            fail("service {$name} is not attached to the internal network");
        }
        if ($name !== 'caddy' && in_array('edge', $networks, true)) {
            fail("service {$name} is attached to the edge network");
        }
    }

    if ($publishers !== ['caddy']) {
        fail('only caddy may publish host ports; got: ' . ($publishers === [] ? 'none' : implode(',', $publishers)));
    } else {
        pass('only caddy publishes a host port');
    }

    $caddyPorts = (array) ($services['caddy']['ports'] ?? []);
    $caddyTargets443 = count($caddyPorts) === 1;
    if ($caddyTargets443) {
        $port = $caddyPorts[0];
        if (is_string($port)) {
            $caddyTargets443 = preg_match('/^(?:\$\{CADDY_HTTPS_PORT:-\d+\}|\d+(?:\.\d+\.\d+\.\d+)?):443(?:\/tcp)?$/', $port) === 1
                && !str_starts_with($port, '127.');
        } elseif (is_array($port)) {
            $caddyTargets443 = ($port['target'] ?? null) === 443
                && ($port['host_ip'] ?? '') !== '127.0.0.1';
        }
    }
    if ($caddyTargets443) {
        pass('caddy publishes HTTPS 443 on all interfaces');
    } else {
        fail('caddy must publish exactly one host port targeting 443');
    }

    $networks = $compose['networks'] ?? [];
    if (($networks['internal']['internal'] ?? null) !== true) {
        fail('internal network must set internal: true');
    } else {
        pass('internal network is not routable from the host');
    }
    if (!isset($networks['edge'])) {
        fail('edge network is required so caddy can publish 443');
    }

    $biometricVolumes = array_map('strval', (array) ($services['biometric']['volumes'] ?? []));
    if (in_array('./models:/app/models:ro', $biometricVolumes, true)) {
        pass('biometric model volume is mounted read-only at /app/models');
    } else {
        fail('biometric must mount ./models at /app/models read-only');
    }

    $caddyVolumes = array_map('strval', (array) ($services['caddy']['volumes'] ?? []));
    if (!in_array('./Caddyfile:/etc/caddy/Caddyfile:ro', $caddyVolumes, true)) {
        fail('caddy must mount ./Caddyfile read-only');
    }
}

// --- Caddyfile: public portal host denies kiosk paths -----------------------
$caddyfile = @file_get_contents($root . '/Caddyfile');
if ($caddyfile === false) {
    fail('Caddyfile is missing');
} else {
    $portal = null;
    foreach (caddyBlocks($caddyfile) as $block) {
        if (preg_match('#^https://portal\.#', $block['address']) === 1) {
            $portal = $block['body'];
            break;
        }
    }
    if ($portal === null) {
        fail('Caddyfile has no https://portal.* site block');
    } else {
        if (preg_match('/@kiosk\s+path\s+\/kiosk\*\s+\/api\/v1\/kiosk\*/', $portal) === 1
            && preg_match('/^\s*respond\s+@kiosk\s+404\s*$/m', $portal) === 1) {
            pass('portal host answers 404 for /kiosk* and /api/v1/kiosk*');
        } else {
            fail('portal host must match /kiosk* and /api/v1/kiosk* and respond 404');
        }

        preg_match_all('/^\s*reverse_proxy\s+(\S+)/m', $portal, $m);
        $upstreams = $m[1] ?? [];
        if ($upstreams === ['app:8000']) {
            pass('portal host proxies only to app:8000');
        } else {
            fail('portal host reverse_proxy targets must be exactly app:8000; got: ' . implode(',', $upstreams));
        }
    }
}

// --- Tunnel map: deployment-specific, checked only when present --------------
$candidates = [
    $root . '/cloudflared/config.yml',
    $root . '/cloudflared/config.yaml',
    $root . '/deploy/cloudflared/config.yml',
    $root . '/deploy/cloudflared/config.yaml',
];
$discovered = array_values(array_filter($candidates, 'is_file'));
$tunnelPaths = array_values(array_unique(array_merge($discovered, $tunnelPaths)));

foreach ($tunnelPaths as $path) {
    if (!is_file($path)) {
        fail("tunnel map not found: {$path}");
        continue;
    }
    try {
        $bad = checkTunnel(Yaml::parseFile($path));
    } catch (Throwable $e) {
        fail("tunnel map {$path} parse error: " . $e->getMessage());
        continue;
    }
    foreach ($bad as $message) {
        fail("tunnel map {$path}: {$message}");
    }
    if ($bad === []) {
        pass("tunnel map {$path} exposes only caddy and denies kiosk paths");
    }
}

if ($tunnelPaths === []) {
    echo "SKIP: no cloudflared map in repo (deployment-specific per 05 §3.5); pass --tunnel=FILE to check one\n";
}

echo $failures === []
    ? "PASS: {$checks} exposure checks\n"
    : 'FAILED: ' . count($failures) . " exposure violation(s)\n";
exit($failures === [] ? 0 : 1);
