<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('level_progress', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->foreignId('level_id')->constrained()->cascadeOnDelete();
            $table->string('status', 16)->default('available'); // available | solved
            $table->unsignedTinyInteger('stars')->default(0);
            $table->unsignedSmallInteger('hints_used')->default(0);
            $table->timestamp('solved_at')->nullable();
            $table->timestamps();

            $table->unique(['player_id', 'level_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('level_progress');
    }
};
