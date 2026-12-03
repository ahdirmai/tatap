<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected static ?string $passwordHash = null;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'identity_number' => fake()->unique()->numerify('19############'),
            'full_name' => fake()->name(),
            'phone_wa' => null,
            'password_hash' => static::$passwordHash ??= Hash::make('password'),
            'is_active' => true,
            'last_login_at' => null,
        ];
    }

    public function inactive(): static
    {
        return $this->state(fn (): array => ['is_active' => false]);
    }

    public function parentAccount(string $phone = '628123456789'): static
    {
        return $this->state(fn (): array => [
            'identity_number' => $phone,
            'phone_wa' => $phone,
            'password_hash' => null,
        ]);
    }
}
