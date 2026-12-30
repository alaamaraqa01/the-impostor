export interface Player {
  /** The person's account or Pass & Play seat. */
  id: string;
  /** The key of the database row. */
  rowId: string;
  name: string;
  isHost: boolean;
  isReady: boolean;
  characterId: string;
}
