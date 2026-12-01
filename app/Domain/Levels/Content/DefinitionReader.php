<?php

namespace App\Domain\Levels\Content;

/**
 * Reads typed fields from decoded content JSON and collects every validation error.
 */
final class DefinitionReader
{
    /** @var list<string> */
    private array $errors = [];

    /** @param  array<mixed>  $data */
    public function __construct(
        private readonly array $data,
        private readonly string $source,
    ) {}

    public function fail(string $message): void
    {
        $this->errors[] = "{$this->source}: {$message}";
    }

    /** @throws ContentException */
    public function throwIfFailed(): void
    {
        if ($this->errors !== []) {
            throw new ContentException($this->errors);
        }
    }

    public function string(string $key, bool $required = true): string
    {
        $value = $this->data[$key] ?? null;

        if (is_string($value) && ($value !== '' || ! $required)) {
            return $value;
        }

        if ($required || $value !== null) {
            $this->fail("{$key} debe ser un texto".($required ? ' no vacío' : ''));
        }

        return '';
    }

    public function slug(string $key): string
    {
        $value = $this->string($key);

        if ($value !== '' && preg_match('/^[a-z0-9]+(-[a-z0-9]+)*$/', $value) !== 1) {
            $this->fail("{$key} debe estar en minúsculas, con guiones y sin tildes");
        }

        return $value;
    }

    public function int(string $key): int
    {
        $value = $this->data[$key] ?? null;

        if (! is_int($value) || $value < 1) {
            $this->fail("{$key} debe ser un entero positivo");

            return 0;
        }

        return $value;
    }

    /** @return array<mixed> */
    public function object(string $key): array
    {
        $value = $this->data[$key] ?? [];

        if (! is_array($value)) {
            $this->fail("{$key} debe ser un objeto");

            return [];
        }

        return $value;
    }

    /** @return list<string> */
    public function strings(string $key, bool $required = true): array
    {
        $value = $this->data[$key] ?? null;

        if ($value === null && ! $required) {
            return [];
        }

        if (! is_array($value) || ! array_is_list($value) || array_filter($value, fn ($v) => ! is_string($v)) !== []) {
            $this->fail("{$key} debe ser una lista de textos");

            return [];
        }

        return $value;
    }

    /**
     * @param  list<string>  $allowed
     * @return list<string>
     */
    public function subset(string $key, array $allowed): array
    {
        $values = $this->strings($key, required: false);
        $unknown = array_diff($values, $allowed);

        if ($unknown !== []) {
            $this->fail("{$key} contiene valores no válidos: ".implode(', ', $unknown));
        }

        return array_values(array_intersect($values, $allowed));
    }

    /** @return list<array{speaker: string, mood: string, text: string, name?: string}> */
    public function dialogue(string $key, bool $required = true): array
    {
        $value = $this->data[$key] ?? null;

        if ($value === null && ! $required) {
            return [];
        }

        if (! is_array($value) || ! array_is_list($value) || ($required && $value === [])) {
            $this->fail("{$key} debe ser una lista de diálogos");

            return [];
        }

        $lines = [];
        foreach ($value as $index => $line) {
            $speaker = is_array($line) ? ($line['speaker'] ?? null) : null;
            $mood = is_array($line) ? ($line['mood'] ?? 'idle') : null;
            $text = is_array($line) ? ($line['text'] ?? null) : null;

            if (! is_string($speaker) || ! is_string($text) || ! in_array($mood, LevelDefinition::MOODS, true)) {
                $this->fail("{$key}[{$index}] necesita speaker, mood válido y text");

                continue;
            }

            $name = is_array($line) ? ($line['name'] ?? null) : null;

            if ($name !== null && (! is_string($name) || trim($name) === '' || mb_strlen($name) > 40)) {
                $this->fail("{$key}[{$index}].name debe ser un texto corto");

                continue;
            }

            $entry = ['speaker' => $speaker, 'mood' => $mood, 'text' => $text];

            // The character's own name ("Cerilla"); the speaker is the species.
            if (is_string($name)) {
                $entry['name'] = trim($name);
            }

            $lines[] = $entry;
        }

        return $lines;
    }
}
