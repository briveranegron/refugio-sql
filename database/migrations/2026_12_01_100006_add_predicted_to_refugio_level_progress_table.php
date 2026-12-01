<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** The row-count prediction of a predict level, fixed by the first submission that carries one. */
    public function up(): void
    {
        Schema::table('level_progress', function (Blueprint $table) {
            $table->unsignedInteger('predicted')->nullable()->after('hints_used');
        });
    }

    public function down(): void
    {
        Schema::table('level_progress', function (Blueprint $table) {
            $table->dropColumn('predicted');
        });
    }
};
