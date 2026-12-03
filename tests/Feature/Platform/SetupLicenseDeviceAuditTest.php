<?php

namespace Tests\Feature\Platform;

use App\Services\LicenseService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Auth\AuthTestCase;

class SetupLicenseDeviceAuditTest extends AuthTestCase
{
    /** @var list<string> */
    private array $tempFiles = [];

    protected function tearDown(): void
    {
        foreach ($this->tempFiles as $file) {
            if (is_file($file)) {
                @unlink($file);
            }
        }
        $this->tempFiles = [];

        parent::tearDown();
    }

    public function test_setup_wizard_reads_draft_upserts_singleton_validates_geofence_and_completes(): void
    {
        $operator = $this->createUser('OP-SETUP-01', ['operator_tu']);
        $teacher = $this->createUser('GURU-SETUP-01', ['guru_mapel']);

        // Unauthorized role denied 403
        $this->login($teacher);
        $this->getJson('/api/v1/setup')
            ->assertForbidden()
            ->assertHeader('Cache-Control', 'no-store, private');

        // Operator sees default draft
        $this->login($operator);
        $draft = $this->getJson('/api/v1/setup');
        $draft->assertOk()
            ->assertJsonPath('data.completed', false)
            ->assertJsonPath('data.settings.timezone', 'Asia/Jakarta')
            ->assertJsonPath('data.license.status', 'UNLICENSED');
        $this->assertStringContainsString('no-store', (string) $draft->headers->get('Cache-Control'));

        // Cannot complete before saving required school fields
        $this->postJson('/api/v1/setup/complete')
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'SETUP_INCOMPLETE');

        // Rejects invalid geofence coordinates outside Indonesia bounds (-11..6, 95..141)
        $this->putJson('/api/v1/setup', [
            'npsn' => '20100099',
            'school_name' => 'SMAN 1 Nusantara',
            'geofence_lat' => 35.6895,
            'geofence_lng' => 139.6917,
        ])->assertUnprocessable();

        // Rejects invalid gate schedule order
        $this->putJson('/api/v1/setup', [
            'npsn' => '20100099',
            'school_name' => 'SMAN 1 Nusantara',
            'gate_open_time' => '08:00',
            'late_after_time' => '07:00',
            'dismissal_time' => '15:00',
        ])->assertUnprocessable()
            ->assertJsonPath('error.code', 'INVALID_GATE_SCHEDULE');

        // Valid upsert persists singleton id=1 and audits
        $this->putJson('/api/v1/setup', [
            'npsn' => '20100099',
            'school_name' => 'SMAN 1 Nusantara',
            'address' => 'Jl. Merdeka No. 1, Jakarta',
            'principal_name' => 'Dra. Kartini',
            'principal_nip' => '197001011995012001',
            'primary_color' => '#D9F99D',
            'timezone' => 'Asia/Jakarta',
            'gate_open_time' => '06:00',
            'late_after_time' => '07:00',
            'dismissal_time' => '15:00',
            'geofence_lat' => -6.2088,
            'geofence_lng' => 106.8456,
            'geofence_radius_meters' => 120,
            'face_match_threshold' => 0.450,
            'face_match_margin' => 0.060,
            'max_students' => 1200,
        ])->assertOk()
            ->assertJsonPath('data.settings.npsn', '20100099')
            ->assertJsonPath('data.settings.max_students', 1200);

        $this->assertDatabaseHas('school_settings', [
            'id' => 1,
            'npsn' => '20100099',
            'school_name' => 'SMAN 1 Nusantara',
        ]);

        // Complete setup
        $this->postJson('/api/v1/setup/complete')
            ->assertOk()
            ->assertJsonPath('data.completed', true);

        $this->getJson('/api/v1/setup')
            ->assertOk()
            ->assertJsonPath('data.completed', true);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $operator->id,
            'action' => 'school_settings.updated',
            'entity_type' => 'school_settings',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $operator->id,
            'action' => 'setup.completed',
            'entity_type' => 'school_settings',
        ]);
    }

    public function test_ed25519_license_2_of_3_fingerprint_grace_read_only_and_clock_rollback(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-03 08:00:00', 'UTC'));

        $keypair = sodium_crypto_sign_keypair();
        $publicKey = sodium_crypto_sign_publickey($keypair);
        $secretKey = sodium_crypto_sign_secretkey($keypair);

        $licenseFile = storage_path('license/test_school_'.uniqid().'.lic');
        $this->tempFiles[] = $licenseFile;

        config([
            'tatap.license.public_key' => base64_encode($publicKey),
            'tatap.license.path' => $licenseFile,
            'tatap.license.grace_days' => 14,
        ]);

        $operator = $this->createUser('OP-LIC-01', ['operator_tu']);
        $this->login($operator);

        /** @var LicenseService $licenseService */
        $licenseService = app(LicenseService::class);
        $components = $licenseService->hardwareComponents();

        // 2-of-3 hardware match (machine_id + hostname match, disk_cpu differs)
        $twoOfThreeFp = sprintf('v1:%s:%s:%s', $components['machine_id'], $components['hostname'], 'deadbeefdeadbeef');

        // Tampered signature must be rejected 422
        $tampered = json_encode([
            'payload' => [
                'school_name' => 'SMAN 1 Nusantara',
                'npsn' => '20100001',
                'fingerprint' => $twoOfThreeFp,
                'expires_at' => '2027-01-01T00:00:00Z',
            ],
            'signature' => base64_encode(str_repeat("\x00", SODIUM_CRYPTO_SIGN_BYTES)),
        ]);

        $this->postJson('/api/v1/license/activate', ['license_key' => $tampered])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'INVALID_LICENSE');

        // Valid signed Ed25519 license activates cleanly
        $validLicense = LicenseService::signPayload([
            'school_name' => 'SMAN 1 Nusantara',
            'npsn' => '20100001',
            'fingerprint' => $twoOfThreeFp,
            'expires_at' => '2026-12-20T00:00:00Z',
            'max_students' => 1500,
            'grace_days' => 14,
        ], base64_encode($secretKey));

        $this->postJson('/api/v1/license/activate', ['license_key' => $validLicense])
            ->assertOk()
            ->assertJsonPath('data.status', 'ACTIVE')
            ->assertJsonPath('data.signature_verified', true)
            ->assertJsonPath('data.fingerprint_matched', true)
            ->assertJsonPath('data.max_students', 1500);

        $this->assertFileExists($licenseFile);

        // Advance past expiry (2026-12-22) -> re-login because 12h session expired -> enters GRACE (14 days)
        Carbon::setTestNow(Carbon::parse('2026-12-22 08:00:00', 'UTC'));
        $this->login($operator);
        $this->getJson('/api/v1/license')
            ->assertOk()
            ->assertJsonPath('data.status', 'GRACE')
            ->assertJsonPath('data.grace_days_remaining', 14);

        // During GRACE, admin writes are still permitted
        $this->putJson('/api/v1/setup', [
            'npsn' => '20100001',
            'school_name' => 'SMAN 1 Nusantara Updated',
        ])->assertOk();

        // Advance past 14-day grace (2027-01-06) -> re-login -> enters READ_ONLY
        Carbon::setTestNow(Carbon::parse('2027-01-06 09:00:00', 'UTC'));
        $this->login($operator);
        $this->getJson('/api/v1/license')
            ->assertOk()
            ->assertJsonPath('data.status', 'READ_ONLY')
            ->assertJsonPath('data.grace_days_remaining', 0);

        // EnforceLicenseWriteAccess blocks administrative mutations with 403 LICENSE_READ_ONLY
        $this->putJson('/api/v1/setup', [
            'npsn' => '20100001',
            'school_name' => 'Blocked Write',
        ])->assertForbidden()
            ->assertJsonPath('error.code', 'LICENSE_READ_ONLY');

        $this->postJson('/api/v1/devices', [
            'code' => 'KIOSK-BLOCKED-01',
            'name' => 'Gerbang Utara',
        ])->assertForbidden()
            ->assertJsonPath('error.code', 'LICENSE_READ_ONLY');

        // Reads still work in READ_ONLY
        $this->getJson('/api/v1/setup')->assertOk();

        // Clock rollback attempt (move clock backwards by 10 days to 2026-12-27) cannot bypass READ_ONLY!
        Carbon::setTestNow(Carbon::parse('2026-12-27 08:00:00', 'UTC'));
        $this->login($operator);
        $this->getJson('/api/v1/license')
            ->assertOk()
            ->assertJsonPath('data.clock_rollback_detected', true)
            ->assertJsonPath('data.status', 'READ_ONLY');

        // Re-activating a fresh valid license recovers from READ_ONLY
        Carbon::setTestNow(Carbon::parse('2027-01-07 08:00:00', 'UTC'));
        $this->login($operator);
        $renewedLicense = LicenseService::signPayload([
            'school_name' => 'SMAN 1 Nusantara',
            'npsn' => '20100001',
            'fingerprint' => $licenseService->hardwareFingerprint(),
            'expires_at' => '2028-01-01T00:00:00Z',
            'grace_days' => 14,
        ], base64_encode($secretKey));

        $this->postJson('/api/v1/license', ['license_key' => $renewedLicense])
            ->assertOk()
            ->assertJsonPath('data.status', 'ACTIVE');

        // 1-of-3 fingerprint mismatch enters GRACE
        $oneOfThreeFp = sprintf('v1:%s:%s:%s', $components['machine_id'], '1111111111111111', '2222222222222222');
        $mismatchedLicense = LicenseService::signPayload([
            'school_name' => 'SMAN 1 Nusantara',
            'npsn' => '20100001',
            'fingerprint' => $oneOfThreeFp,
            'expires_at' => '2028-01-01T00:00:00Z',
            'grace_days' => 14,
        ], base64_encode($secretKey));

        $this->postJson('/api/v1/license/activate', ['license_key' => $mismatchedLicense])
            ->assertOk()
            ->assertJsonPath('data.fingerprint_matched', false)
            ->assertJsonPath('data.status', 'GRACE');
    }

    public function test_backups_create_list_verify_restore_and_audit_and_support_session(): void
    {
        $superAdmin = $this->createUser('SUPER-01', ['super_admin']);
        $operator = $this->createUser('OP-BKP-01', ['operator_tu']);

        $this->login($operator);

        // Create backup snapshot
        $created = $this->postJson('/api/v1/backups');
        $created->assertCreated()
            ->assertJsonStructure(['data' => ['filename', 'format', 'size_bytes', 'sha256', 'created_at', 'table_counts']]);

        $filename = (string) $created->json('data.filename');
        $sha256 = (string) $created->json('data.sha256');
        $backupPath = storage_path('app/private/backups/'.$filename);
        $this->tempFiles[] = $backupPath;
        $this->tempFiles[] = $backupPath.'.meta.json';

        $this->assertFileExists($backupPath);

        // Restore requires confirmation when mode=restore
        $this->postJson('/api/v1/backups/restore', [
            'filename' => $filename,
            'mode' => 'restore',
        ])->assertUnprocessable()
            ->assertJsonPath('error.code', 'RESTORE_CONFIRMATION_REQUIRED');

        // Bad checksum fails 422 CHECKSUM_MISMATCH
        $this->postJson('/api/v1/backups/restore', [
            'filename' => $filename,
            'expected_sha256' => str_repeat('a', 64),
            'mode' => 'dry_run',
        ])->assertUnprocessable()
            ->assertJsonPath('error.code', 'CHECKSUM_MISMATCH');

        // Valid dry-run verification succeeds & logs audit
        $this->postJson('/api/v1/backups/restore', [
            'filename' => $filename,
            'expected_sha256' => $sha256,
            'mode' => 'dry_run',
        ])->assertOk()
            ->assertJsonPath('data.verified', true)
            ->assertJsonPath('data.sha256', $sha256);

        // Listing includes created backup and last restore drill
        $list = $this->getJson('/api/v1/backups');
        $list->assertOk()
            ->assertJsonPath('meta.last_restore_drill.filename', $filename);

        // Operator cannot open super_admin support session
        $this->postJson('/api/v1/support/session', [
            'reason' => 'Investigasi kendala sinkronisasi kiosk',
        ])->assertForbidden();

        // Super admin can open audited 4h support session
        $this->login($superAdmin);
        $support = $this->postJson('/api/v1/support/session', [
            'reason' => 'Investigasi kendala sinkronisasi kiosk',
            'ticket_ref' => 'INC-2026-0042',
        ]);
        $support->assertCreated()
            ->assertJsonPath('data.duration_hours', 4)
            ->assertJsonPath('data.ticket_ref', 'INC-2026-0042');

        // Paginated filterable audit log viewer
        $audit = $this->getJson('/api/v1/audit?action=support.session.started&actor_id='.$superAdmin->id);
        $audit->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.action', 'support.session.started')
            ->assertJsonPath('data.0.entity_type', 'support_session');
    }

    public function test_device_registry_rbac_d04_satpam_exclusion_and_never_exposes_secret(): void
    {
        $operator = $this->createUser('OP-DEV-01', ['operator_tu']);
        $satpam = $this->createUser('SATPAM-01', ['satpam']);
        $satpamPiket = $this->createUser('SATPAM-PIKET-01', ['satpam', 'guru_piket']);
        $kepsek = $this->createUser('KEPSEK-01', ['kepala_sekolah']);

        $this->login($operator);

        $created = $this->postJson('/api/v1/devices', [
            'code' => 'KIOSK-GERBANG-01',
            'name' => 'Kiosk Gerbang Utama',
            'location' => 'Gerbang Depan',
        ]);
        $created->assertCreated()
            ->assertJsonPath('data.code', 'KIOSK-GERBANG-01')
            ->assertJsonStructure(['data' => ['id', 'code', 'name', 'pairing_code', 'pairing_expires_at']]);

        $deviceId = (string) $created->json('data.id');

        // GET /api/v1/devices never exposes secret_encrypted or pairing_code
        $list = $this->getJson('/api/v1/devices')->assertOk();
        $first = $list->json('data.0');
        $this->assertArrayNotHasKey('secret_encrypted', $first);
        $this->assertArrayNotHasKey('hmac_secret', $first);
        $this->assertArrayNotHasKey('pairing_code', $first);

        // D-04: pure satpam is denied GET /api/v1/devices (403)
        $this->login($satpam);
        $this->getJson('/api/v1/devices')->assertForbidden();

        // Multi-role satpam + guru_piket IS allowed
        $this->login($satpamPiket);
        $this->getJson('/api/v1/devices')->assertOk();

        // kepala_sekolah IS allowed read-only, denied write
        $this->login($kepsek);
        $this->getJson('/api/v1/devices')->assertOk();
        $this->postJson('/api/v1/devices', ['code' => 'KIOSK-02', 'name' => 'Blocked'])->assertForbidden();

        // Rotate and revoke by operator_tu
        $this->login($operator);
        $rotated = $this->postJson("/api/v1/devices/{$deviceId}/rotate");
        $rotated->assertOk()
            ->assertJsonStructure(['data' => ['device_id', 'device_token', 'hmac_secret', 'pairing_code']]);

        $this->postJson("/api/v1/devices/{$deviceId}/revoke")
            ->assertOk()
            ->assertJsonPath('data.is_active', false);

        $this->assertDatabaseHas('devices', ['id' => $deviceId, 'is_active' => false]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'device.rotated', 'entity_id' => $deviceId]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'device.revoked', 'entity_id' => $deviceId]);
    }
}
