<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Seeds the 6 standard Indonesian school utility WhatsApp templates (F-31).
 */
class DefaultWaTemplatesSeeder extends Seeder
{
    /**
     * @var list<array{code: string, name: string, language: string, category: string, body: string, variables: list<string>}>
     */
    private const TEMPLATES = [
        [
            'code' => 'GATE_CHECKIN',
            'name' => 'Presensi Masuk Gerbang',
            'language' => 'id',
            'category' => 'UTILITY',
            'body' => '[{{school_name}}] Ananda {{student_name}} ({{classroom}}) telah tiba di sekolah pukul {{time}} ({{date}}). Pantau presensi: {{portal_url}}',
            'variables' => ['school_name', 'student_name', 'classroom', 'time', 'date', 'portal_url'],
        ],
        [
            'code' => 'GATE_LATE',
            'name' => 'Notifikasi Keterlambatan Gerbang',
            'language' => 'id',
            'category' => 'UTILITY',
            'body' => '[{{school_name}}] Ananda {{student_name}} ({{classroom}}) tercatat terlambat {{late_minutes}} menit pada pukul {{time}} ({{date}}). Detail: {{portal_url}}',
            'variables' => ['school_name', 'student_name', 'classroom', 'late_minutes', 'time', 'date', 'portal_url'],
        ],
        [
            'code' => 'GATE_CHECKOUT',
            'name' => 'Presensi Pulang Gerbang',
            'language' => 'id',
            'category' => 'UTILITY',
            'body' => '[{{school_name}}] Ananda {{student_name}} ({{classroom}}) telah meninggalkan sekolah pukul {{time}} ({{date}}). Pantau presensi: {{portal_url}}',
            'variables' => ['school_name', 'student_name', 'classroom', 'time', 'date', 'portal_url'],
        ],
        [
            'code' => 'BOLOS_ALERT',
            'name' => 'Peringatan Ketidakhadiran Jam Pelajaran',
            'language' => 'id',
            'category' => 'UTILITY',
            'body' => '[{{school_name}}] Ananda {{student_name}} ({{classroom}}) tidak hadir pada jam pelajaran {{subject}} tanggal {{date}} meskipun tercatat hadir di gerbang. Detail: {{portal_url}}',
            'variables' => ['school_name', 'student_name', 'classroom', 'subject', 'date', 'portal_url'],
        ],
        [
            'code' => 'SP_ISSUED',
            'name' => 'Pemberitahuan Surat Peringatan',
            'language' => 'id',
            'category' => 'UTILITY',
            'body' => '[{{school_name}}] Surat Peringatan tingkat {{sp_level}} telah diterbitkan untuk Ananda {{student_name}} ({{classroom}}). Kode verifikasi: {{verification_code}}. Detail: {{portal_url}}',
            'variables' => ['school_name', 'sp_level', 'student_name', 'classroom', 'verification_code', 'portal_url'],
        ],
        [
            'code' => 'LEAVE_DECIDED',
            'name' => 'Keputusan Pengajuan Izin atau Sakit',
            'language' => 'id',
            'category' => 'UTILITY',
            'body' => '[{{school_name}}] Pengajuan {{leave_type}} untuk Ananda {{student_name}} ({{start_date}} s.d. {{end_date}}) telah {{decision}}. Detail: {{portal_url}}',
            'variables' => ['school_name', 'leave_type', 'student_name', 'start_date', 'end_date', 'decision', 'portal_url'],
        ],
    ];

    public function run(): void
    {
        $now = now();

        foreach (self::TEMPLATES as $template) {
            $exists = DB::table('wa_templates')
                ->where('code', $template['code'])
                ->exists();

            if ($exists) {
                DB::table('wa_templates')
                    ->where('code', $template['code'])
                    ->update([
                        'name' => $template['name'],
                        'language' => $template['language'],
                        'category' => $template['category'],
                        'body' => $template['body'],
                        'variables' => json_encode($template['variables'], JSON_UNESCAPED_UNICODE),
                        'is_active' => true,
                    ]);
            } else {
                DB::table('wa_templates')->insert([
                    'id' => (string) Str::uuid(),
                    'code' => $template['code'],
                    'name' => $template['name'],
                    'language' => $template['language'],
                    'category' => $template['category'],
                    'body' => $template['body'],
                    'variables' => json_encode($template['variables'], JSON_UNESCAPED_UNICODE),
                    'provider_template_id' => null,
                    'is_active' => true,
                    'created_at' => $now,
                ]);
            }
        }
    }
}
