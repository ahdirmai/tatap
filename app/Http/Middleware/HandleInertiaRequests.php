<?php

namespace App\Http\Middleware;

use App\Services\LicenseService;
use App\Services\NavigationResolver;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $whiteLabel = (bool) config('tatap.white_label', true);

        $school = null;
        try {
            $row = DB::table('school_settings')->where('id', 1)->first();
            if ($row !== null) {
                $school = [
                    'npsn' => $row->npsn,
                    'school_name' => $whiteLabel ? $row->school_name : 'TATAP Smart School',
                    'actual_school_name' => $row->school_name,
                    'address' => $row->address,
                    'principal_name' => $row->principal_name,
                    'principal_nip' => $row->principal_nip,
                    'logo_path' => $whiteLabel ? $row->logo_path : null,
                    'primary_color' => $whiteLabel ? $row->primary_color : '#D9F99D',
                    'timezone' => $row->timezone,
                    'gate_open_time' => $row->gate_open_time,
                    'late_after_time' => $row->late_after_time,
                    'dismissal_time' => $row->dismissal_time,
                    'white_label' => $whiteLabel,
                    'deployment_mode' => (string) config('tatap.deployment_mode', 'dedicated_whitelabel'),
                ];
            }
        } catch (\Throwable) {
            // DB might not be migrated in isolated unit tests
        }

        $license = null;
        try {
            $license = app(LicenseService::class)->status();
        } catch (\Throwable) {
            $license = ['state' => 'ACTIVE', 'read_only' => false];
        }

        $nav = [];
        $authPayload = null;
        if ($user !== null) {
            try {
                $nav = app(NavigationResolver::class)->forUser($user);
                $authPayload = [
                    'id' => $user->id,
                    'identity_number' => $user->identity_number,
                    'full_name' => $user->full_name,
                    'photo_path' => $user->photo_path,
                    'phone_wa' => $user->phone_wa,
                    'roles' => $user->roleNames(),
                    'permissions' => $user->permissionNames(),
                ];
            } catch (\Throwable) {
                // Safe fallback if roles tables absent
            }
        }

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $authPayload,
            ],
            'nav' => $nav,
            'school' => $school,
            'license' => $license,
            'csrf_token' => csrf_token(),
        ];
    }
}
