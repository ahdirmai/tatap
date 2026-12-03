<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Framework session storage only.
 *
 * TATAP identity is owned by the canonical `users` table (UUID) in the
 * PLAT-03 core schema migration. The framework's scalar users and
 * password_reset_tokens tables are intentionally not created: TATAP has no
 * framework password-reset flow, and a second `users` table would collide.
 *
 * Safe rollback: `down()` drops only `sessions`; canonical TATAP tables
 * (including `users`) roll back in reverse dependency order in the PLAT-03
 * core migration. This branch is pre-release, so no data migration is needed.
 */
return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('sessions', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->uuid('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('sessions');
    }
};
