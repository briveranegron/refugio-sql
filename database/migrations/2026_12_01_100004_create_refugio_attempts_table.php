<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attempts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->foreignId('level_id')->constrained()->cascadeOnDelete();
            $table->text('sql');
            $table->string('sql_hash', 64);
            $table->boolean('correct');
            $table->string('mismatch', 32)->nullable();
            $table->string('misconception', 64)->nullable()->index();
            $table->integer('predicted')->nullable();
            $table->unsignedSmallInteger('hints_used')->default(0);
            $table->unsignedInteger('duration_ms')->default(0);
            $table->timestamps();

            $table->index(['player_id', 'level_id']);
            $table->index(['level_id', 'correct']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attempts');
    }
};
