<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('datasets', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->longText('setup_sql');          // visible schema + seed (public)
            $table->json('hidden_setups');          // hidden dataset id => setup SQL (never public)
            $table->json('tables');                 // TableInfo[] for the editor and feedback
            $table->string('content_hash', 64);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('datasets');
    }
};
