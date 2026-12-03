<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * PLAT-03 schema group B: biometrics, devices, gate passes, gate events,
 * attendance aggregates, and teaching sessions/lesson attendance.
 *
 * Order follows 03_DATABASE_SCHEMA_AND_API_REFERENCE.md §2. The pgvector
 * extension is created here because face_embeddings is the first vector
 * column; vector(128) needs raw SQL.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS vector');

        DB::statement(<<<'SQL'
            CREATE TABLE face_embeddings (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                embedding vector(128) NOT NULL,
                model_version VARCHAR(32) NOT NULL,
                quality_score REAL,
                sample_path VARCHAR(255),
                is_active BOOLEAN NOT NULL DEFAULT TRUE,
                enrolled_by UUID REFERENCES users(id),
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        SQL);

        DB::statement(<<<'SQL'
            CREATE INDEX face_embeddings_user_active_idx
                ON face_embeddings (user_id) WHERE is_active
        SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE devices (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                code VARCHAR(32) UNIQUE NOT NULL,
                name VARCHAR(80) NOT NULL,
                location VARCHAR(80),
                secret_encrypted TEXT NOT NULL,
                is_active BOOLEAN NOT NULL DEFAULT TRUE,
                last_seen_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE leave_requests (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                submitted_by UUID NOT NULL REFERENCES users(id),
                leave_type VARCHAR(15) NOT NULL CHECK (leave_type IN ('SAKIT','IZIN','DISPENSASI')),
                start_date DATE NOT NULL,
                end_date DATE NOT NULL,
                attachment_path VARCHAR(255),
                reason TEXT,
                status VARCHAR(15) NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING','APPROVED','REJECTED','CANCELLED')),
                decided_by UUID REFERENCES users(id),
                decided_at TIMESTAMPTZ,
                decision_note TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                CHECK (end_date >= start_date)
            )
        SQL);

        DB::statement('CREATE INDEX leave_requests_status_idx ON leave_requests (status, start_date)');

        DB::statement(<<<'SQL'
            CREATE TABLE gate_passes (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                issued_by UUID NOT NULL REFERENCES users(id),
                reason TEXT NOT NULL,
                token_hash VARCHAR(64) UNIQUE NOT NULL,
                valid_from TIMESTAMPTZ NOT NULL,
                valid_until TIMESTAMPTZ NOT NULL,
                returned_at TIMESTAMPTZ,
                status VARCHAR(10) NOT NULL DEFAULT 'ACTIVE'
                    CHECK (status IN ('ACTIVE','RETURNED','EXPIRED','REVOKED')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                CHECK (valid_until > valid_from)
            )
        SQL);

        DB::statement('CREATE INDEX gate_passes_student_idx ON gate_passes (student_id, status)');

        DB::statement(<<<'SQL'
            CREATE TABLE gate_pass_logs (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                gate_pass_id UUID NOT NULL REFERENCES gate_passes(id) ON DELETE CASCADE,
                device_id UUID REFERENCES devices(id),
                checkpoint VARCHAR(10) NOT NULL CHECK (checkpoint IN ('OUT','RETURN')),
                result VARCHAR(15) NOT NULL CHECK (result IN ('VALID','EXPIRED','USED','UNKNOWN')),
                scanned_by UUID REFERENCES users(id),
                scanned_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        SQL);

        DB::statement(<<<'SQL'
            CREATE UNIQUE INDEX gate_pass_logs_valid_unique
                ON gate_pass_logs (gate_pass_id, checkpoint) WHERE result = 'VALID'
        SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE gate_events (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                client_event_id UUID NOT NULL UNIQUE,
                user_id UUID NOT NULL REFERENCES users(id),
                device_id UUID REFERENCES devices(id),
                direction VARCHAR(3) NOT NULL CHECK (direction IN ('IN','OUT')),
                method VARCHAR(12) NOT NULL
                    CHECK (method IN ('FACE_REC','DYNAMIC_QR','GPS_SELF','MANUAL')),
                status VARCHAR(20) NOT NULL
                    CHECK (status IN ('ON_TIME','LATE','EARLY_LEAVE','NORMAL_LEAVE','PROVISIONAL','REJECTED')),
                similarity REAL,
                spoof_score REAL,
                capture_path VARCHAR(255),
                gate_pass_id UUID REFERENCES gate_passes(id),
                attended_on DATE NOT NULL,
                occurred_at TIMESTAMPTZ NOT NULL,
                received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                synced_offline BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        SQL);

        DB::statement('CREATE INDEX gate_events_user_time_idx ON gate_events (user_id, occurred_at DESC)');
        DB::statement('CREATE INDEX gate_events_day_idx ON gate_events (attended_on)');

        DB::statement(<<<'SQL'
            CREATE TABLE gate_scan_attempts (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                client_event_id UUID NOT NULL UNIQUE,
                device_id UUID REFERENCES devices(id),
                direction VARCHAR(3) NOT NULL CHECK (direction IN ('IN','OUT')),
                method VARCHAR(12) NOT NULL CHECK (method IN ('FACE_REC','DYNAMIC_QR')),
                result VARCHAR(20) NOT NULL
                    CHECK (result IN ('NO_MATCH','AMBIGUOUS','SPOOF_SUSPECT','QR_EXPIRED',
                                      'QR_REPLAY','INVALID_PAYLOAD','ACCOUNT_INACTIVE')),
                similarity REAL,
                spoof_score REAL,
                attended_on DATE NOT NULL,
                occurred_at TIMESTAMPTZ NOT NULL,
                received_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        SQL);

        DB::statement('CREATE INDEX gate_scan_attempts_device_time_idx ON gate_scan_attempts (device_id, occurred_at DESC)');

        DB::statement(<<<'SQL'
            CREATE TABLE attendance_days (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                classroom_id SMALLINT REFERENCES classrooms(id),
                attendance_date DATE NOT NULL,
                day_status VARCHAR(20) NOT NULL
                    CHECK (day_status IN ('BELUM_HADIR','HADIR','TERLAMBAT','IZIN','SAKIT',
                                          'ALPHA','DISPENSASI')),
                departure_status VARCHAR(10) NOT NULL DEFAULT 'NONE'
                    CHECK (departure_status IN ('NONE','NORMAL','EARLY')),
                first_in_at TIMESTAMPTZ,
                last_out_at TIMESTAMPTZ,
                late_minutes INT NOT NULL DEFAULT 0,
                late_reason TEXT,
                late_reason_by UUID REFERENCES users(id),
                late_handled_at TIMESTAMPTZ,
                late_handled_by UUID REFERENCES users(id),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                UNIQUE (user_id, attendance_date)
            )
        SQL);

        DB::statement('CREATE INDEX attendance_days_date_status_idx ON attendance_days (attendance_date, day_status)');
        DB::statement('CREATE INDEX attendance_days_class_date_idx ON attendance_days (classroom_id, attendance_date)');

        DB::statement(<<<'SQL'
            CREATE TABLE teaching_sessions (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                schedule_id SMALLINT NOT NULL REFERENCES subject_schedules(id),
                teacher_id UUID NOT NULL REFERENCES users(id),
                substitute_for_teacher_id UUID REFERENCES users(id),
                session_date DATE NOT NULL,
                opened_at TIMESTAMPTZ NOT NULL,
                closed_at TIMESTAMPTZ,
                teaching_journal TEXT,
                verification_method VARCHAR(12)
                    CHECK (verification_method IN ('FACE_REC','DYNAMIC_QR','MANUAL')),
                opened_by_device_id UUID REFERENCES devices(id),
                UNIQUE (schedule_id, session_date),
                CHECK (closed_at IS NULL OR closed_at >= opened_at)
            )
        SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE lesson_attendances (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                session_id UUID NOT NULL REFERENCES teaching_sessions(id) ON DELETE CASCADE,
                student_id UUID NOT NULL REFERENCES users(id),
                status VARCHAR(20) NOT NULL
                    CHECK (status IN ('HADIR','SAKIT','IZIN','ALPHA','BOLOS_JP','DISPENSASI')),
                leave_request_id UUID REFERENCES leave_requests(id),
                note TEXT,
                recorded_by UUID REFERENCES users(id),
                recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                UNIQUE (session_id, student_id)
            )
        SQL);

        DB::statement('CREATE INDEX lesson_attendances_student_idx ON lesson_attendances (student_id)');
    }

    public function down(): void
    {
        foreach ([
            'lesson_attendances',
            'teaching_sessions',
            'attendance_days',
            'gate_scan_attempts',
            'gate_events',
            'gate_pass_logs',
            'gate_passes',
            'leave_requests',
            'devices',
            'face_embeddings',
        ] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
