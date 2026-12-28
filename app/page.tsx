import {
  EMPTY_DECK_COPY,
  FORM_LINK_COPY,
  NONEMPTY_DECK_COPY,
} from "@/lib/domain";
import { readDeck } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function SwipePage() {
  const deck = await readDeck();

  if (deck.kind === "empty") {
    return (
      <main>
        <h1>Fooder</h1>
        <p>{EMPTY_DECK_COPY}</p>
        <p>
          <a href="/form">{FORM_LINK_COPY}</a>
        </p>
      </main>
    );
  }

  return (
    <main>
      <h1>Fooder</h1>
      <p>{NONEMPTY_DECK_COPY}</p>
    </main>
  );
}
