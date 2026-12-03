<?php

namespace Tests\Feature\DataMaster;

use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\Feature\Auth\AuthTestCase;

class EnrollmentConsentDsrTest extends AuthTestCase
{
    /**
     * @return list<float>
     */
    private function unitVector(int $hotIndex): array
    {
        $v = array_fill(0, 128, 0.0);
        $v[$hotIndex % 128] = 1.0;

        return $v;
    }

    public function test_enrollment_requires_active_biometric_consent_before_calling_biometric_service(): void
    {
        $operator = $this->createUser('OP-ENR-01', ['operator_tu']);
        $student = $this->createUser('0080000001', ['siswa']);
        DB::table('student_profiles')->insert(['user_id' => $student->id]);

        $this->login($operator);

        Http::fake();

        $res = $this->postJson('/api/v1/enrollment/batches', [
            'user_id' => $student->id,
            'face_crop' => base64_encode('fake-jpeg-bytes'),
        ]);

        $res->assertStatus(403)
            ->assertJsonPath('error.code', 'CONSENT_REQUIRED');
        $this->assertStringContainsString('no-store', (string) $res->headers->get('Cache-Control'));

        // Biometric service MUST NEVER be called when consent is missing
        Http::assertNothingSent();
        $this->assertSame(0, DB::table('face_embeddings')->where('user_id', $student->id)->count());
        $this->assertSame(0, DB::table('enrollment_reviews')->where('user_id', $student->id)->count());
    }

    public function test_enrollment_stores_pgvector_embedding_and_queues_quality_and_duplicate_reviews(): void
    {
        config([
            'tatap.biometric.url' => 'http://biometric.internal:9001',
            'tatap.biometric.token' => 'bio-secret-token',
            'tatap.biometric.model_version' => 'sface-2021dec',
        ]);

        $operator = $this->createUser('OP-ENR-02', ['operator_tu']);
        $student1 = $this->createUser('0080000011', ['siswa']);
        $student2 = $this->createUser('0080000012', ['siswa']);
        DB::table('student_profiles')->insert([
            ['user_id' => $student1->id],
            ['user_id' => $student2->id],
        ]);

        $this->login($operator);

        // Grant BIOMETRIC consent to both students via API
        $this->postJson('/api/v1/consents', [
            'user_id' => $student1->id,
            'type' => 'BIOMETRIC',
            'action' => 'grant',
            'document_path' => 'consents/s1.pdf',
        ])->assertCreated()->assertJsonPath('data.is_active', true);

        $this->postJson('/api/v1/consents', [
            'user_id' => $student2->id,
            'type' => 'BIOMETRIC',
            'action' => 'grant',
        ])->assertCreated();

        $vecA = $this->unitVector(0);

        // Configure 4 sequential biometric service responses:
        // 1. Clean embedding for student1
        // 2. Identical vector for student2 -> DUPLICATE review
        // 3. Low quality (< 0.50) for student2 -> LOW_QUALITY review
        // 4. no_face error for student2 -> NO_FACE review
        Http::fakeSequence('http://biometric.internal:9001/v1/embed')
            ->push([
                'embedding' => $vecA,
                'quality' => 0.92,
                'spoof_score' => 0.02,
                'model_version' => 'sface-2021dec',
            ], 200)
            ->push([
                'embedding' => $vecA,
                'quality' => 0.91,
                'spoof_score' => 0.02,
                'model_version' => 'sface-2021dec',
            ], 200)
            ->push([
                'embedding' => $this->unitVector(5),
                'quality' => 0.32,
                'model_version' => 'sface-2021dec',
            ], 200)
            ->push([
                'error' => 'no_face',
            ], 422);

        // 1. Clean enrollment for student1
        $enr1 = $this->postJson('/api/v1/enrollment/batches', [
            'user_id' => $student1->id,
            'face_crop' => base64_encode('valid-jpeg-bytes'),
        ])->assertCreated();

        $enr1->assertJsonPath('data.status', 'ENROLLED')
            ->assertJsonPath('data.model_version', 'sface-2021dec')
            ->assertJsonPath('data.is_active', true);

        Http::assertSent(static function (HttpClientRequest $req): bool {
            return $req->url() === 'http://biometric.internal:9001/v1/embed'
                && $req->hasHeader('Authorization', 'Bearer bio-secret-token');
        });

        // Verify real vector(128) stored in PostgreSQL
        $dim = DB::selectOne(
            'SELECT vector_dims(embedding) AS dims FROM face_embeddings WHERE user_id = ? AND is_active = TRUE',
            [$student1->id],
        );
        $this->assertSame(128, (int) $dim->dims);

        // 2. Cross-identity duplicate check: student2 submits identical vector -> queued in enrollment_reviews (DUPLICATE)
        $dupRes = $this->postJson('/api/v1/enrollment/batches', [
            'user_id' => $student2->id,
            'face_crop' => base64_encode('same-face-jpeg-bytes'),
        ])->assertCreated();

        $dupRes->assertJsonPath('data.status', 'PENDING_REVIEW')
            ->assertJsonPath('data.reason', 'DUPLICATE')
            ->assertJsonPath('data.matched_user_id', $student1->id);
        $this->assertSame(0, DB::table('face_embeddings')->where('user_id', $student2->id)->count());

        $dupReviewId = $dupRes->json('data.review_id');

        // 3. Low quality sample (< 0.50) -> queued as LOW_QUALITY
        $lowQRes = $this->postJson('/api/v1/enrollment/batches', [
            'user_id' => $student2->id,
            'face_crop' => base64_encode('blurry-jpeg'),
        ])->assertCreated();
        $lowQRes->assertJsonPath('data.status', 'PENDING_REVIEW')
            ->assertJsonPath('data.reason', 'LOW_QUALITY');

        // 4. Biometric service returns no_face error -> queued as NO_FACE
        $noFaceRes = $this->postJson('/api/v1/enrollment/batches', [
            'user_id' => $student2->id,
            'face_crop' => base64_encode('empty-jpeg'),
        ])->assertCreated();
        $noFaceRes->assertJsonPath('data.status', 'PENDING_REVIEW')
            ->assertJsonPath('data.reason', 'NO_FACE');

        // List enrollment batches & review queue
        $list = $this->getJson('/api/v1/enrollment/batches')->assertOk();
        $this->assertSame(1, $list->json('data.summary.enrolled_students'));
        $this->assertSame(3, $list->json('data.summary.pending_reviews_count'));

        // Decide review item (REJECTED) + verify cannot decide twice (409)
        $this->postJson("/api/v1/enrollment/reviews/{$dupReviewId}/decide", [
            'decision' => 'REJECTED',
            'note' => 'Foto tertukar dengan siswa lain',
        ])->assertOk()->assertJsonPath('data.status', 'REJECTED');

        $this->postJson("/api/v1/enrollment/reviews/{$dupReviewId}/decide", [
            'decision' => 'APPROVED',
        ])->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_DECIDED');

        // 5. Revoking BIOMETRIC consent immediately deactivates ALL active face_embeddings in same transaction!
        $revRes = $this->postJson('/api/v1/consents', [
            'user_id' => $student1->id,
            'type' => 'BIOMETRIC',
            'action' => 'revoke',
            'reason' => 'Permintaan orang tua',
        ])->assertOk();

        $revRes->assertJsonPath('data.is_active', false)
            ->assertJsonPath('data.deactivated_embeddings_count', 1);

        $this->assertSame(0, DB::table('face_embeddings')->where('user_id', $student1->id)->where('is_active', true)->count());
        $this->assertSame(1, DB::table('face_embeddings')->where('user_id', $student1->id)->where('is_active', false)->count());

        // Subsequent enrollment after revocation is blocked 403 CONSENT_REQUIRED
        $this->postJson('/api/v1/enrollment/batches', [
            'user_id' => $student1->id,
            'face_crop' => base64_encode('after-revoke'),
        ])->assertStatus(403)->assertJsonPath('error.code', 'CONSENT_REQUIRED');
    }

    public function test_dsr_export_and_legal_paused_delete_preserve_attendance_and_audit_history(): void
    {
        $operator = $this->createUser('OP-DSR-01', ['operator_tu']);
        $student = $this->createUser('0080000021', ['siswa']);
        DB::table('student_profiles')->insert(['user_id' => $student->id]);

        // Seed consent, embedding, attendance_days, gate_events, leave_requests, violations
        DB::table('consents')->insert([
            'id' => (string) Str::uuid(),
            'user_id' => $student->id,
            'type' => 'BIOMETRIC',
            'granted_by' => $operator->id,
            'granted_at' => now(),
        ]);
        $vec = '['.implode(',', array_map(static fn (float $v): string => sprintf('%.8F', $v), $this->unitVector(1))).']';
        DB::insert(
            'INSERT INTO face_embeddings (id, user_id, embedding, model_version, quality_score, is_active, enrolled_by)
             VALUES (?, ?, ?::vector, ?, ?, TRUE, ?)',
            [(string) Str::uuid(), $student->id, $vec, 'sface-2021dec', 0.88, $operator->id],
        );

        $attId = (string) Str::uuid();
        DB::table('attendance_days')->insert([
            'id' => $attId,
            'user_id' => $student->id,
            'attendance_date' => '2026-12-01',
            'day_status' => 'HADIR',
            'departure_status' => 'NORMAL',
        ]);
        $gateId = (string) Str::uuid();
        DB::table('gate_events')->insert([
            'id' => $gateId,
            'client_event_id' => (string) Str::uuid(),
            'user_id' => $student->id,
            'direction' => 'IN',
            'method' => 'FACE_REC',
            'status' => 'ON_TIME',
            'attended_on' => '2026-12-01',
            'occurred_at' => '2026-12-01 06:45:00+07',
        ]);
        DB::table('leave_requests')->insert([
            'id' => (string) Str::uuid(),
            'student_id' => $student->id,
            'submitted_by' => $student->id,
            'leave_type' => 'SAKIT',
            'start_date' => '2026-12-02',
            'end_date' => '2026-12-02',
            'reason' => 'Demam',
            'status' => 'APPROVED',
        ]);
        $vtId = (int) DB::table('violation_types')->insertGetId([
            'code' => 'UNIFORM',
            'name' => 'Seragam tidak lengkap',
            'points' => 5,
        ]);
        DB::table('violations')->insert([
            'id' => (string) Str::uuid(),
            'student_id' => $student->id,
            'violation_type_id' => $vtId,
            'source_type' => 'MANUAL',
            'points' => 5,
            'occurred_at' => now(),
            'recorded_by' => $operator->id,
        ]);

        $this->login($operator);

        // 1. DSR EXPORT -> COMPLETED + full bundle without secrets
        $exportRes = $this->postJson('/api/v1/dsr', [
            'student_id' => $student->id,
            'request_type' => 'EXPORT',
            'note' => 'Permintaan arsip pribadi orang tua',
        ])->assertCreated();

        $exportRes->assertJsonPath('data.request.request_type', 'EXPORT')
            ->assertJsonPath('data.request.status', 'COMPLETED')
            ->assertJsonPath('data.export_bundle.profile.id', $student->id)
            ->assertJsonPath('data.export_bundle.attendance_summary.total_days', 1);
        $this->assertCount(1, $exportRes->json('data.export_bundle.gate_events'));
        $this->assertCount(1, $exportRes->json('data.export_bundle.consents'));
        $this->assertCount(1, $exportRes->json('data.export_bundle.leave_requests'));
        $this->assertCount(1, $exportRes->json('data.export_bundle.violations'));

        // 2. DSR DELETE -> RECEIVED (D-01 legal hold), revokes BIOMETRIC consent + deactivates embeddings, NEVER deletes attendance/audit!
        $delRes = $this->postJson('/api/v1/dsr', [
            'student_id' => $student->id,
            'request_type' => 'DELETE',
            'note' => 'Mohon hapus data biometrik anak saya',
        ])->assertCreated();

        $delRes->assertJsonPath('data.request.request_type', 'DELETE')
            ->assertJsonPath('data.request.status', 'RECEIVED')
            ->assertJsonPath('data.legal_hold', true)
            ->assertJsonPath('data.biometric_revoked', true)
            ->assertJsonPath('data.deactivated_embeddings_count', 1);

        $this->assertStringContainsString('D-01', (string) $delRes->json('data.request.note'));

        // Biometric stopped, attendance/gate/audit preserved!
        $this->assertSame(0, DB::table('consents')->where('user_id', $student->id)->where('type', 'BIOMETRIC')->whereNull('revoked_at')->count());
        $this->assertSame(0, DB::table('face_embeddings')->where('user_id', $student->id)->where('is_active', true)->count());
        $this->assertTrue(DB::table('attendance_days')->where('id', $attId)->exists());
        $this->assertTrue(DB::table('gate_events')->where('id', $gateId)->exists());
        $this->assertGreaterThanOrEqual(2, DB::table('audit_logs')->where('actor_id', $operator->id)->count());

        // List DSR
        $listDsr = $this->getJson('/api/v1/dsr?student_id='.$student->id)->assertOk();
        $this->assertCount(2, $listDsr->json('data'));
    }

    public function test_parent_portal_consents_and_dsr_are_strictly_scoped_to_bound_child(): void
    {
        config(['session.lottery' => [0, 100]]);

        $parent = $this->createUser('6287700011223', ['orang_tua'], password: null);
        $childA = $this->createUser('0090000001', ['siswa']);
        $childB = $this->createUser('0090000002', ['siswa']);
        DB::table('student_profiles')->insert([
            ['user_id' => $childA->id],
            ['user_id' => $childB->id],
        ]);
        DB::table('student_guardians')->insert([
            ['student_id' => $childA->id, 'guardian_user_id' => $parent->id, 'relation' => 'ibu', 'is_primary' => true],
            ['student_id' => $childB->id, 'guardian_user_id' => $parent->id, 'relation' => 'ibu', 'is_primary' => true],
        ]);

        // Pre-seed consent & embedding for childA and childB
        DB::table('consents')->insert([
            ['id' => (string) Str::uuid(), 'user_id' => $childA->id, 'type' => 'BIOMETRIC', 'granted_by' => $parent->id, 'granted_at' => now()],
            ['id' => (string) Str::uuid(), 'user_id' => $childB->id, 'type' => 'BIOMETRIC', 'granted_by' => $parent->id, 'granted_at' => now()],
        ]);
        $vec = '['.implode(',', array_map(static fn (float $v): string => sprintf('%.8F', $v), $this->unitVector(2))).']';
        DB::insert(
            'INSERT INTO face_embeddings (id, user_id, embedding, model_version, quality_score, is_active, enrolled_by)
             VALUES (?, ?, ?::vector, ?, ?, TRUE, ?)',
            [(string) Str::uuid(), $childA->id, $vec, 'sface-2021dec', 0.90, $parent->id],
        );

        // Exchange Magic Link bound to childA ONLY
        $rawToken = Str::random(48);
        DB::table('magic_link_tokens')->insert([
            'id' => (string) Str::uuid(),
            'user_id' => $parent->id,
            'student_id' => $childA->id,
            'token_hash' => hash('sha256', $rawToken),
            'purpose' => 'PARENT_VIEW',
            'expires_at' => now()->addHours(24),
        ]);

        $exchange = $this->postJson('/api/v1/portal/session', ['token' => $rawToken])->assertOk();
        $cookieName = config('session.cookie');
        $rawCookie = $exchange->getCookie($cookieName, false);
        $this->assertNotNull($rawCookie);
        $this->withUnencryptedCookie($cookieName, $rawCookie->getValue());

        // GET portal consents ignores injected user_id=childB and returns ONLY childA
        $consents = $this->getJson('/api/v1/portal/consents?user_id='.$childB->id)->assertOk();
        $this->assertCount(1, $consents->json('data'));
        $this->assertSame($childA->id, $consents->json('data.0.user_id'));
        $this->assertStringNotContainsString($childB->id, $consents->getContent());

        // POST portal consent targeting childB is rejected 403 FORBIDDEN!
        $this->postJson('/api/v1/portal/consents', [
            'user_id' => $childB->id,
            'type' => 'BIOMETRIC',
            'action' => 'revoke',
        ])->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');

        // POST portal consent without user_id revokes childA's consent + deactivates childA's embeddings
        $this->postJson('/api/v1/portal/consents', [
            'type' => 'BIOMETRIC',
            'action' => 'revoke',
        ])->assertOk()
            ->assertJsonPath('data.user_id', $childA->id)
            ->assertJsonPath('data.deactivated_embeddings_count', 1);

        // childB's consent remains untouched
        $this->assertSame(1, DB::table('consents')->where('user_id', $childB->id)->whereNull('revoked_at')->count());

        // POST portal DSR EXPORT returns childA bundle; targeting childB rejected 403
        $this->postJson('/api/v1/portal/dsr', [
            'student_id' => $childB->id,
            'request_type' => 'EXPORT',
        ])->assertStatus(403);

        $dsrExport = $this->postJson('/api/v1/portal/dsr', [
            'request_type' => 'EXPORT',
        ])->assertCreated();
        $dsrExport->assertJsonPath('data.request.student_id', $childA->id)
            ->assertJsonPath('data.export_bundle.profile.id', $childA->id);

        $dsrList = $this->getJson('/api/v1/portal/dsr')->assertOk();
        $this->assertCount(1, $dsrList->json('data'));
        $this->assertSame($childA->id, $dsrList->json('data.0.student_id'));
    }

    public function test_batch_enrollment_skips_unconsented_user_without_calling_biometric_and_enrolls_consented_user(): void
    {
        config([
            'tatap.biometric.url' => 'http://biometric.internal:9001',
            'tatap.biometric.token' => 'bio-secret-token',
            'tatap.biometric.model_version' => 'sface-2021dec',
        ]);

        $operator = $this->createUser('OP-BATCH-ENR', ['operator_tu']);
        $consented = $this->createUser('0091000001', ['siswa']);
        $unconsented = $this->createUser('0091000002', ['siswa']);
        DB::table('student_profiles')->insert([
            ['user_id' => $consented->id],
            ['user_id' => $unconsented->id],
        ]);
        DB::table('consents')->insert([
            'id' => (string) Str::uuid(),
            'user_id' => $consented->id,
            'type' => 'BIOMETRIC',
            'granted_by' => $operator->id,
            'granted_at' => now(),
        ]);

        $this->login($operator);

        Http::fakeSequence('http://biometric.internal:9001/v1/embed')
            ->push([
                'embedding' => $this->unitVector(10),
                'quality' => 0.89,
                'model_version' => 'sface-2021dec',
            ], 200);

        $res = $this->postJson('/api/v1/enrollment/batches', [
            'batch_items' => [
                ['user_id' => $unconsented->id, 'face_crop' => base64_encode('no-consent')],
                ['user_id' => $consented->id, 'face_crop' => base64_encode('has-consent')],
            ],
        ])->assertCreated();

        $res->assertJsonPath('data.enrolled_count', 1)
            ->assertJsonPath('data.rejected_count', 1)
            ->assertJsonPath('data.results.0.error_code', 'CONSENT_REQUIRED')
            ->assertJsonPath('data.results.1.status', 'ENROLLED');

        Http::assertSentCount(1);
    }
}
