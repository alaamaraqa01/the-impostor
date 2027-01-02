# Project audit - The Impostor

Audited 2026-12-29, updated 2026-12-30. Status words: **fixed** = changed and tested, and live since `supabase/setup.sql` ran; **open** = not done.

## Stack

React 19, TypeScript 6, Vite 8, Tailwind 4 with custom CSS. Supabase (anonymous auth, Postgres functions, Realtime). LiveKit voice.
No router: `src/App.tsx` picks the screen from room state. `src/room/` holds the room state and all game communication; `src/hooks/use-room.ts` connects it to React. Arabic (default) and English.
The start page offers the two games; an invitation link (`?join=CODE`) shows only a name field and the join button.

## Game rules as implemented

1. **Create**: name, mode (Online, Local devices, Pass & Play), 3-20 seats, impostors (at least 2 normal players must remain), 1-10 games, discussion 30-600 s, voting 15-180 s. The creator is host. Six-character code.
2. **Join**: by code, link or QR, only in the lobby. Players are identified by an anonymous Supabase user stored in the browser.
3. **Start**: host only, 3 or more players, everyone ready (Pass & Play skips readiness).
4. **Roles**: impostors are drawn at random on the server. Everyone else sees the secret word. All must confirm.
5. **Round 1**: discussion, then a private vote. In every discussion the time is split evenly between the question pairs, in the same order on all devices. The asker is green, the asked player is red. This only guides the table: the total time and the host's "End discussion" are unchanged, and the database does not enforce it.
6. **Round 2**: each player in turn picks someone to question: anyone except themselves and the player they asked in Round 1 (120 s), then discussion and a vote. In Pass & Play the question is asked right after the pick, and there is no time limit.
7. **Host decision**: play Round 3 or go to the final vote.
8. **Round 3** (optional): like Round 2, but anyone except yourself.
9. **Final vote**, then the **impostor guesses** the word from a list. With several impostors, the first guess counts.
10. **Winner**: a correct guess wins for the impostor, otherwise the players win. Votes never eliminate anyone, so ties have no effect.
11. **Points** for normal players: 300 / 200 / 150 / 100 for a correct vote in rounds 1 / 2 / 3 / final; 50 if they were right earlier but not in that vote. Only the **first** choice in a round counts for the 50 (changed 2026-12-29: switching votes repeatedly used to collect it for certain). Impostors score 0.
12. **Next game** starts after 12 s (was 4 s, too short to read the result) until the session is complete. **Play Again** returns to the lobby with scores cleared.

Votes can be changed until everyone has voted. If the host leaves, the room closes; there is no host transfer.

Time limits added 2026-12-29 (Online and Local only): role reveal 90 s, host decision 60 s (then the final vote), guess 60 s (then the players win). If the host has gone, any player's device starts the next game after about 24 s.

### Behaviour that was missing and is now defined

| Situation | Behaviour |
|---|---|
| A player leaves mid-game | The table continues without them; votes for them are void |
| Too few players or no impostor left | The match is abandoned, back to the lobby, no winner |
| The impostor leaves during the guess | The players win |
| Voting time runs out | Missing votes score 0 and the game moves on. Untimed in Pass & Play |
| Someone disappears | The host can remove them; a returning player gets their seat back |
| Next game in a session | Starts without readying up again |

## A. Implemented and working (tested locally with the fixed SQL)

Room creation, joining, QR/link sharing, lobby, readiness, characters, role reveal, all three rounds, voting, scoring, guess, results, multi-game sessions, rematch, Pass & Play, reconnect after reload, Arabic/RTL.

### Mafia (added 2027-01-02, database script live)

A separate game on the same rooms, sign-in, voice and reactions. The database runs it: it deals the roles, keeps the clock, resolves each night and
vote, and decides the winner. Devices only ask `mafia_get_state` what they may see, every 2.5 s and at every Realtime signal.

- **Order:** roles -> night 1 (Mafia meets, Investigator) -> discussion -> vote -> night 2 (Mafia, Doctor, Investigator) -> result -> discussion ...
- **Cards:** the host counts only the Mafia and the citizens; the Doctor and the Investigator are switched on or off, at most one of each (screen
  rule since 2027-01-02). A switched-off role is replaced by a citizen and never called at night. The database still accepts up to 5 of each.
- **Discussion:** each living player can add 30 seconds once per discussion. The vote starts early when every living, connected player has tapped
  "Skip to the vote"; a tap can be taken back. Nobody can skip alone, not even the host, who may be Mafia.
- **Decisions the brief left open:** a missing vote is drawn at random, because voting is mandatory; if the Mafia does not agree in time nobody dies,
  and the town reads the same sentence as after a rescue; if hidden roles are chosen, a role whose player is out is still called, so the silence
  reveals nothing; if the host loses the connection, any player can take over. If the
  host leaves on purpose, the room closes for everybody, as in the other modes (the app calls `cancel_room`; changed 2027-01-02).
- **Code:** `src/mafia/`, `supabase/sql/09` to `14`. Characters: `src/mafia/art/` (drawn as SVG in code, no image files).

## B. Partial

| Feature | What is missing |
|---|---|
| Voice chat | The function is live. Two people talking is not tested |
| Arabic | All screens translated, but the text needs a read by a native speaker. Secret words are in whatever language `game_words` holds |

## C. Missing

Host transfer (a match survives without the host, but only the host can use Play Again), online/offline indicators, automated UI tests in the repository.

## D. Bugs and debt

| # | Problem | Status |
|---|---|---|
| 1 | Every match froze at role reveal: the scripts passed `integer` where `smallint` was required | fixed |
| 2 | Any player could call `is_impostor_in_room` and learn the impostor | fixed |
| 3 | Strangers could end or erase any game (`finish_match`, `reset_match_state`) | fixed |
| 4 | Scores were readable mid-game and gave the impostor away | fixed |
| 5 | Hosts could edit `rooms` directly; players could edit their own `players` row | fixed |
| 6 | Any player could end discussion early (`finish_my_turn` with NULL) or restart Round 1 (`confirm_my_role_seen` again) | fixed |
| 7 | Selection timeouts failed unless the late player was the host, and only the host could trigger them | fixed |
| 8 | The voting timer was configurable but never applied | fixed |
| 9 | Someone leaving mid-game froze the table | fixed |
| 10 | Pass & Play: adding seats failed where `players.user_id` links to accounts | fixed |
| 11 | "Next game" reset the whole session, and old scores blocked new ones after a rematch | fixed |
| 12 | Pass & Play stuck in Round 2/3 selection, and at the guess unless the impostor sat first | fixed |
| 13 | `npm run build` failed on two unused variables | fixed |
| 14 | When the host left or removed someone, other screens kept showing the dead room | fixed |
| 15 | Missed Realtime events were never recovered; one network error dropped the saved seat | fixed |
| 16 | Timers used each device's own clock | fixed |
| 17 | Creating a room ignored the chosen settings, silently, when the database was not upgraded | fixed: unsupported modes now show an error |
| 18 | The previous seat's or previous game's role could flash briefly | fixed |
| 19 | One tap on Leave closed the room for everyone | fixed: asks first |
| 20 | The sound button did nothing; copy failed on http addresses; inputs had no linked labels; the winner was shown twice | fixed |
| 21 | Edge Function answers lacked CORS headers, so browsers would reject them | fixed, not deployed |
| 22 | Players can change votes repeatedly to collect the 50-point consolation | fixed: only the first choice counts |
| 23 | `src/hooks/room/` is an unfinished, unused copy of `use-room.ts` | fixed: removed |
| 24 | Unused: `socket.io-client`, `react-router-dom`, `src/services/`, `src/App.css`, one-off files in `scripts/` | fixed: removed |
| 25 | Two lockfiles. pnpm is in use; `package-lock.json` is out of date | fixed: removed |
| 26 | One 1.1 MB JavaScript bundle; LiveKit could load on demand | fixed: 577 kB, LiveKit (612 kB) loads only for Online rooms |
| 27 | `use-room.ts` and `game-page.tsx` are very large | fixed: the 2,309-line hook is now 8 modules in `src/room/`, the largest 330 lines |
| 28 | The repository has no commits, so there is no history to go back to | open |
| 29 | **Start Game failed in every mode on the live project** (`23505 game_player_states_pkey`): the rows that `start_game` inserts already existed. The likely cause is an old trigger that is not visible from outside; the setup report names it | fixed |
| 30 | A player who vanished during role reveal, the host decision or the guess froze the match | fixed |
| 31 | If the host vanished on the results, the next game never started | fixed |
| 32 | A vote sent as the phase changed could count in the next vote | fixed |
| 33 | Creating a room could wipe the player list the lobby had just loaded ("0 / 8 joined") | fixed |
| 34 | A saved guest login that had expired or been deleted made creating and joining fail | fixed: a new guest is created |
| 35 | The host saw "Your turn / Finish Turn" during open discussion; the other players could not see who asks whom | fixed |
| 36 | A blocked microphone showed two red errors that looked like a failed room | fixed: one calm "listening only" note |
| 37 | The voice level meter redrew the whole game 6 times a second; leaving a room while voice was connecting could block the next connection | fixed |
| 38 | Raw database text was shown to players | fixed |
| 39 | A match that ended because someone left dropped the others in the lobby without a reason | fixed |
| 40 | The same database function was defined in up to three SQL files, so running them in the wrong order brought old bugs back | fixed: each function is defined once |
| 41 | The suspect picked in Round 3 stayed selected in the final vote | fixed |
| 42 | Setup and lobby each had their own copy of the seat editor and the settings controls | fixed: shared components |
| 43 | `setup.sql` stopped with 42P13 on the live project: an older `is_room_member` there names its parameter `_room_id`, which cannot be changed in place | fixed: old versions of all game functions are removed first, together with the access rules that depend on them |
| 44 | `round2_selections` on the live project has a primary key too narrow for one choice per player and room, so Round 2 would fail in every match | fixed: narrow keys and round limits on all match tables are replaced |
| 45 | Emoji reactions reached everyone but were tiny, short and far from the button, so they looked broken | fixed: speech bubble over the player plus a named note |
| 46 | Nobody could see whose turn it was in a discussion; the pairs were only listed in a table | fixed: one pair at a time, with colours and a "your turn" message |
| 47 | Everyone joined with the same character | fixed: a duplicate look is changed once, automatically |
| 48 | A second tap on "End discussion" showed an error although it had worked | fixed |
| 49 | People who joined at the same moment could get the same automatic character | fixed: each takes a different free one |
| 50 | With 20 players the standard 180 s leaves 9 s per question | fixed: the host sees a hint with a better value |
| 51 | Pass & Play: after "Hide and pass" the previous player's card or name showed again until the action was saved | fixed: the screen is covered until the next player is known |
| 52 | Pass & Play: questions followed a clock instead of the table | fixed: one question at a time with a "finished asking" button, whoever answered asks next in Round 1, no discussion timer |
| 53 | **Rule change, asked for by the owner, all modes.** Round 2 used to exclude the player who asked you in Round 1, Round 3 everybody you had already asked | fixed and live: Round 2 excludes the player you asked in Round 1, Round 3 allows anyone |
| 54 | **Change asked for by the owner.** Pass & Play sent the device round the whole table before the Impostor could guess | fixed: the last screen names the Impostor to everyone and offers the words at once. With several Impostors all are named and they pick one word together. Online and Local do not name anyone before the results. No SQL |
| 55 | Voice worked with `pnpm dev` only: a published site asked its own address for a token, and the `livekit-token` function was not deployed | fixed in the app, which now asks Supabase; the function is deployed and its tokens are accepted by LiveKit |

## E. Supabase status

The list below is from before steps 1 to 5. After them, a live check on 2026-12-29 found every table, column and function those steps add.

- **Present**: `rooms`, `players`, `game_live_state`, `game_sessions`, `game_questions`, `game_votes`, `game_player_states`, `game_impostor_guesses`, `game_words`, `round2_selections`, and an earlier generation of functions.
- **Missing**: all room-setting columns, `players.character_id`, `round3_selections`, `room_used_words`, `game_vote_history`, `game_match_scores`, `game_match_outcomes`, `game_reactions`, and functions such as `create_configured_room`, `start_next_game`, `get_game_results`, `get_session_results`, `can_join_voice`.
- **Anonymous sign-in**: on. Signed-out visitors have no table access. At least `play_again`, `confirm_my_role_seen`, `get_round2_status` and `get_round2_current_selection` can be called signed out, but refuse inside.
- **Not visible from outside**: policies, constraints, triggers, Realtime tables, buckets. `supabase/checks/inspect.sql` lists them, apart from buckets.
- **Base schema**: its original SQL is not in the repository. `supabase/tests/base-schema.sql` is a reconstruction for tests: column names are confirmed, while types, keys and policies are assumptions.
