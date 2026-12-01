<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * v2: species a level reveals when solved (computed by levels:sync) and the visible dragon rows
     * the scene uses to recognise dragons in a result.
     */
    public function up(): void
    {
        Schema::table('levels', function (Blueprint $table) {
            $table->json('reveals')->nullable()->after('expected');     // species slugs
        });

        Schema::table('datasets', function (Blueprint $table) {
            $table->json('lookup')->nullable()->after('tables');        // visible {id, nombre, especie} rows
        });
    }

    public function down(): void
    {
        Schema::table('levels', function (Blueprint $table) {
            $table->dropColumn('reveals');
        });

        Schema::table('datasets', function (Blueprint $table) {
            $table->dropColumn('lookup');
        });
    }
};
