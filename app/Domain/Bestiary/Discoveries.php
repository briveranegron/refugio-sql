<?php

namespace App\Domain\Bestiary;

use App\Models\Level;
use App\Models\LevelProgress;
use App\Models\Player;
use App\Models\Species;
use Illuminate\Database\Eloquent\Collection;

/**
 * Species a player has discovered. Derived, not stored: a species is discovered once the player
 * has solved a level whose solution returns dragons of that species (Level::$reveals, computed
 * by levels:sync on the visible dataset).
 */
class Discoveries
{
    /** @var Collection<int, Species>|null */
    private ?Collection $species = null;

    /** @return Collection<int, Species> every species, in bestiary order */
    public function species(): Collection
    {
        return $this->species ??= Species::query()->orderBy('position')->get();
    }

    public function totalSpecies(): int
    {
        return $this->species()->count();
    }

    /** @return list<string> discovered species slugs, in bestiary order */
    public function slugs(Player $player): array
    {
        if (! $player->exists) {
            return [];
        }

        $revealed = Level::query()
            ->whereIn('id', LevelProgress::query()
                ->select('level_id')
                ->where('player_id', $player->id)
                ->where('status', LevelProgress::SOLVED))
            ->pluck('reveals')
            ->flatten()
            ->filter(fn ($slug) => is_string($slug))
            ->flip();

        return array_values($this->species()
            ->filter(fn (Species $species) => $revealed->has($species->slug))
            ->map(fn (Species $species) => $species->slug)
            ->all());
    }

    /**
     * Every species as a SpeciesCard. The fun fact stays hidden until discovered.
     *
     * @return list<array{slug: string, name: string, element: string, diet: string, fact: string, image: string, discovered: bool}>
     */
    public function cards(Player $player): array
    {
        $discovered = array_flip($this->slugs($player));

        return array_values($this->species()
            ->map(fn (Species $species) => $this->card($species, isset($discovered[$species->slug])))
            ->all());
    }

    /**
     * Cards of the given species (e.g. the ones discovered by a submission), all discovered.
     *
     * @param  list<string>  $slugs
     * @return list<array{slug: string, name: string, element: string, diet: string, fact: string, image: string, discovered: bool}>
     */
    public function cardsFor(array $slugs): array
    {
        $wanted = array_flip($slugs);

        return array_values($this->species()
            ->filter(fn (Species $species) => isset($wanted[$species->slug]))
            ->map(fn (Species $species) => $this->card($species, true))
            ->all());
    }

    /** @return array{slug: string, name: string, element: string, diet: string, fact: string, image: string, discovered: bool} */
    private function card(Species $species, bool $discovered): array
    {
        return [
            'slug' => $species->slug,
            'name' => $species->name,
            'element' => $species->element,
            'diet' => $species->diet,
            'fact' => $discovered ? $species->fact : '',
            'image' => $species->image,
            'discovered' => $discovered,
        ];
    }
}
