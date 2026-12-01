<?php

namespace App\Domain\Levels\Content;

/**
 * An entry of content/concepts.json: one SQL technique of the keeper's manual.
 */
final readonly class ConceptDefinition
{
    public function __construct(
        public string $key,
        public string $title,
        public string $formula,
        public string $example,
        public string $explanation,
        public ?string $introducedBy,
    ) {}

    /**
     * @param  array<mixed>  $data
     *
     * @throws ContentException
     */
    public static function fromArray(array $data, string $source): self
    {
        $reader = new DefinitionReader($data, $source);
        $introducedBy = $data['introducedBy'] ?? null;

        if ($introducedBy !== null && (! is_string($introducedBy) || $introducedBy === '')) {
            $reader->fail('introducedBy debe ser el slug de un nivel');
            $introducedBy = null;
        }

        $definition = new self(
            key: $reader->slug('key'),
            title: $reader->string('title'),
            formula: $reader->string('formula'),
            example: $reader->string('example'),
            explanation: $reader->string('explanation'),
            introducedBy: $introducedBy,
        );

        $reader->throwIfFailed();

        return $definition;
    }
}
