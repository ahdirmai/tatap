<?php

namespace Tests\Feature\Kiosk;

use App\Services\BiometricClient;
use App\Services\LicenseService;
use Database\Seeders\DefaultWaTemplatesSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\Feature\Auth\AuthTestCase;

class KioskBiometricQrSyncTest extends AuthTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DefaultWaTemplatesSeeder::class);

        DB::table('school_settings')->updateOrInsert(['id' => 1], [
            'npsn' => '20100123',
            'school_name' => 'SMAN 1 TATAP',
            'timezone' => 'Asia/Jakarta',
            'gate_open_time' => '06:00',
            'late_after_time' => '07:00',
            'dismissal_time' => '15:00',
            'face_match_threshold' => 0.450,
            'face_match_margin' => 0.060,
            'max_students' => 1000,
            'license_key' => null,
            'license_fingerprint' => null,
            'license_expires_at' => null,
            'license_grace_started_at' => null,
            'license_last_seen_at' => null,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function test_kiosk_pairing_hmac_security_rotation_revocation_and_read_only_exemption(): void
    {
        $operator = $this->createUser('OP-KIOSK-01', ['operator_tu']);
        $this->login($operator);

        $created = $this->postJson('/api/v1/devices', [
            'code' => 'KIOSK-UTAMA-01',
            'name' => 'Gerbang Utama',
            'location' => 'Lobby Depan',
        ])->assertCreated();

        $deviceId = (string) $created->json('data.id');
        $pairingCode = (string) $created->json('data.pairing_code');

        // Pair WITHOUT session or CSRF (even with CSRF middleware enabled!)
        $paired = $this->withMiddleware()
            ->postJson('/api/v1/kiosk/pair', ['pairing_code' => $pairingCode]);
        $paired->assertOk()
            ->assertJsonPath('data.device_id', $deviceId)
            ->assertJsonPath('data.code', 'KIOSK-UTAMA-01')
            ->assertJsonStructure(['data' => ['device_token', 'hmac_secret']]);

        $token = (string) $paired->json('data.device_token');
        $secret = (string) $paired->json('data.hmac_secret');

        // Reusing one-time pairing code fails 401
        $this->postJson('/api/v1/kiosk/pair', ['pairing_code' => $pairingCode])
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'PAIRING_CODE_INVALID');

        // Valid signed GET /api/v1/kiosk/config succeeds and updates last_seen_at
        $ts = (string) now()->getTimestamp();
        $sig = hash_hmac('sha256', $ts.'.', $secret);

        $this->withHeaders([
            'Authorization' => 'Bearer '.$token,
            'X-Device-Id' => $deviceId,
            'X-Timestamp' => $ts,
            'X-Signature' => $sig,
        ])->getJson('/api/v1/kiosk/config')
            ->assertOk()
            ->assertJsonPath('data.school.name', 'SMAN 1 TATAP')
            ->assertJsonPath('data.limits.offline_queue_cap', 500)
            ->assertJsonPath('data.limits.sync_batch_max_events', 100);

        // Stale timestamp (> 60s) rejected 401 BEFORE biometric call
        Http::fake();
        $staleTs = (string) (now()->getTimestamp() - 120);
        $body = json_encode(['client_event_id' => (string) Str::uuid(), 'direction' => 'IN']);
        $this->call(
            'POST',
            '/api/v1/kiosk/verify-face',
            [],
            [],
            [],
            $this->hmacServerHeaders($token, $secret, $deviceId, $body, $staleTs),
            $body,
        )->assertUnauthorized()
            ->assertJsonPath('error.code', 'DEVICE_TIMESTAMP_STALE');
        Http::assertNothingSent();

        // Bad HMAC signature rejected 401 BEFORE biometric call
        $this->call(
            'POST',
            '/api/v1/kiosk/verify-face',
            [],
            [],
            [],
            [
                'HTTP_AUTHORIZATION' => 'Bearer '.$token,
                'HTTP_X_DEVICE_ID' => $deviceId,
                'HTTP_X_TIMESTAMP' => (string) now()->getTimestamp(),
                'HTTP_X_SIGNATURE' => str_repeat('0', 64),
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
            ],
            $body,
        )->assertUnauthorized()
            ->assertJsonPath('error.code', 'DEVICE_SIGNATURE_INVALID');
        Http::assertNothingSent();

        // Kiosk config MUST still work when school license is READ_ONLY!
        DB::table('school_settings')->where('id', 1)->update([
            'license_key' => json_encode(['expires_at' => '2020-01-01T00:00:00Z', 'fingerprint' => 'bad']),
            'license_fingerprint' => 'bad',
            'license_expires_at' => Carbon::parse('2020-01-01 00:00:00', 'UTC'),
            'license_grace_started_at' => Carbon::parse('2020-01-02 00:00:00', 'UTC'),
        ]);
        $this->assertSame(LicenseService::STATE_READ_ONLY, app(LicenseService::class)->status()['status']);

        $nowTs = (string) now()->getTimestamp();
        $this->withHeaders([
            'Authorization' => 'Bearer '.$token,
            'X-Device-Id' => $deviceId,
            'X-Timestamp' => $nowTs,
            'X-Signature' => hash_hmac('sha256', $nowTs.'.', $secret),
        ])->getJson('/api/v1/kiosk/config')->assertOk();

        // Reset license to unlicensed for rotation/revocation checks
        DB::table('school_settings')->where('id', 1)->update([
            'license_key' => null,
            'license_grace_started_at' => null,
        ]);

        // Rotate secret -> old token immediately rejected 401, new token works
        $this->login($operator);
        $rotated = $this->postJson("/api/v1/devices/{$deviceId}/rotate")->assertOk();
        $newToken = (string) $rotated->json('data.device_token');
        $newSecret = (string) $rotated->json('data.hmac_secret');

        $this->withHeaders([
            'Authorization' => 'Bearer '.$token,
            'X-Timestamp' => $nowTs,
            'X-Signature' => hash_hmac('sha256', $nowTs.'.', $secret),
        ])->getJson('/api/v1/kiosk/config')->assertUnauthorized();

        $this->withHeaders([
            'Authorization' => 'Bearer '.$newToken,
            'X-Timestamp' => $nowTs,
            'X-Signature' => hash_hmac('sha256', $nowTs.'.', $newSecret),
        ])->getJson('/api/v1/kiosk/config')->assertOk();

        // Revoke -> new token also immediately rejected 401
        $this->postJson("/api/v1/devices/{$deviceId}/revoke")->assertOk();
        $this->withHeaders([
            'Authorization' => 'Bearer '.$newToken,
            'X-Timestamp' => $nowTs,
            'X-Signature' => hash_hmac('sha256', $nowTs.'.', $newSecret),
        ])->getJson('/api/v1/kiosk/config')
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'DEVICE_REVOKED');
    }

    public function test_verify_face_pgvector_match_late_spoof_no_match_ambiguous_and_wa_outbox(): void
    {
        Queue::fake();
        Carbon::setTestNow(Carbon::parse('2026-12-03 06:45:00', 'Asia/Jakarta'));

        [$deviceId, $token, $secret] = $this->provisionPairedKiosk();
        [$studentA, $studentB, $guardianA] = $this->seedStudentsWithEmbeddings();

        $vecA = $this->unitVector(0);
        $vecUnrelated = $this->unitVector(50);
        // Almost equidistant between axis 0 and axis 1 -> triggers AMBIGUOUS (sim ~0.72 vs ~0.69, margin ~0.03 < 0.06)
        $vecAmbiguous = $this->blendUnitVectors(0, 1, 0.72, 0.694);

        Http::fake([
            '*/v1/embed' => Http::sequence()
                ->push(['embedding' => $vecA, 'quality_score' => 0.94, 'spoof_score' => 0.05, 'is_spoof' => false, 'model_version' => 'sface-2021dec'], 200)
                ->push(['embedding' => $vecA, 'quality_score' => 0.92, 'spoof_score' => 0.04, 'is_spoof' => false, 'model_version' => 'sface-2021dec'], 200)
                ->push(['embedding' => $vecA, 'quality_score' => 0.90, 'spoof_score' => 0.91, 'is_spoof' => true, 'model_version' => 'sface-2021dec'], 200)
                ->push(['embedding' => $vecUnrelated, 'quality_score' => 0.88, 'spoof_score' => 0.02, 'is_spoof' => false, 'model_version' => 'sface-2021dec'], 200)
                ->push(['embedding' => $vecAmbiguous, 'quality_score' => 0.89, 'spoof_score' => 0.03, 'is_spoof' => false, 'model_version' => 'sface-2021dec'], 200)
                ->push(['error' => 'model_unavailable'], 503),
        ]);

        $fakeCropBase64 = base64_encode('fake-jpeg-bytes-256x256');
        $eventOnTime = (string) Str::uuid();

        // 1. ON_TIME MATCH for student A (06:45 WIB)
        $resp = $this->signedKioskJsonPost('/api/v1/kiosk/verify-face', [
            'client_event_id' => $eventOnTime,
            'direction' => 'IN',
            'occurred_at' => '2026-12-03T06:45:00+07:00',
            'face_crop_base64' => $fakeCropBase64,
        ], $token, $secret, $deviceId);

        $resp->assertOk()
            ->assertJsonPath('decision', 'MATCH')
            ->assertJsonPath('user.id', $studentA->id)
            ->assertJsonPath('user.classroom', 'XI IPA 2')
            ->assertJsonPath('attendance.status', 'ON_TIME')
            ->assertJsonPath('tts_message', 'Presensi tercatat. Terima kasih.');

        // Kiosk display response MUST NOT leak identity_number / NISN!
        $this->assertStringNotContainsString($studentA->identity_number, $resp->getContent());

        // attendance_days + magic_link_tokens + GATE_CHECKIN outbox created
        $this->assertDatabaseHas('attendance_days', [
            'user_id' => $studentA->id,
            'attendance_date' => '2026-12-03',
            'day_status' => 'HADIR',
        ]);
        $this->assertDatabaseHas('magic_link_tokens', [
            'user_id' => $guardianA->id,
            'student_id' => $studentA->id,
            'purpose' => 'PARENT_VIEW',
        ]);
        $this->assertDatabaseHas('notifications_outbox', [
            'recipient' => '6281234567890',
            'template' => 'GATE_CHECKIN',
            'status' => 'PENDING',
        ]);

        // 2. Idempotent retry with same client_event_id -> DUPLICATE without re-calling biometric
        $this->signedKioskJsonPost('/api/v1/kiosk/verify-face', [
            'client_event_id' => $eventOnTime,
            'direction' => 'IN',
            'occurred_at' => '2026-12-03T06:45:00+07:00',
            'face_crop_base64' => $fakeCropBase64,
        ], $token, $secret, $deviceId)
            ->assertOk()
            ->assertJsonPath('decision', 'DUPLICATE');

        // 3. LATE IN on next day (07:18 WIB -> 18 late_minutes, GATE_LATE)
        Carbon::setTestNow(Carbon::parse('2026-12-04 07:18:00', 'Asia/Jakarta'));
        $eventLate = (string) Str::uuid();
        $this->signedKioskJsonPost('/api/v1/kiosk/verify-face', [
            'client_event_id' => $eventLate,
            'direction' => 'IN',
            'occurred_at' => '2026-12-04T07:18:00+07:00',
            'face_crop_base64' => $fakeCropBase64,
        ], $token, $secret, $deviceId)
            ->assertOk()
            ->assertJsonPath('attendance.status', 'LATE')
            ->assertJsonPath('attendance.late_minutes', 18);

        $this->assertDatabaseHas('attendance_days', [
            'user_id' => $studentA->id,
            'attendance_date' => '2026-12-04',
            'day_status' => 'TERLAMBAT',
            'late_minutes' => 18,
        ]);
        $this->assertDatabaseHas('notifications_outbox', [
            'recipient' => '6281234567890',
            'template' => 'GATE_LATE',
        ]);

        // 4. SPOOF_SUSPECT -> 422, logged in gate_scan_attempts, ZERO identity leaked
        $spoofEvent = (string) Str::uuid();
        $spoofResp = $this->signedKioskJsonPost('/api/v1/kiosk/verify-face', [
            'client_event_id' => $spoofEvent,
            'direction' => 'IN',
            'occurred_at' => '2026-12-04T07:19:00+07:00',
            'face_crop_base64' => $fakeCropBase64,
        ], $token, $secret, $deviceId);
        $spoofResp->assertUnprocessable()
            ->assertJsonPath('error.code', 'SPOOF_SUSPECT')
            ->assertJsonMissingPath('user');
        $this->assertStringNotContainsString($studentA->full_name, $spoofResp->getContent());
        $this->assertDatabaseHas('gate_scan_attempts', [
            'client_event_id' => $spoofEvent,
            'result' => 'SPOOF_SUSPECT',
        ]);

        // 5. NO_MATCH -> 422, logged in gate_scan_attempts, ZERO candidate leaked
        $noMatchEvent = (string) Str::uuid();
        $noMatchResp = $this->signedKioskJsonPost('/api/v1/kiosk/verify-face', [
            'client_event_id' => $noMatchEvent,
            'direction' => 'IN',
            'occurred_at' => '2026-12-04T07:20:00+07:00',
            'face_crop_base64' => $fakeCropBase64,
        ], $token, $secret, $deviceId);
        $noMatchResp->assertUnprocessable()
            ->assertJsonPath('error.code', 'NO_MATCH')
            ->assertJsonMissingPath('user');
        $this->assertDatabaseHas('gate_scan_attempts', [
            'client_event_id' => $noMatchEvent,
            'result' => 'NO_MATCH',
        ]);

        // 6. AMBIGUOUS -> 422, logged in gate_scan_attempts, ZERO candidate names leaked
        $ambigEvent = (string) Str::uuid();
        $ambigResp = $this->signedKioskJsonPost('/api/v1/kiosk/verify-face', [
            'client_event_id' => $ambigEvent,
            'direction' => 'IN',
            'occurred_at' => '2026-12-04T07:21:00+07:00',
            'face_crop_base64' => $fakeCropBase64,
        ], $token, $secret, $deviceId);
        $ambigResp->assertUnprocessable()
            ->assertJsonPath('error.code', 'AMBIGUOUS')
            ->assertJsonMissingPath('user');
        $this->assertStringNotContainsString($studentA->full_name, $ambigResp->getContent());
        $this->assertStringNotContainsString($studentB->full_name, $ambigResp->getContent());
        $this->assertDatabaseHas('gate_scan_attempts', [
            'client_event_id' => $ambigEvent,
            'result' => 'AMBIGUOUS',
        ]);

        // 7. Biometric 503 -> returns 503 BIOMETRIC_UNAVAILABLE (fallback to QR)
        $outageEvent = (string) Str::uuid();
        $this->signedKioskJsonPost('/api/v1/kiosk/verify-face', [
            'client_event_id' => $outageEvent,
            'direction' => 'IN',
            'occurred_at' => '2026-12-04T07:22:00+07:00',
            'face_crop_base64' => $fakeCropBase64,
        ], $token, $secret, $deviceId)
            ->assertStatus(503)
            ->assertJsonPath('error.code', 'BIOMETRIC_UNAVAILABLE');
    }

    public function test_totp_student_card_verify_qr_replay_and_expiry(): void
    {
        Queue::fake();
        // Start at :02 so current 10s step has 8s remaining
        Carbon::setTestNow(Carbon::parse('2026-12-03 06:50:02', 'Asia/Jakarta'));

        [$deviceId, $token, $secret] = $this->provisionPairedKiosk();
        $student = $this->createUser('0099112233', ['siswa']);
        $student->update(['full_name' => 'Rani Wijaya']);
        $teacher = $this->createUser('GURU-QR-01', ['guru_mapel']);

        // Non-student cannot access /api/v1/me/card/qr
        $this->login($teacher);
        $this->getJson('/api/v1/me/card/qr')->assertForbidden();

        // Student fetches dynamic TOTP QR (auto-provisions encrypted secret, never sends secret)
        $this->login($student);
        $cardResp = $this->getJson('/api/v1/me/card/qr');
        $cardResp->assertOk()
            ->assertJsonPath('data.step_seconds', 10)
            ->assertJsonStructure(['data' => ['qr_payload', 'expires_in', 'step_seconds', 'expires_at']]);

        $qrPayload = (string) $cardResp->json('data.qr_payload');
        $this->assertStringStartsWith('tatap:qr:v1:'.$student->id.':', $qrPayload);
        $this->assertStringNotContainsString($student->identity_number, $cardResp->getContent());
        $this->assertNotNull(DB::table('users')->where('id', $student->id)->value('totp_secret_encrypted'));

        // Valid QR verification succeeds
        $qrEvent1 = (string) Str::uuid();
        $verifyOk = $this->signedKioskJsonPost('/api/v1/kiosk/verify-qr', [
            'client_event_id' => $qrEvent1,
            'direction' => 'IN',
            'qr_payload' => $qrPayload,
            'occurred_at' => '2026-12-03T06:50:05+07:00',
        ], $token, $secret, $deviceId);

        $verifyOk->assertOk()
            ->assertJsonPath('decision', 'MATCH')
            ->assertJsonPath('user.id', $student->id)
            ->assertJsonPath('user.name', 'Rani Wijaya')
            ->assertJsonPath('attendance.status', 'ON_TIME')
            ->assertJsonPath('attendance.recorded_at', '2026-12-03T06:50:05+07:00');
        $this->assertStringNotContainsString($student->identity_number, $verifyOk->getContent());

        // Replaying the same QR payload within 20s fails with QR_REPLAY!
        $qrEventReplay = (string) Str::uuid();
        $this->signedKioskJsonPost('/api/v1/kiosk/verify-qr', [
            'client_event_id' => $qrEventReplay,
            'direction' => 'IN',
            'qr_payload' => $qrPayload,
            'occurred_at' => '2026-12-03T06:50:06+07:00',
        ], $token, $secret, $deviceId)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'QR_REPLAY');

        $this->assertDatabaseHas('gate_scan_attempts', [
            'client_event_id' => $qrEventReplay,
            'method' => 'DYNAMIC_QR',
            'result' => 'QR_REPLAY',
        ]);

        // Issue fresh QR, then advance clock > 12s -> fails with QR_EXPIRED!
        Carbon::setTestNow(Carbon::parse('2026-12-03 06:51:02', 'Asia/Jakarta'));
        $freshQr = (string) $this->getJson('/api/v1/me/card/qr')->assertOk()->json('data.qr_payload');

        Carbon::setTestNow(Carbon::parse('2026-12-03 06:51:15', 'Asia/Jakarta'));
        $qrEventExpired = (string) Str::uuid();
        $this->signedKioskJsonPost('/api/v1/kiosk/verify-qr', [
            'client_event_id' => $qrEventExpired,
            'direction' => 'IN',
            'qr_payload' => $freshQr,
            'occurred_at' => '2026-12-03T06:51:15+07:00',
        ], $token, $secret, $deviceId)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'QR_EXPIRED');

        $this->assertDatabaseHas('gate_scan_attempts', [
            'client_event_id' => $qrEventExpired,
            'result' => 'QR_EXPIRED',
        ]);
    }

    public function test_offline_sync_batch_idempotency_provisional_skew_and_gate_pass_validation(): void
    {
        Queue::fake();
        Carbon::setTestNow(Carbon::parse('2026-12-03 07:30:00', 'Asia/Jakarta'));

        [$deviceId, $token, $secret] = $this->provisionPairedKiosk();
        [$studentA] = $this->seedStudentsWithEmbeddings();
        $piket = $this->createUser('PIKET-01', ['guru_piket']);

        $vecA = $this->unitVector(0);
        Http::fake([
            '*/v1/embed' => Http::response([
                'embedding' => $vecA,
                'quality_score' => 0.93,
                'spoof_score' => 0.04,
                'is_spoof' => false,
                'model_version' => 'sface-2021dec',
            ], 200),
        ]);

        $cropB64 = base64_encode('offline-jpeg-crop');
        $evtRecent = (string) Str::uuid();
        $evtProvisional = (string) Str::uuid();
        $evtFutureSkew = (string) Str::uuid();

        $batchPayload = [
            'events' => [
                [
                    'client_event_id' => $evtRecent,
                    'direction' => 'IN',
                    'occurred_at' => '2026-12-03T07:29:30+07:00', // within 120s -> normal SYNCED
                    'face_crop_base64' => $cropB64,
                ],
                [
                    'client_event_id' => $evtProvisional,
                    'direction' => 'IN',
                    'occurred_at' => '2026-12-03T06:55:00+07:00', // > 120s old -> PROVISIONAL
                    'face_crop_base64' => $cropB64,
                ],
                [
                    'client_event_id' => $evtFutureSkew,
                    'direction' => 'IN',
                    'occurred_at' => '2026-12-03T07:45:00+07:00', // > 120s in future -> REJECTED CLOCK_SKEW
                    'face_crop_base64' => $cropB64,
                ],
            ],
        ];

        $sync1 = $this->signedKioskJsonPost('/api/v1/kiosk/sync-batch', $batchPayload, $token, $secret, $deviceId);
        $sync1->assertOk()
            ->assertJsonPath('data.summary.synced', 2)
            ->assertJsonPath('data.summary.rejected', 1)
            ->assertJsonPath('data.results.0.status', 'SYNCED')
            ->assertJsonPath('data.results.0.attendance_status', 'LATE')
            ->assertJsonPath('data.results.1.status', 'SYNCED')
            ->assertJsonPath('data.results.1.attendance_status', 'PROVISIONAL')
            ->assertJsonPath('data.results.1.provisional', true)
            ->assertJsonPath('data.results.2.status', 'REJECTED')
            ->assertJsonPath('data.results.2.reason', 'CLOCK_SKEW');

        // Re-sending same batch returns DUPLICATE for the synced events (idempotent!)
        $sync2 = $this->signedKioskJsonPost('/api/v1/kiosk/sync-batch', $batchPayload, $token, $secret, $deviceId);
        $sync2->assertOk()
            ->assertJsonPath('data.summary.duplicate', 2)
            ->assertJsonPath('data.results.0.status', 'DUPLICATE')
            ->assertJsonPath('data.results.1.status', 'DUPLICATE');

        // Gate pass validation: OUT once (VALID), OUT twice (USED), RETURN (VALID -> status=RETURNED)
        $rawPassToken = 'pass-token-'.bin2hex(random_bytes(16));
        $passId = (string) Str::uuid();
        DB::table('gate_passes')->insert([
            'id' => $passId,
            'student_id' => $studentA->id,
            'issued_by' => $piket->id,
            'reason' => 'Kontrol dokter gigi',
            'token_hash' => hash('sha256', $rawPassToken),
            'valid_from' => now()->subMinutes(10),
            'valid_until' => now()->addHours(2),
            'status' => 'ACTIVE',
            'created_at' => now(),
        ]);

        $this->signedKioskJsonPost('/api/v1/kiosk/passes/validate', [
            'token' => $rawPassToken,
            'checkpoint' => 'OUT',
        ], $token, $secret, $deviceId)
            ->assertOk()
            ->assertJsonPath('data.result', 'VALID')
            ->assertJsonPath('data.checkpoint', 'OUT')
            ->assertJsonPath('data.gate_pass.status', 'ACTIVE');

        // Duplicate OUT checkpoint -> GATE_PASS_USED
        $this->signedKioskJsonPost('/api/v1/kiosk/passes/validate', [
            'token' => $rawPassToken,
            'checkpoint' => 'OUT',
        ], $token, $secret, $deviceId)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'GATE_PASS_USED');

        // Valid RETURN checkpoint -> marks gate_passes.status = RETURNED
        $this->signedKioskJsonPost('/api/v1/kiosk/passes/validate', [
            'token' => $rawPassToken,
            'checkpoint' => 'RETURN',
        ], $token, $secret, $deviceId)
            ->assertOk()
            ->assertJsonPath('data.result', 'VALID')
            ->assertJsonPath('data.gate_pass.status', 'RETURNED');

        $this->assertDatabaseHas('gate_passes', [
            'id' => $passId,
            'status' => 'RETURNED',
        ]);
    }

    public function test_gate_out_early_vs_normal_leave_preserves_approved_leave_and_revoked_biometric_consent_blocks_match(): void
    {
        Queue::fake();
        Carbon::setTestNow(Carbon::parse('2026-12-03 10:30:00', 'Asia/Jakarta'));

        [$deviceId, $token, $secret] = $this->provisionPairedKiosk();
        [$studentA, $studentB] = $this->seedStudentsWithEmbeddings();
        $piket = $this->createUser('PIKET-OUT-01', ['guru_piket']);

        // Student A already has HADIR today and an active gate pass
        DB::table('attendance_days')->insert([
            'id' => (string) Str::uuid(),
            'user_id' => $studentA->id,
            'attendance_date' => '2026-12-03',
            'day_status' => 'HADIR',
            'departure_status' => 'NONE',
            'first_in_at' => '2026-12-03T06:45:00+07:00',
            'updated_at' => now(),
        ]);

        $rawPassToken = 'early-leave-pass-'.bin2hex(random_bytes(8));
        $passId = (string) Str::uuid();
        DB::table('gate_passes')->insert([
            'id' => $passId,
            'student_id' => $studentA->id,
            'issued_by' => $piket->id,
            'reason' => 'Izin lomba',
            'token_hash' => hash('sha256', $rawPassToken),
            'valid_from' => now()->subMinutes(15)->toIso8601String(),
            'valid_until' => now()->addHours(2)->toIso8601String(),
            'status' => 'ACTIVE',
            'created_at' => now(),
        ]);

        // Student B has approved SAKIT today -> IN scan must NOT overwrite SAKIT
        DB::table('attendance_days')->insert([
            'id' => (string) Str::uuid(),
            'user_id' => $studentB->id,
            'attendance_date' => '2026-12-03',
            'day_status' => 'SAKIT',
            'departure_status' => 'NONE',
            'updated_at' => now(),
        ]);

        $vecA = $this->unitVector(0);
        $vecB = $this->unitVector(1);

        Http::fake([
            '*/v1/embed' => Http::sequence()
                ->push(['embedding' => $vecA, 'quality_score' => 0.95, 'spoof_score' => 0.03, 'is_spoof' => false, 'model_version' => 'sface-2021dec'], 200)
                ->push(['embedding' => $vecA, 'quality_score' => 0.95, 'spoof_score' => 0.03, 'is_spoof' => false, 'model_version' => 'sface-2021dec'], 200)
                ->push(['embedding' => $vecB, 'quality_score' => 0.95, 'spoof_score' => 0.03, 'is_spoof' => false, 'model_version' => 'sface-2021dec'], 200)
                ->push(['embedding' => $vecA, 'quality_score' => 0.95, 'spoof_score' => 0.03, 'is_spoof' => false, 'model_version' => 'sface-2021dec'], 200),
        ]);

        // 1. Multipart upload OUT before dismissal (10:30 < 15:00) -> EARLY_LEAVE linked to active gate pass
        $ts = (string) now()->getTimestamp();
        $earlyEventId = (string) Str::uuid();
        $multipartResp = $this->withHeaders([
            'Authorization' => 'Bearer '.$token,
            'X-Device-Id' => $deviceId,
            'X-Timestamp' => $ts,
            'X-Signature' => hash_hmac('sha256', $ts.'.', $secret),
            'Accept' => 'application/json',
        ])->post('/api/v1/kiosk/verify-face', [
            'client_event_id' => $earlyEventId,
            'direction' => 'OUT',
            'occurred_at' => '2026-12-03T10:30:00+07:00',
            'gate_pass_token' => $rawPassToken,
            'face_crop' => UploadedFile::fake()->createWithContent('crop.jpg', 'fake-jpeg-upload-bytes'),
        ]);

        $multipartResp->assertOk()
            ->assertJsonPath('attendance.status', 'EARLY_LEAVE');

        $this->assertDatabaseHas('gate_events', [
            'client_event_id' => $earlyEventId,
            'status' => 'EARLY_LEAVE',
            'gate_pass_id' => $passId,
        ]);
        $this->assertDatabaseHas('attendance_days', [
            'user_id' => $studentA->id,
            'attendance_date' => '2026-12-03',
            'day_status' => 'HADIR',
            'departure_status' => 'EARLY',
        ]);
        $this->assertDatabaseHas('notifications_outbox', [
            'recipient' => '6281234567890',
            'template' => 'GATE_CHECKOUT',
        ]);

        // 2. Normal OUT at 15:10 (>= 15:00) updates departure_status to NORMAL
        Carbon::setTestNow(Carbon::parse('2026-12-03 15:10:00', 'Asia/Jakarta'));
        $normalOutId = (string) Str::uuid();
        $this->signedKioskJsonPost('/api/v1/kiosk/verify-face', [
            'client_event_id' => $normalOutId,
            'direction' => 'OUT',
            'occurred_at' => '2026-12-03T15:10:00+07:00',
            'face_crop_base64' => base64_encode('jpeg-out'),
        ], $token, $secret, $deviceId)
            ->assertOk()
            ->assertJsonPath('attendance.status', 'NORMAL_LEAVE');

        $this->assertDatabaseHas('attendance_days', [
            'user_id' => $studentA->id,
            'attendance_date' => '2026-12-03',
            'day_status' => 'HADIR',
            'departure_status' => 'NORMAL',
        ]);

        // 3. Student B IN scan does NOT overwrite approved SAKIT day_status
        $this->signedKioskJsonPost('/api/v1/kiosk/verify-face', [
            'client_event_id' => (string) Str::uuid(),
            'direction' => 'IN',
            'occurred_at' => '2026-12-03T06:50:00+07:00',
            'face_crop_base64' => base64_encode('jpeg-student-b'),
        ], $token, $secret, $deviceId)->assertOk();

        $this->assertDatabaseHas('attendance_days', [
            'user_id' => $studentB->id,
            'attendance_date' => '2026-12-03',
            'day_status' => 'SAKIT',
        ]);

        // 4. Revoking BIOMETRIC consent excludes student A from pgvector matching (NO_MATCH)
        DB::table('consents')
            ->where('user_id', $studentA->id)
            ->where('type', 'BIOMETRIC')
            ->update(['revoked_at' => now()]);

        $this->signedKioskJsonPost('/api/v1/kiosk/verify-face', [
            'client_event_id' => (string) Str::uuid(),
            'direction' => 'IN',
            'occurred_at' => '2026-12-03T15:12:00+07:00',
            'face_crop_base64' => base64_encode('jpeg-revoked'),
        ], $token, $secret, $deviceId)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'NO_MATCH');
    }

    /**
     * @return array{0: string, 1: string, 2: string}
     */
    private function provisionPairedKiosk(): array
    {
        $operator = $this->createUser('OP-PAIR-'.Str::random(5), ['operator_tu']);
        $this->login($operator);

        $created = $this->postJson('/api/v1/devices', [
            'code' => 'KIOSK-'.strtoupper(Str::random(6)),
            'name' => 'Kiosk Test',
            'location' => 'Gerbang',
        ])->assertCreated();

        $paired = $this->postJson('/api/v1/kiosk/pair', [
            'pairing_code' => $created->json('data.pairing_code'),
        ])->assertOk();

        return [
            (string) $paired->json('data.device_id'),
            (string) $paired->json('data.device_token'),
            (string) $paired->json('data.hmac_secret'),
        ];
    }

    /**
     * @return array{0: \App\Models\User, 1: \App\Models\User, 2: \App\Models\User}
     */
    private function seedStudentsWithEmbeddings(): array
    {
        $yearName = '2028/'.random_int(2029, 2099);
        $yearId = DB::table('academic_years')->insertGetId([
            'name' => $yearName,
            'starts_on' => '2026-07-13',
            'ends_on' => '2027-06-30',
            'is_active' => true,
        ]);

        $classroomId = DB::table('classrooms')->insertGetId([
            'academic_year_id' => $yearId,
            'grade_level' => 'XI',
            'name' => 'XI IPA 2',
        ]);

        $studentA = $this->createUser('0088112201', ['siswa']);
        $studentA->update(['full_name' => 'Budi Santoso']);

        $studentB = $this->createUser('0088112202', ['siswa']);
        $studentB->update(['full_name' => 'Siti Aminah']);

        $guardianA = $this->createUser('6281234567890', ['orang_tua'], password: null);
        $guardianA->update(['full_name' => 'Ibu Budi', 'phone_wa' => '6281234567890']);

        DB::table('student_profiles')->insert([
            ['user_id' => $studentA->id, 'classroom_id' => $classroomId, 'discipline_points' => 0, 'created_at' => now()],
            ['user_id' => $studentB->id, 'classroom_id' => $classroomId, 'discipline_points' => 0, 'created_at' => now()],
        ]);

        DB::table('student_guardians')->insert([
            'student_id' => $studentA->id,
            'guardian_user_id' => $guardianA->id,
            'relation' => 'ibu',
            'is_primary' => true,
        ]);

        DB::table('consents')->insert([
            [
                'id' => (string) Str::uuid(),
                'user_id' => $studentA->id,
                'type' => 'BIOMETRIC',
                'granted_by' => $guardianA->id,
                'granted_at' => now(),
            ],
            [
                'id' => (string) Str::uuid(),
                'user_id' => $studentA->id,
                'type' => 'WA_NOTIFICATION',
                'granted_by' => $guardianA->id,
                'granted_at' => now(),
            ],
            [
                'id' => (string) Str::uuid(),
                'user_id' => $studentB->id,
                'type' => 'BIOMETRIC',
                'granted_by' => $guardianA->id,
                'granted_at' => now(),
            ],
        ]);

        DB::statement(
            'INSERT INTO face_embeddings (id, user_id, embedding, model_version, quality_score, is_active, created_at) VALUES (?, ?, ?::vector, ?, ?, TRUE, ?)',
            [(string) Str::uuid(), $studentA->id, BiometricClient::toPgVector($this->unitVector(0)), 'sface-2021dec', 0.95, now()],
        );
        DB::statement(
            'INSERT INTO face_embeddings (id, user_id, embedding, model_version, quality_score, is_active, created_at) VALUES (?, ?, ?::vector, ?, ?, TRUE, ?)',
            [(string) Str::uuid(), $studentB->id, BiometricClient::toPgVector($this->unitVector(1)), 'sface-2021dec', 0.95, now()],
        );

        return [$studentA, $studentB, $guardianA];
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function signedKioskJsonPost(
        string $uri,
        array $payload,
        string $token,
        string $secret,
        string $deviceId,
    ): \Illuminate\Testing\TestResponse {
        $raw = (string) json_encode($payload);

        return $this->call(
            'POST',
            $uri,
            [],
            [],
            [],
            $this->hmacServerHeaders($token, $secret, $deviceId, $raw),
            $raw,
        );
    }

    /**
     * @return array<string, string>
     */
    private function hmacServerHeaders(
        string $token,
        string $secret,
        string $deviceId,
        string $rawBody,
        ?string $timestamp = null,
    ): array {
        $ts = $timestamp ?? (string) now()->getTimestamp();

        return [
            'HTTP_AUTHORIZATION' => 'Bearer '.$token,
            'HTTP_X_DEVICE_ID' => $deviceId,
            'HTTP_X_TIMESTAMP' => $ts,
            'HTTP_X_SIGNATURE' => hash_hmac('sha256', $ts.'.'.$rawBody, $secret),
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ];
    }

    /**
     * @return list<float>
     */
    private function unitVector(int $axis): array
    {
        $vec = array_fill(0, 128, 0.0);
        $vec[$axis] = 1.0;

        return $vec;
    }

    /**
     * @return list<float>
     */
    private function blendUnitVectors(int $axisA, int $axisB, float $weightA, float $weightB): array
    {
        $vec = array_fill(0, 128, 0.0);
        $norm = sqrt($weightA * $weightA + $weightB * $weightB);
        $vec[$axisA] = $weightA / $norm;
        $vec[$axisB] = $weightB / $norm;

        return $vec;
    }
}
