<?php

use App\Http\Controllers\AuditController;
use App\Http\Controllers\BackupController;
use App\Http\Controllers\DeviceController;
use App\Http\Controllers\KioskApiController;
use App\Http\Controllers\LicenseController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\SetupController;
use App\Http\Controllers\StudentCardController;
use App\Http\Controllers\WhatsAppWebhookController;
use App\Http\Middleware\AuthenticateKioskDevice;
use App\Http\Middleware\AuthenticateStaffSession;
use App\Http\Middleware\EnforceLicenseWriteAccess;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Http\Middleware\VerifyCsrfToken;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

/*
|--------------------------------------------------------------------------
| Platform, Biometric Kiosk & WhatsApp Gateway Routes (F-01, F-06..08, F-10..12, F-24, F-31)
|--------------------------------------------------------------------------
*/

$statelessWithoutWeb = [
    EncryptCookies::class,
    AddQueuedCookiesToResponse::class,
    StartSession::class,
    ShareErrorsFromSession::class,
    ValidateCsrfToken::class,
    VerifyCsrfToken::class,
];

// Staff & student session-authenticated API routes (CSRF + session protected)
Route::prefix('api/v1')
    ->middleware([ValidateCsrfToken::class, AuthenticateStaffSession::class])
    ->group(function (): void {
        // F-01: Setup Wizard & School Settings
        Route::middleware('permission:school.settings')->group(function (): void {
            Route::get('setup', [SetupController::class, 'show']);
            Route::get('settings', [SetupController::class, 'show']);

            Route::middleware(EnforceLicenseWriteAccess::class)->group(function (): void {
                Route::put('setup', [SetupController::class, 'update']);
                Route::post('setup/complete', [SetupController::class, 'complete']);
                Route::patch('settings', [SetupController::class, 'update']);
            });
        });

        // Platform super admin: TATAP shared WhatsApp gateway (separate from school WA).
        Route::get('platform/whatsapp', [NotificationController::class, 'platformStatus']);
        Route::get('platform/whatsapp/qr', [NotificationController::class, 'platformQr']);

        // F-07: Offline Ed25519 License (activation stays callable during READ_ONLY to allow recovery)
        Route::middleware('permission:license.manage')->group(function (): void {
            Route::get('license', [LicenseController::class, 'show']);
            Route::post('license', [LicenseController::class, 'activate']);
            Route::post('license/activate', [LicenseController::class, 'activate']);
        });

        // F-07: Backups & Restore Verification
        Route::middleware('permission:backup.manage')->group(function (): void {
            Route::get('backups', [BackupController::class, 'index']);
            Route::post('backups', [BackupController::class, 'store']);
            Route::post('backups/restore', [BackupController::class, 'restore']);
        });

        // F-08: Audit Log Viewer & Time-Limited Support Access
        Route::get('audit', [AuditController::class, 'index'])
            ->middleware('permission:audit.view');
        Route::post('support/session', [AuditController::class, 'startSupportSession'])
            ->middleware('permission:support.access');

        // F-06: Kiosk Device Registry (GET enforces device.view/device.manage + D-04 satpam exclusion)
        Route::get('devices', [DeviceController::class, 'index']);
        Route::middleware(['permission:device.manage', EnforceLicenseWriteAccess::class])->group(function (): void {
            Route::post('devices', [DeviceController::class, 'store']);
            Route::post('devices/{id}/rotate', [DeviceController::class, 'rotate']);
            Route::post('devices/{id}/revoke', [DeviceController::class, 'revoke']);
        });

        // F-24: Dynamic Student TOTP QR Card
        Route::get('me/card/qr', [StudentCardController::class, 'qr'])
            ->middleware('permission:student.card');

        // F-31: WhatsApp Templates, Outbox, Test Dispatch & Gateway Status
        Route::middleware('permission:notification.manage')->group(function (): void {
            Route::get('wa-templates', [NotificationController::class, 'indexTemplates']);
            Route::get('outbox', [NotificationController::class, 'indexOutbox']);
            Route::post('outbox/{id}/retry', [NotificationController::class, 'retryOutbox']);
            Route::post('notifications/test', [NotificationController::class, 'sendTest']);
            Route::get('whatsapp/status', [NotificationController::class, 'status']);
            Route::get('whatsapp/qr', [NotificationController::class, 'qr']);

            Route::middleware(EnforceLicenseWriteAccess::class)->group(function (): void {
                Route::post('wa-templates', [NotificationController::class, 'storeTemplate']);
                Route::patch('wa-templates/{id}', [NotificationController::class, 'updateTemplate']);
            });
        });
    });

// Stateless Kiosk & Webhook API routes (NO web session, NO CSRF, NEVER blocked by READ_ONLY license)
Route::prefix('api/v1')
    ->withoutMiddleware($statelessWithoutWeb)
    ->group(function (): void {
        // One-time pairing code exchange (unauthenticated by device token)
        Route::post('kiosk/pair', [KioskApiController::class, 'pair']);

        // HMAC + Bearer device-authenticated kiosk endpoints
        Route::prefix('kiosk')
            ->middleware(AuthenticateKioskDevice::class)
            ->group(function (): void {
                Route::get('config', [KioskApiController::class, 'config']);
                Route::post('verify-face', [KioskApiController::class, 'verifyFace']);
                Route::post('verify-qr', [KioskApiController::class, 'verifyQr']);
                Route::post('sync-batch', [KioskApiController::class, 'syncBatch']);
                Route::post('passes/validate', [KioskApiController::class, 'validatePass']);
            });

        // Inbound WhatsApp gateway webhooks (WAHA & Cloud API, raw-body HMAC verified)
        Route::post('webhooks/whatsapp', [WhatsAppWebhookController::class, 'handle']);
        Route::post('webhooks/wa', [WhatsAppWebhookController::class, 'handle']);
    });
