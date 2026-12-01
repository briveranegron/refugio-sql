<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('levels', function (Blueprint $table) {
            $table->id();
            $table->foreignId('chapter_id')->constrained()->cascadeOnDelete();
            $table->string('slug')->unique();
            $table->unsignedInteger('position');
            $table->string('type', 16);             // write | predict | debug
            $table->string('title');
            $table->json('concepts');
            $table->string('dataset_slug');
            $table->json('content');                // public: character, briefing, task, starterSql, predict, visualize, success
            $table->json('hints');                  // unlocked one by one
            $table->json('watch');                  // misconception codes
            $table->string('column_match', 16)->default('by_name');
            $table->boolean('order_matters')->default(false);
            $table->text('solution');               // secret
            $table->json('expected');               // secret: dataset id => {columns, rows}
            $table->string('content_hash', 64);
            $table->timestamps();

            $table->index(['chapter_id', 'position']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('levels');
    }
};
