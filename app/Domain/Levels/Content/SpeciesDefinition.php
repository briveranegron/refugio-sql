<?php

namespace App\Domain\Levels\Content;

/**
 * An entry of content/species.json. The dataset `especies` table wins for name, element, diet
 * and image (it is what the player queries); this file adds the fun fact.
 */
final readonly class SpeciesDefinition
{
    public function __construct(
        public string $slug,
        public string $name,
        public string $element,
        public string $diet,
        public string $fact,
    ) {}

    /**
     * @param  array<mixed>  $data
     *
     * @throws ContentException
     */
    public static function fromArray(array $data, string $source): self
    {
        $reader = new DefinitionReader($data, $source);

        $definition = new self(
            slug: $reader->slug('slug'),
            name: $reader->string('name'),
            element: $reader->string('element', required: false),
            diet: $reader->string('diet', required: false),
            fact: $reader->string('fact'),
        );

        $reader->throwIfFailed();

        return $definition;
    }
}
