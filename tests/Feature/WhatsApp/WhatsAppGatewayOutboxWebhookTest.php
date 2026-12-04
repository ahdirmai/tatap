<?php

namespace Tests\Feature\WhatsApp;

use App\Services\NotificationOutboxService;
use Database\Seeders\DefaultWaTemplatesSeeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\Feature\Auth\AuthTestCase;

class WhatsAppGatewayOutboxWebhookTest extends AuthTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config([
            'tatap.whatsapp.provider' => 'WAHA',
            'tatap.whatsapp.fallback_provider' => 'CLOUD_API',
            'tatap.whatsapp.max_attempts' => 3,
            'tatap.whatsapp.waha.base_url' => 'http://waha.test:3000',
            'tatap.whatsapp.waha.api_key' => 'waha-secret-key',
            'tatap.whatsapp.waha.session' => 'tatap-school',
            'tatap.whatsapp.waha.webhook_secret' => 'wh-secret-123',
            'tatap.whatsapp.cloud_api.base_url' => 'https://graph.facebook.test/v21.0',
            'tatap.whatsapp.cloud_api.phone_number_id' => '',
            'tatap.whatsapp.cloud_api.access_token' => '',
            'tatap.whatsapp.cloud_api.app_secret' => 'cloud-app-secret',
        ]);
    }

    public function test_default_wa_templates_seeder_crud_test_message_and_status_endpoint(): void
    {
        $this->seed(DefaultWaTemplatesSeeder::class);
        // Running seeder twice stays idempotent (exactly 6 rows)
        $this->seed(DefaultWaTemplatesSeeder::class);

        $this->assertSame(6, DB::table('wa_templates')->count());

        $operator = $this->createUser('OP-WA-01', ['operator_tu']);
        $teacher = $this->createUser('GURU-WA-01', ['guru_mapel']);

        // Non-notification.manage role denied
        $this->login($teacher);
        $this->getJson('/api/v1/wa-templates')->assertForbidden();

        $this->login($operator);

        // List seeded templates
        $this->getJson('/api/v1/wa-templates')
            ->assertOk()
            ->assertJsonPath('meta.total', 6);

        // Create and update custom template
        $created = $this->postJson('/api/v1/wa-templates', [
            'code' => 'CUSTOM_REMINDER',
            'name' => 'Pengingat Sekolah',
            'body' => 'Halo {{name}}, rapat dimulai pukul {{time}}.',
            'variables' => ['name', 'time'],
        ]);
        $created->assertCreated()
            ->assertJsonPath('data.code', 'CUSTOM_REMINDER');

        $tplId = (string) $created->json('data.id');
        $this->patchJson("/api/v1/wa-templates/{$tplId}", [
            'name' => 'Pengingat Rapat Sekolah',
            'is_active' => true,
        ])->assertOk()
            ->assertJsonPath('data.name', 'Pengingat Rapat Sekolah');

        // Test WA dispatch via WAHA + live session status check
        Http::fake([
            'http://waha.test:3000/api/sendText' => Http::response(['id' => 'waha_msg_001'], 201),
            'http://waha.test:3000/api/sessions/tatap-school' => Http::response([
                'name' => 'tatap-school',
                'status' => 'WORKING',
                'me' => ['id' => '628111111111@c.us'],
            ], 200),
        ]);

        $sent = $this->postJson('/api/v1/notifications/test', [
            'recipient' => '0812-3456-7890',
            'message' => 'Uji kirim WA TATAP',
        ]);
        $sent->assertCreated()
            ->assertJsonPath('data.recipient', '6281234567890')
            ->assertJsonPath('data.status', 'SENT')
            ->assertJsonPath('data.provider_message_id', 'waha_msg_001');

        Http::assertSent(function ($request): bool {
            return $request->url() === 'http://waha.test:3000/api/sendText'
                && $request->header('X-Api-Key')[0] === 'waha-secret-key'
                && $request['chatId'] === '6281234567890@c.us'
                && $request['session'] === 'tatap-school';
        });

        $status = $this->getJson('/api/v1/whatsapp/status');
        $status->assertOk()
            ->assertJsonPath('data.primary_provider', 'WAHA')
            ->assertJsonPath('data.waha.status', 'WORKING')
            ->assertJsonPath('data.cloud_api_fallback.configured', false)
            ->assertJsonPath('data.outbox.sent', 1);

        // Must never expose API keys or tokens
        $this->assertStringNotContainsString('waha-secret-key', $status->getContent());
    }

    public function test_outbox_dedupe_three_attempt_terminal_failed_retry_and_cloud_api_fallback(): void
    {
        $this->seed(DefaultWaTemplatesSeeder::class);
        $operator = $this->createUser('OP-OUTBOX-01', ['operator_tu']);
        $this->login($operator);

        /** @var NotificationOutboxService $outbox */
        $outbox = app(NotificationOutboxService::class);

        // 1. Dedupe key prevents duplicate inserts
        $row1 = $outbox->enqueue(
            recipient: '6281999000111',
            templateCode: 'GATE_CHECKIN',
            variables: [
                'school_name' => 'SMAN 1',
                'student_name' => 'Budi',
                'classroom' => 'XI IPA 2',
                'time' => '06:45',
                'date' => '2026-12-03',
                'portal_url' => 'https://tatap.local/portal/masuk?token=abc',
            ],
            dedupeKey: 'dedupe-gate-001',
            dispatchJob: false,
        );
        $row2 = $outbox->enqueue(
            recipient: '6281999000111',
            templateCode: 'GATE_CHECKIN',
            variables: [],
            dedupeKey: 'dedupe-gate-001',
            dispatchJob: false,
        );
        $this->assertSame($row1->id, $row2->id);
        $this->assertSame(1, DB::table('notifications_outbox')->where('dedupe_key', 'dedupe-gate-001')->count());

        // 2. WAHA 503 outage without Cloud API configured -> 3 attempts -> terminal FAILED
        Http::fake([
            'http://waha.test:3000/api/sendText' => Http::sequence()
                ->push(['error' => 'Session disconnected'], 503)
                ->push(['error' => 'Session disconnected'], 503)
                ->push(['error' => 'Session disconnected'], 503)
                ->push(['id' => 'waha_recovered_99'], 201),
        ]);

        // Attempt 1 -> PENDING (attempts=1)
        $after1 = $outbox->processRow($row1->id);
        $this->assertSame('PENDING', $after1->status);
        $this->assertSame(1, (int) $after1->attempts);
        $this->assertNotNull($after1->last_error);

        // Advance time past backoff and sweep via artisan command -> Attempt 2 -> PENDING (attempts=2)
        Carbon::setTestNow(now()->addMinutes(5));
        $this->artisan('tatap:dispatch-outbox', ['--sync' => true])->assertSuccessful();
        $after2 = DB::table('notifications_outbox')->where('id', $row1->id)->first();
        $this->assertSame('PENDING', $after2->status);
        $this->assertSame(2, (int) $after2->attempts);

        // Attempt 3 -> terminal FAILED (attempts=3)
        Carbon::setTestNow(now()->addMinutes(10));
        $this->artisan('tatap:dispatch-outbox', ['--sync' => true])->assertSuccessful();
        $after3 = DB::table('notifications_outbox')->where('id', $row1->id)->first();
        $this->assertSame('FAILED', $after3->status);
        $this->assertSame(3, (int) $after3->attempts);

        // Outbox listing shows FAILED stats
        $this->getJson('/api/v1/outbox?status=FAILED')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('stats.failed', 1);

        // Retry endpoint resets FAILED -> PENDING -> dispatches -> succeeds SENT on recovered WAHA
        $this->postJson("/api/v1/outbox/{$row1->id}/retry")
            ->assertOk()
            ->assertJsonPath('data.status', 'SENT')
            ->assertJsonPath('data.provider_message_id', 'waha_recovered_99');

        // 3. Explicit Cloud API fallback when WAHA returns 503 AND Cloud API credentials are configured
        config([
            'tatap.whatsapp.cloud_api.phone_number_id' => '109876543210',
            'tatap.whatsapp.cloud_api.access_token' => 'meta-cloud-token',
        ]);

        Http::fake([
            'http://waha.test:3000/api/sendText' => Http::response(['error' => 'WAHA down'], 503),
            'https://graph.facebook.test/v21.0/109876543210/messages' => Http::response([
                'messaging_product' => 'whatsapp',
                'messages' => [['id' => 'wamid.cloud_fallback_001']],
            ], 200),
        ]);

        $fallbackRow = $outbox->enqueue(
            recipient: '6281777888999',
            templateCode: 'GATE_CHECKOUT',
            variables: [
                'school_name' => 'SMAN 1',
                'student_name' => 'Siti',
                'classroom' => 'XI IPA 2',
                'time' => '15:05',
                'date' => '2026-12-03',
                'portal_url' => 'https://tatap.local/portal/masuk?token=xyz',
            ],
            dedupeKey: 'dedupe-fallback-001',
            dispatchJob: true,
        );

        $this->assertSame('SENT', $fallbackRow->status);
        $this->assertSame('wamid.cloud_fallback_001', $fallbackRow->provider_message_id);
        $this->assertSame('SENT_FALLBACK', $fallbackRow->provider_status);

        $decodedPayload = json_decode((string) $fallbackRow->payload, true);
        $this->assertTrue($decodedPayload['fallback_used']);
        $this->assertSame('CLOUD_API', $decodedPayload['fallback_provider']);
        $this->assertNotEmpty($decodedPayload['fallback_reason']);
    }

    public function test_inbound_whatsapp_webhook_hmac_verification_dedupe_and_outbox_status_update(): void
    {
        // Insert a SENT outbox row waiting for delivery/read acks
        $outboxId = (string) \Illuminate\Support\Str::uuid();
        DB::table('notifications_outbox')->insert([
            'id' => $outboxId,
            'channel' => 'WA',
            'provider' => 'WAHA',
            'recipient' => '6281234567890',
            'template' => 'GATE_CHECKIN',
            'payload' => json_encode(['message' => 'Test']),
            'status' => 'SENT',
            'attempts' => 1,
            'provider_message_id' => 'waha_msg_ack_42',
            'provider_status' => 'SENT',
            'scheduled_at' => now(),
            'sent_at' => now(),
            'created_at' => now(),
        ]);

        $rawDelivered = (string) json_encode([
            'id' => 'evt-waha-delivered-001',
            'event' => 'message.ack',
            'payload' => [
                'id' => 'waha_msg_ack_42',
                'ack' => 2,
                'ackName' => 'DEVICE',
            ],
        ]);

        // 1. Bad HMAC signature rejected 401 BEFORE DB write (no webhook_events row created)
        $this->withMiddleware()->call(
            'POST',
            '/api/v1/webhooks/whatsapp',
            [],
            [],
            [],
            [
                'HTTP_X_WEBHOOK_HMAC' => str_repeat('f', 64),
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
            ],
            $rawDelivered,
        )->assertUnauthorized()
            ->assertJsonPath('error.code', 'WEBHOOK_SIGNATURE_INVALID');

        $this->assertSame(0, DB::table('webhook_events')->count());

        // 2. Valid raw-body HMAC-SHA256 updates outbox provider_status -> DELIVERED (no CSRF needed!)
        $validHmac = hash_hmac('sha256', $rawDelivered, 'wh-secret-123');
        $this->withMiddleware()->call(
            'POST',
            '/api/v1/webhooks/whatsapp',
            [],
            [],
            [],
            [
                'HTTP_X_WEBHOOK_HMAC' => $validHmac,
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
            ],
            $rawDelivered,
        )->assertOk()
            ->assertJsonPath('data.status', 'PROCESSED')
            ->assertJsonPath('data.duplicate', false);

        $this->assertDatabaseHas('notifications_outbox', [
            'id' => $outboxId,
            'provider_status' => 'DELIVERED',
        ]);

        // 3. Replaying exact same webhook event is idempotently ignored (200 duplicate: true)
        $this->call(
            'POST',
            '/api/v1/webhooks/whatsapp',
            [],
            [],
            [],
            [
                'HTTP_X_WEBHOOK_HMAC' => $validHmac,
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
            ],
            $rawDelivered,
        )->assertOk()
            ->assertJsonPath('data.status', 'IGNORED')
            ->assertJsonPath('data.duplicate', true);

        $this->assertSame(1, DB::table('webhook_events')->where('event_id', 'evt-waha-delivered-001')->count());

        // 4. WAHA SHA-512 READ ack via /api/v1/webhooks/wa alias updates provider_status -> READ
        $rawRead = (string) json_encode([
            'id' => 'evt-waha-read-002',
            'event' => 'message.ack',
            'payload' => [
                'id' => 'waha_msg_ack_42',
                'ack' => 3,
                'ackName' => 'READ',
            ],
        ]);
        $validSha512 = hash_hmac('sha512', $rawRead, 'wh-secret-123');

        $this->call(
            'POST',
            '/api/v1/webhooks/wa',
            [],
            [],
            [],
            [
                'HTTP_X_WEBHOOK_HMAC_ALGORITHM' => 'sha512',
                'HTTP_X_WEBHOOK_HMAC' => $validSha512,
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
            ],
            $rawRead,
        )->assertOk()
            ->assertJsonPath('data.status', 'PROCESSED');

        $this->assertDatabaseHas('notifications_outbox', [
            'id' => $outboxId,
            'provider_status' => 'READ',
        ]);

        // 5. Cloud API webhook verified via X-Hub-Signature-256 updates provider_status
        $cloudOutboxId = (string) \Illuminate\Support\Str::uuid();
        DB::table('notifications_outbox')->insert([
            'id' => $cloudOutboxId,
            'channel' => 'WA',
            'provider' => 'CLOUD_API',
            'recipient' => '6281234567890',
            'template' => 'GATE_CHECKIN',
            'payload' => json_encode(['message' => 'Cloud test']),
            'status' => 'SENT',
            'attempts' => 1,
            'provider_message_id' => 'wamid.cloud_status_77',
            'provider_status' => 'SENT',
            'scheduled_at' => now(),
            'sent_at' => now(),
            'created_at' => now(),
        ]);

        $rawCloudWebhook = (string) json_encode([
            'entry' => [[
                'changes' => [[
                    'value' => [
                        'statuses' => [[
                            'id' => 'wamid.cloud_status_77',
                            'status' => 'delivered',
                            'timestamp' => '1764730200',
                        ]],
                    ],
                ]],
            ]],
        ]);
        $cloudSig = 'sha256='.hash_hmac('sha256', $rawCloudWebhook, 'cloud-app-secret');

        $this->call(
            'POST',
            '/api/v1/webhooks/whatsapp',
            [],
            [],
            [],
            [
                'HTTP_X_HUB_SIGNATURE_256' => $cloudSig,
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
            ],
            $rawCloudWebhook,
        )->assertOk()
            ->assertJsonPath('data.provider', 'CLOUD_API')
            ->assertJsonPath('data.status', 'PROCESSED');

        $this->assertDatabaseHas('notifications_outbox', [
            'id' => $cloudOutboxId,
            'provider_status' => 'DELIVERED',
        ]);
    }

    public function test_waha_400_client_error_does_not_trigger_cloud_api_fallback(): void
    {
        config([
            'tatap.whatsapp.cloud_api.phone_number_id' => '109876543210',
            'tatap.whatsapp.cloud_api.access_token' => 'meta-cloud-token',
        ]);

        Http::fake([
            'http://waha.test:3000/api/sendText' => Http::response(['error' => 'Invalid chatId'], 400),
            'https://graph.facebook.test/*' => Http::response(['messages' => [['id' => 'should-not-run']]], 200),
        ]);

        /** @var NotificationOutboxService $outbox */
        $outbox = app(NotificationOutboxService::class);
        $row = $outbox->enqueue(
            recipient: '6281222333444',
            templateCode: 'TEST_MESSAGE',
            customMessage: 'Client error test',
            dispatchJob: true,
        );

        $this->assertSame('PENDING', $row->status);
        $this->assertSame(1, (int) $row->attempts);
        Http::assertNotSent(fn ($req) => str_contains($req->url(), 'graph.facebook.test'));
    }

    public function test_free_plan_weekly_quota_blocks_extra_messages_and_paid_plan_is_unlimited(): void
    {
        $this->seed(DefaultWaTemplatesSeeder::class);
        $service = app(NotificationOutboxService::class);

        config([
            'tatap.whatsapp.plan' => 'FREE',
            'tatap.whatsapp.free_weekly_limit' => 1,
        ]);

        $first = $service->enqueue('628111000111', 'TEST_MESSAGE', [], null, null, 'quota first', false);
        $second = $service->enqueue('628111000111', 'TEST_MESSAGE', [], null, null, 'quota second', false);

        $this->assertSame('PENDING', $first->status);
        $this->assertSame('FAILED', $second->status);
        $this->assertStringStartsWith('WEEKLY_LIMIT_REACHED', (string) $second->last_error);
        $this->assertSame(3, (int) $second->attempts);

        config(['tatap.whatsapp.plan' => 'PAID']);

        $paid = $service->enqueue('628111000111', 'TEST_MESSAGE', [], null, null, 'paid plan', false);
        $this->assertSame('PENDING', $paid->status);
        $this->assertNull($paid->last_error);
    }
}
