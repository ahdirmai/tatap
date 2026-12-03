<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\DB;

/**
 * Canonical TATAP identity (03 §2): UUID primary key, identity_number login,
 * Argon2id password_hash. Parent accounts have no password and use Magic Link.
 */
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasUuids, Notifiable, SoftDeletes;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'identity_number',
        'full_name',
        'photo_path',
        'phone_wa',
        'password_hash',
        'is_active',
    ];

    /**
     * @var list<string>
     */
    protected $hidden = [
        'password_hash',
        'totp_secret_encrypted',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'last_login_at' => 'datetime',
            'password_hash' => 'hashed',
            'deleted_at' => 'datetime',
        ];
    }

    public function getAuthPassword(): string
    {
        return (string) $this->password_hash;
    }

    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    /**
     * @var list<string>|null
     */
    private ?array $cachedRoleNames = null;

    /**
     * @var list<string>|null
     */
    private ?array $cachedPermissionNames = null;

    /**
     * @return list<string>
     */
    public function roleNames(): array
    {
        return $this->cachedRoleNames ??= DB::table('user_roles')
            ->join('roles', 'roles.id', '=', 'user_roles.role_id')
            ->where('user_roles.user_id', $this->getKey())
            ->orderBy('roles.name')
            ->pluck('roles.name')
            ->all();
    }

    /**
     * Union of permissions across every assigned role (03 §2.1).
     *
     * @return list<string>
     */
    public function permissionNames(): array
    {
        return $this->cachedPermissionNames ??= DB::table('user_roles')
            ->join('role_permissions', 'role_permissions.role_id', '=', 'user_roles.role_id')
            ->join('permissions', 'permissions.id', '=', 'role_permissions.permission_id')
            ->where('user_roles.user_id', $this->getKey())
            ->distinct()
            ->orderBy('permissions.name')
            ->pluck('permissions.name')
            ->all();
    }

    public function hasRole(string $role): bool
    {
        return in_array($role, $this->roleNames(), true);
    }

    public function hasPermission(string $permission): bool
    {
        return in_array($permission, $this->permissionNames(), true);
    }
}
