# Development roadmap

Updated 2027-01-02. Numbers in brackets refer to section D of `PROJECT_AUDIT.md`.

| Priority | Item | Status | Required change | Files | Depends on | Tests |
|---|---|---|---|---|---|---|
| P0 | Mafia: database on the live project | Completed | - | `supabase/MAFIA_SETUP_GUIDE.md` | - | Self-test and a scripted match, both live |
| P0 | Mafia: rules, screens, characters, animations | Completed | - | `src/mafia/`, `supabase/sql/09` to `14` | - | `npm test`, browser run |
| P1 | Mafia: add time to the discussion, or skip it together | Completed | - | `supabase/sql/09`, `11` to `14`, `src/mafia/screens/day.tsx` | - | `npm test`, browser run |
| P1 | Start page with two games, Arabic first, join-only invitations, instant characters, room closes with its host | Completed | Publish | `src/pages/`, `src/App.tsx`, `src/room/` | - | `npm test`, browser run |
| P1 | Mafia: Doctor and Investigator are on/off switches | Completed | Publish | `settings-form.tsx`, `rules.ts` | - | `npm test`, browser run |
| P1 | Mafia: play on real phones, with voice | Not started | Play with 4 or more people | - | - | `QA_TEST_PLAN.md` |
| P0 | First five SQL scripts (1-11, 16) | Completed | - | Now part of `supabase/setup.sql` | - | Live check |
| P0 | Match cannot start on the live project (29-32) | Completed | `setup.sql` ran on the live project | `supabase/setup.sql` | - | Built-in self-test passed live |
| P0 | Play all three modes on the live project | Completed | - | - | Setup | `QA_TEST_PLAN.md` |
| P0 | Gameplay and security SQL | Completed | - | `supabase/sql/` | - | `npm test` |
| P0 | Production build (13) | Completed | - | - | - | `npm run build` |
| P0 | Pass & Play dead ends (12) | Completed | - | `App.tsx`, `game-page.tsx` | Upgrade | Browser run |
| P1 | Leaving, removal, closed rooms, resync (9, 14, 15) | Completed | - | `src/room/`, `manage-players.tsx` | Upgrade | `npm test`, browser run |
| P1 | First commit (28) | Completed | - | - | - | - |
| P1 | Voice in production (21) | In progress | Function, secrets and frontend are live. Test with two devices | `functions/livekit-token` | LiveKit keys | Two devices talking |
| P1 | Match survives an absent host | Completed in the scripts | Real host transfer is still open | `supabase/setup.sql`, `results-panel.tsx` | Setup | `npm test`, browser run |
| P1 | Online/offline indicators | Not started | Supabase Realtime presence | `src/room/sync.ts`, `game-table.tsx` | - | Close one tab |
| P2 | Seated characters, green/red turns, visible reactions, new lobby (45-47) | Completed | - | `person.tsx`, `game-table.tsx`, `turn.ts`, `lobby-page.tsx` | - | `npm test`, browser run |
| P1 | 20 players, 20 characters, 20 seats (49, 50) | Completed | Publish the new frontend | `02-tables.sql`, `03-rooms.sql`, `seating.ts`, `person.tsx` | - | `npm test`, browser run |
| P1 | New asking rules for Rounds 2 and 3 (53) | Completed | - | `05-questions.sql` | - | `npm test` |
| P1 | Pass & Play: private hand-over, question by question (51, 52) | Completed | Publish the new frontend | `App.tsx`, `game-page.tsx`, `question-panel.tsx`, `pass-play-cover.tsx`, `use-question-step.ts`, `turn.ts` | - | `npm test`, browser run |
| P1 | Pass & Play: the last screen names the Impostor and shows the words (54) | Completed | Publish the new frontend | `guess-panel.tsx`, `load.ts`, `match-actions.ts`, `store.ts` | - | `npm test`, browser run |
| P3 | "Next question" button | Not started | Turns follow the clock; ending one early needs a small database function | new SQL, `turn.ts` | - | `npm test` |
| P2 | Finish Arabic | Completed | A native speaker should read it once | `src/lib/i18n/` | - | Browser run |
| P2 | Large tables on phones | Completed | - | `game-table.tsx`, `index.css` | - | 9 seats at 375 px |
| P2 | Smaller first load (26) | Completed | - | `use-voice.ts` | - | Build size |
| P2 | Remove dead code and packages (23-25) | Completed | - | see audit | - | Build |
| P2 | Repeat-vote points (22) | Completed in the scripts | - | `supabase/setup.sql` | Setup | `npm test` |
| P2 | One definition per SQL function, small modules (27, 40-42) | Completed | - | `supabase/sql/`, `src/room/`, `components/shared/` | - | `npm test`, browser run |
| P3 | Edit settings in the lobby | Completed | - | `settings-editor.tsx` | - | Browser run |
| P3 | UI tests in the repository | Not started | Add a browser test runner | new | - | CI |

Mafia waits for a game on real phones; voice waits for a test with two devices.
