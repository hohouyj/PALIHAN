"use client";

import Link from "next/link";
import CharacterBuilder from "@/components/CharacterBuilder";
import { useCharacter } from "@/lib/storage";
import { useCharacterId } from "@/lib/useCharacterId";

export default function EditCharacterPage() {
  const id = useCharacterId();
  const { character, ready } = useCharacter(id);

  if (!ready) return <p className="text-ink/60">Loading…</p>;
  if (!character)
    return (
      <div className="sheet-box p-8 text-center">
        <p className="text-ink/70">Character not found in this browser.</p>
        <Link href="/characters" className="btn-primary mt-4">
          Back to characters
        </Link>
      </div>
    );

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold text-maroon">Edit {character.name}</h1>
      <CharacterBuilder initial={character} />
    </div>
  );
}
