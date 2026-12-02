<?php

namespace App\Domain\Sql\Checking;

use App\Domain\Sql\Feedback\ErrorExplainer;
use App\Domain\Sql\Feedback\MisconceptionDetector;
use App\Domain\Sql\Sandbox\DatasetResult;
use App\Domain\Sql\Sandbox\SandboxException;
use App\Domain\Sql\Sandbox\SandboxOutcome;
use App\Domain\Sql\Sandbox\SandboxRunner;
use Illuminate\Support\Facades\Log;

/**
 * Decides whether an attempt is correct: runs it on the visible and hidden datasets in one sandbox
 * process and compares every result with the stored expectation.
 *
 * Nothing expected ever reaches the player: a diff only carries the player's own rows, counts and
 * the expected column names the task already shows.
 */
class AttemptEvaluator
{
    /** Maximum rows of the player's own result returned in a diff. */
    public const DIFF_LIMIT = 50;

    /** Placeholder for an expected column the task does not name. */
    public const HIDDEN_COLUMN = '?';

    public function __construct(
        private readonly SandboxRunner $sandbox,
        private readonly ResultComparator $comparator,
        private readonly ErrorExplainer $explainer,
        private readonly MisconceptionDetector $detector,
    ) {}

    public function evaluate(CheckSpec $spec, string $sql): Evaluation
    {
        $expectedRows = $spec->expected[CheckSpec::VISIBLE]->rowCount();

        try {
            $outcome = $this->sandbox->run($sql, $spec->datasets);

            if ($outcome->timedOut) {
                return $this->afterTimeout($spec, $sql, $expectedRows);
            }
        } catch (SandboxException $e) {
            return $this->crashed($e, $expectedRows);
        }

        $visible = $this->result($outcome, CheckSpec::VISIBLE);

        if (! $visible->ok) {
            return $this->failedToRun($spec, $sql, $visible, $expectedRows);
        }

        $comparison = $this->compareVisible($spec, $visible);

        if (! $comparison->matches()) {
            return $this->wrongVisible($spec, $sql, $visible, $comparison, $expectedRows);
        }

        if (! $this->passesHiddenDatasets($spec, $outcome)) {
            return $this->failsHiddenData($spec, $sql, $expectedRows);
        }

        return new Evaluation(
            correct: true,
            mismatch: null,
            misconception: $this->detector->detect($sql, null, null, $spec->schema, $spec->watch),
            expectedRowCount: $expectedRows,
        );
    }

    /**
     * The process was killed: run the visible dataset alone. A timeout that only happens on hidden
     * data must look like any other hidden-data failure (no timing oracle on hidden rows).
     */
    private function afterTimeout(CheckSpec $spec, string $sql, int $expectedRows): Evaluation
    {
        $outcome = $this->sandbox->run($sql, [CheckSpec::VISIBLE => $spec->datasets[CheckSpec::VISIBLE]]);

        if ($outcome->timedOut) {
            return new Evaluation(false, Mismatch::Timeout, Mismatch::Timeout->message(), expectedRowCount: $expectedRows);
        }

        $visible = $this->result($outcome, CheckSpec::VISIBLE);

        if (! $visible->ok) {
            return $this->failedToRun($spec, $sql, $visible, $expectedRows);
        }

        $comparison = $this->compareVisible($spec, $visible);

        return $comparison->matches()
            ? $this->failsHiddenData($spec, $sql, $expectedRows)
            : $this->wrongVisible($spec, $sql, $visible, $comparison, $expectedRows);
    }

    /** The sandbox crashed: generic answer for the player, details only in the log. */
    private function crashed(SandboxException $e, int $expectedRows): Evaluation
    {
        Log::warning('Refugio sandbox failed', ['reference' => $e->reference, 'detail' => $e->detail]);

        return new Evaluation(false, Mismatch::Unavailable, expectedRowCount: $expectedRows);
    }

    private function compareVisible(CheckSpec $spec, DatasetResult $visible): Comparison
    {
        return $this->comparator->compare(
            $spec->expected[CheckSpec::VISIBLE],
            ResultSet::fromDatasetResult($visible),
            $spec->columnMatch,
            $spec->orderMatters,
        );
    }

    private function wrongVisible(CheckSpec $spec, string $sql, DatasetResult $visible, Comparison $comparison, int $expectedRows): Evaluation
    {
        return new Evaluation(
            correct: false,
            mismatch: $comparison->mismatch,
            misconception: $this->detector->detect($sql, $comparison->mismatch, null, $spec->schema, $spec->watch),
            diff: $this->diff($spec, $visible, $comparison),
            expectedRowCount: $expectedRows,
        );
    }

    private function failsHiddenData(CheckSpec $spec, string $sql, int $expectedRows): Evaluation
    {
        return new Evaluation(
            correct: false,
            mismatch: Mismatch::HiddenData,
            misconception: $this->detector->detect($sql, Mismatch::HiddenData, null, $spec->schema, $spec->watch),
            expectedRowCount: $expectedRows,
        );
    }

    private function failedToRun(CheckSpec $spec, string $sql, DatasetResult $visible, int $expectedRows): Evaluation
    {
        $mismatch = Mismatch::fromSandboxError($visible->errorCode);
        $rawError = (string) $visible->error;

        return new Evaluation(
            correct: false,
            mismatch: $mismatch,
            error: $this->explainer->explain($rawError, $visible->errorCode, $spec->schema),
            rawError: $rawError,
            misconception: $this->detector->detect($sql, $mismatch, $rawError, $spec->schema, $spec->watch),
            expectedRowCount: $expectedRows,
        );
    }

    private function passesHiddenDatasets(CheckSpec $spec, SandboxOutcome $outcome): bool
    {
        foreach ($spec->hiddenIds() as $id) {
            $result = $this->result($outcome, $id);
            $expected = $spec->expected[$id] ?? null;

            if (! $result->ok || $expected === null) {
                return false;
            }

            $comparison = $this->comparator->compare(
                $expected,
                ResultSet::fromDatasetResult($result),
                $spec->columnMatch,
                $spec->orderMatters,
            );

            if (! $comparison->matches()) {
                return false;
            }
        }

        return true;
    }

    private function result(SandboxOutcome $outcome, string $id): DatasetResult
    {
        return $outcome->dataset($id) ?? DatasetResult::failed($id, 'syntax', 'missing dataset result');
    }

    /**
     * Diff on the visible dataset only (never hidden data). Expected rows are never sent: only how
     * many are missing. Expected columns the task does not name are masked.
     *
     * @return array{columns: list<string>, expectedColumns: list<string>, missing: list<list<string|int|float|null>>, extra: list<list<string|int|float|null>>, missingCount: int, extraCount: int}|null
     */
    private function diff(CheckSpec $spec, DatasetResult $visible, Comparison $comparison): ?array
    {
        if ($comparison->mismatch === null || ! $comparison->mismatch->hasDiff()) {
            return null;
        }

        $named = $spec->namedInTask();

        return [
            'columns' => $visible->columns,
            'expectedColumns' => array_map(
                fn (string $column) => isset($named[mb_strtolower($column)]) ? $column : self::HIDDEN_COLUMN,
                $spec->expected[CheckSpec::VISIBLE]->columns,
            ),
            'missing' => [],
            'extra' => array_slice($comparison->extra, 0, self::DIFF_LIMIT),
            'missingCount' => count($comparison->missing),
            'extraCount' => count($comparison->extra),
        ];
    }
}
