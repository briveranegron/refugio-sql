<?php

namespace App\Domain\Sql\Sandbox;

/**
 * Outcome of running one SQL text against one dataset inside the sandbox.
 */
final readonly class DatasetResult
{
    /**
     * @param  list<string>  $columns
     * @param  list<list<string|int|float|null>>  $rows
     */
    public function __construct(
        public string $id,
        public bool $ok,
        public ?string $error,
        public ?string $errorCode,
        public array $columns,
        public array $rows,
        public bool $truncated,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public static function fromArray(array $data): self
    {
        return new self(
            id: (string) ($data['id'] ?? ''),
            ok: (bool) ($data['ok'] ?? false),
            error: isset($data['error']) ? (string) $data['error'] : null,
            errorCode: isset($data['errorCode']) ? (string) $data['errorCode'] : null,
            columns: array_values(array_map('strval', (array) ($data['columns'] ?? []))),
            rows: array_values(array_map(
                fn ($row) => array_values((array) $row),
                (array) ($data['rows'] ?? []),
            )),
            truncated: (bool) ($data['truncated'] ?? false),
        );
    }

    public static function failed(string $id, string $errorCode, string $error): self
    {
        return new self($id, false, $error, $errorCode, [], [], false);
    }
}
