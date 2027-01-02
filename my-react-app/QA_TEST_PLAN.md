# QA test plan

Results from 2026-12-29. **Auto** = `npm test` (the real SQL in an in-process Postgres, with permissions enforced).
**Browser** = the real app with separate sessions against a local stand-in for Supabase. Nothing below ran against the live project unless stated.

| Area | Scenario | Auto | Browser |
|---|---|---|---|
| Creation | Valid; invalid settings; unique codes | Pass | Pass (valid only) |
| Creation | Player list survives creation (Pass & Play, 9 seats) | - | Pass |
| Creation | Broken saved login recovers | Pass (rules) | Pass, **on the live project** |
| Creation | Old trigger present: a match still starts | Pass | Pass |
| Creation | Database failure | - | Not run |
| Joining | Valid, unknown code, duplicate name | Pass | Pass |
| Joining | Full room, started game, no duplicate seat | Pass | - |
| Joining | Reconnect after page reload | Pass (rejoin) | Pass |
| Lobby | Several players joining, live updates | - | Pass |
| Lobby | Too few players, not ready, non-host start | Pass | - |
| Lobby | Host leaves, everyone returns home | Pass | Pass |
| Gameplay | Role counts, random spread | Pass | - |
| Gameplay | Each player sees only their own role | Pass | Pass |
| Gameplay | Full match with and without Round 3 | Pass | Pass |
| Gameplay | Repeated, late and out-of-turn actions | Pass | - |
| Gameplay | Host closes the tab, match goes on, host returns to the same turn | Pass | Pass |
| Gameplay | Vanished player in role reveal, host decision, guess, results | Pass | - |
| Gameplay | Truly simultaneous actions | Not run: the test database has one connection. Protected by row locks | - |
| Gameplay | Player leaves in role reveal, selection, voting, guess | Pass | Host removal only |
| Gameplay | Timeouts, including with the host gone | Pass | Pass |
| Gameplay | Missed Realtime events recover within 10 s | - | Pass |
| Voting | One counted vote each, changes, self-vote, outsider vote | Pass | - |
| Voting | Missing votes on timeout | Pass | Pass |
| Voting | Ties | No effect by design | - |
| Rematch | Clean reset, new word, players kept, scores counted | Pass | Pass (reset) |
| Sessions | Second game keeps scores | Pass | Pass |
| Pass & Play | Full match, no role visible before hand-over | Pass | Pass |
| Security | Direct reads and writes of every table | Pass | - |
| Security | Internal functions, signed-out access, voting as someone else | Pass | - |
| Security | Scores hidden during a game | Pass | - |
| Layout | No sideways scroll at 375 px on game screens, results, setup and the Arabic lobby | - | Pass |
| Voice | Connects on the live project; microphone blocked | - | Connected; talking not tested |

**`setup.sql` on the live project:** two early runs stopped (42P13, then `round2_selections_pkey`) and changed nothing; both causes are fixed and covered by tests. The third run succeeded, with a self-test PASS for each mode.

**Live project after the setup:** two full games per mode with four scripted players and simultaneous actions: 0 failures. In the browser: Online, Local and Pass & Play to the results.

**New table, turns, reactions and lobby, 2026-12-30, live project:** see the roadmap. Online (3 players, 390 px, refresh during the discussion), Local (4 players, two of them real browsers; emojis clicked in one appeared over the right player in the other) and Pass & Play (8 seats) were played to the results; turn order, both turn messages, Arabic layout and sideways scrolling were checked.

**20 players, 2026-12-30:** automated: 20 players with 20 characters play a whole match, the 21st is refused, and an old 30-seat room is lowered. Browser, live project: a 20-seat Pass & Play game on computer and phone sizes, with the new characters shown only in the test page because the database did not know them yet. Not tested: 20 separate devices at once.

**Pass & Play hand-over and questions, 2026-12-30:** automated: the order of the questions, and the new rules for Rounds 2 and 3. Browser, live project: a 4-seat game to the results on phone and computer sizes, with every screen change recorded. No card appeared after "Hide and pass" until the next player had taken the device, and a refresh kept the current question. The live database still had the old Round 2 and 3 rules at that time.

**Pass & Play last guess, 2026-12-30, live project:** one Impostor (the host), two Impostors (with a refresh during the guess), and two Impostors who are not the host, each played to the results. The named players matched the role cards. An Online game was played again because it shares this screen.

**After the second `setup.sql` run, 2026-12-30, live project:** every `verify.sql` row says PASS. A scripted Local match with four players confirmed that new characters are accepted, Round 2 refuses the player you asked in Round 1, Round 3 offers everybody, and the match reaches the results.

**Voice function, 2027-01-02:** the function code ran in Node with the real settings: a room member gets a token that LiveKit accepts, an outsider gets 403, no sign-in 401, missing secrets 503. The deployed function gave the same results on the live project. Not tested: two people talking.

**Live project, 2026-12-29:** creating (all modes, 10 at once, 30 seats) and joining (same name at the same moment, lower-case code) passed. Starting a match failed before the setup (audit item 29) and works now.

## Mafia, 2027-01-02

**Auto** = `supabase/tests/mafia.test.mjs` and `src/mafia/rules.test.ts`. **Browser** = the real app against the local stand-in; the other
seats were played through the same database functions.

**Live project:** after `mafia-setup.sql` (both self-tests PASS), four scripted players played a match to a Citizens win: no foreign role visible,
direct reads of the secret tables refused, four votes at the same moment accepted, Realtime signals received. The app's screens were not run
against the live project.

| Scenario | Auto | Browser |
|---|---|---|
| Impossible role counts refused; total must equal the players | Pass | Pass (buttons) |
| Doctor and Investigator switched off: a citizen takes the card, the night never calls them | Pass | Pass (first night) |
| Player counts from 4 to 20, role distribution | Pass | 6, 7 and 20 players |
| Each player gets only their own role | Pass | Pass |
| First night: Mafia meets, Investigator checks, nobody dies | Pass | Pass |
| Discussion: +30 seconds once per player; skip when everybody wants to, take it back, disconnected and eliminated players | Pass | Pass (add, skip, take back) |
| Mafia must agree on one target | Pass | Pass |
| Doctor saves the target; self and repeated protection | Pass | Pass (save) |
| Mandatory secret vote, no self-vote, no second vote, missing votes | Pass | Pass |
| Tie, short talk, second vote, tie rule | Pass | Pass (second vote decided) |
| Out of the game: no vote, no action, spectator view | Pass | Pass |
| Citizens win; Mafia wins; all roles shown | Pass | Pass |
| Play again and back to the lobby | Pass | Pass |
| Page reload during the night | Pass | Pass |
| Host loses the connection, another player takes over | Pass | Pass |
| Host leaves: the others are back at the start page without a reload (Online lobby, running Mafia match) | - | Pass |
| Invitation link: only name and join; start page with two games; three modes in the Impostor | - | Pass |
| A chosen character shows at once on a slow network, and the last of several quick taps is saved | Pass (store) | Pass (17 ms with a 1.2 s network) |
| Two separate browser sessions in one room, emoji reactions | - | Pass |
| Direct database reads and writes, foreign rooms, signed-out visitors | Pass | - |
| Phone (390 px) and computer, Arabic and English, no sideways scroll | - | Pass |
| Pause and remove scripts, then install again | Pass | - |
| Real phones, voice at night, people out of the game not heard | Not run | Not run |

To test with several devices, see [Mafia on several devices](#mafia-on-several-devices).

### Mafia on several devices

1. Run the two scripts of `supabase/MAFIA_SETUP_GUIDE.md`.
2. On one computer: `pnpm dev`, then open the address in one normal window, one private window and two other browsers. Each needs its own
   browser profile, because tabs of one profile are the same player.
3. On phones: publish the frontend, because browsers allow the microphone only on `https`. Without voice, `pnpm dev --host` and the "Network"
   address are enough on the same Wi-Fi.
4. Create a Mafia room for 4 (1 Mafia, 1 Doctor, 1 Investigator, 1 Citizen) and join with the other three.
5. Check: nobody sees another role; only the called role has an open screen at night; an eliminated player is not heard.

## Live checks after the setup (needs three devices or browser profiles)

1. `supabase/checks/verify.sql` shows only PASS.
2. Create an Online room with 2 games. Join from two other devices.
3. Play game 1 with Round 3. Let one voting timer run out.
4. Reload one device in the middle of a round. It returns to its seat.
5. Check that game 2 starts by itself after 12 seconds and scores add up.
6. Press Play Again, then have the host leave. The others return to the home screen with a message.
7. Play one Pass & Play match.
8. Talk to each other on two devices (voice).

## Commands

```powershell
npm test
```

```powershell
npm run lint
```

```powershell
npm run build
```
