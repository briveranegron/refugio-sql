<?php

namespace App\Domain\Bestiary;

use App\Domain\Levels\Content\DatasetDefinition;
use App\Domain\Levels\Content\SpeciesDefinition;

/**
 * Merges the species of the datasets (`especies` table of each visible setup) with the facts of
 * content/species.json. The dataset wins for name, element, diet and image: it is what the player
 * queries. Order: species.json first, then any species only the datasets know.
 */
class SpeciesCatalogBuilder
{
    public const ELEMENTS = ['fuego', 'agua', 'planta', 'tormenta', 'roca', 'hielo', 'sombra', 'viento'];

    public function __construct(private readonly DragonCatalog $catalog) {}

    /**
     * @param  array<string, DatasetDefinition>  $datasets
     * @param  list<SpeciesDefinition>|null  $facts  null when species.json does not exist
     * @return array{species: list<array{slug: string, position: int, name: string, element: string, diet: string, fact: string, image: string}>, warnings: list<string>}
     */
    public function build(array $datasets, ?array $facts): array
    {
        $fromData = [];

        foreach ($datasets as $dataset) {
            foreach ($this->catalog->species($dataset->visibleSetupSql()) as $species) {
                $fromData[$species['slug']] ??= $species;
            }
        }

        $warnings = $facts === null ? ['No hay species.json: el bestiario no tendrá datos curiosos'] : [];
        $factsBySlug = [];

        foreach ($facts ?? [] as $fact) {
            $factsBySlug[$fact->slug] = $fact;
        }

        $slugs = array_values(array_unique([...array_keys($factsBySlug), ...array_keys($fromData)]));
        $species = [];

        foreach ($slugs as $position => $slug) {
            $data = $fromData[$slug] ?? null;
            $fact = $factsBySlug[$slug] ?? null;

            if ($data === null && $datasets !== []) {
                $warnings[] = "species.json: «{$slug}» no está en la tabla ".DragonCatalog::SPECIES_TABLE.' de ningún dataset';
            }

            if ($fact === null && $facts !== null) {
                $warnings[] = "species.json: falta el dato curioso de «{$slug}»";
            }

            $entry = [
                'slug' => $slug,
                'position' => $position + 1,
                'name' => $data['name'] ?? $fact->name ?? $slug,
                'element' => $data['element'] ?? $fact->element ?? '',
                'diet' => $data['diet'] ?? $fact->diet ?? '',
                'fact' => $fact->fact ?? '',
                'image' => $data['image'] ?? "/dragones/{$slug}.svg",
            ];

            if (! in_array($entry['element'], self::ELEMENTS, true)) {
                $warnings[] = "Especie «{$slug}»: elemento desconocido «{$entry['element']}»";
            }

            $species[] = $entry;
        }

        return ['species' => $species, 'warnings' => $warnings];
    }
}
