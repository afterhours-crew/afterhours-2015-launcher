export const pictures = [
  { id: "style", label: "Rose" },
  { id: "speed", label: "Cobalt" },
  { id: "build", label: "Amber" },
  { id: "crew", label: "Jade" },
  { id: "outlaw", label: "Violet" },
  { id: "peach", label: "Ember" },
] as const;
export type Picture = (typeof pictures)[number]["id"];
export interface Person {
  id: number;
  name: string;
  picture: Picture;
  image?: string;
}
export interface Profiles {
  revision: number;
  active: number | null;
  people: Person[];
}

export function emptyProfiles(): Profiles {
  return { revision: 0, active: null, people: [] };
}

export function putProfile(
  state: Profiles,
  id: number | null,
  name: string,
  picture: Picture,
  image?: string,
): Profiles {
  const clean = name.trim();
  if (!clean || clean.length > 32) throw new Error("Use a profile name of 1–32 characters.");
  const revision = state.revision + 1;
  const person = { id: id ?? revision, name: clean, picture, image };
  const people =
    id === null ? [...state.people, person] : state.people.map((p) => (p.id === id ? person : p));
  return { revision, people, active: id === null ? person.id : state.active };
}

export function removeProfile(state: Profiles, id: number): Profiles {
  const people = state.people.filter((p) => p.id !== id);
  return {
    revision: state.revision + 1,
    people,
    active: state.active === id ? (people[0]?.id ?? null) : state.active,
  };
}
