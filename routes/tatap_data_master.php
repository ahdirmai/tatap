<?php

use App\Http\Controllers\ConsentDsrController;
use App\Http\Controllers\DataMasterController;
use App\Http\Controllers\EnrollmentController;
use App\Http\Controllers\ImportPromotionController;
use App\Http\Middleware\AuthenticateParentPortal;
use App\Http\Middleware\AuthenticateStaffSession;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Support\Facades\Route;

// F-02, F-03, F-09, F-15 API routes (03 §2.1/§4.2, 12 §3).
Route::prefix('api/v1')->middleware(ValidateCsrfToken::class)->group(function (): void {
    // Staff-authenticated endpoints.
    Route::middleware(AuthenticateStaffSession::class)->group(function (): void {
        // F-03 Data Master & Data Health
        Route::get('master/health', [DataMasterController::class, 'health']);
        Route::post('master/{entity}/bulk', [DataMasterController::class, 'bulk'])
            ->middleware('permission:master.manage');
        Route::get('master/{entity}', [DataMasterController::class, 'index']);
        Route::get('master/{entity}/{id}', [DataMasterController::class, 'show']);
        Route::post('master/{entity}', [DataMasterController::class, 'store'])
            ->middleware('permission:master.manage');
        Route::patch('master/{entity}/{id}', [DataMasterController::class, 'update'])
            ->middleware('permission:master.manage');
        Route::delete('master/{entity}/{id}', [DataMasterController::class, 'destroyForbidden'])
            ->middleware('permission:master.manage');

        // F-02 Dapodik Import & Batch Promotion
        Route::get('imports', [ImportPromotionController::class, 'index']);
        Route::post('imports', [ImportPromotionController::class, 'store'])
            ->middleware('permission:master.import');
        Route::get('imports/{id}', [ImportPromotionController::class, 'show']);
        Route::get('imports/{id}/errors', [ImportPromotionController::class, 'errors']);
        Route::post('promotions', [ImportPromotionController::class, 'promote']);

        // F-15 Consent-Gated Biometric Enrollment
        Route::get('enrollment/batches', [EnrollmentController::class, 'index']);
        Route::post('enrollment/batches', [EnrollmentController::class, 'store'])
            ->middleware('permission:enrollment.manage');
        Route::post('enrollment/reviews/{id}/decide', [EnrollmentController::class, 'decideReview'])
            ->middleware('permission:enrollment.manage');

        // F-09 Consents & Data Subject Requests (staff surface)
        Route::get('consents', [ConsentDsrController::class, 'indexConsents']);
        Route::post('consents', [ConsentDsrController::class, 'mutateConsent'])
            ->middleware('permission:consent.manage');
        Route::get('dsr', [ConsentDsrController::class, 'indexDsr']);
        Route::post('dsr', [ConsentDsrController::class, 'storeDsr'])
            ->middleware('permission:consent.manage');
    });

    // F-09 Parent Portal Consents & Data Subject Requests (child-scoped via Magic Link session).
    Route::middleware([AuthenticateParentPortal::class, 'permission:consent.manage'])->group(function (): void {
        Route::get('portal/consents', [ConsentDsrController::class, 'portalIndexConsents']);
        Route::post('portal/consents', [ConsentDsrController::class, 'portalMutateConsent']);
        Route::get('portal/dsr', [ConsentDsrController::class, 'portalIndexDsr']);
        Route::post('portal/dsr', [ConsentDsrController::class, 'portalStoreDsr']);
    });
});
