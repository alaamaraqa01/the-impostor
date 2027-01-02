import "../mafia.css";
import { roleArt } from "../art/cast";
import Portrait from "../art/portrait";

const CAST = [roleArt("citizen", "rose"), roleArt("investigator", "mask"), roleArt("mafia", "mask"), roleArt("doctor", "crown"), roleArt("citizen", "anchor")];

/** Five of the town's people, side by side. */
export default function LineUp() {
  return (
    <div className="m-lineup" aria-hidden="true">
      {CAST.map((art) => <Portrait key={art.id} art={art} />)}
    </div>
  );
}
