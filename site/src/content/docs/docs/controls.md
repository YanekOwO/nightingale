---
title: Controls
---

Nightingale supports keyboard, gamepad, and touch input. The UI adapts to your input method automatically.

## Navigation

| Action | Keyboard | Gamepad |
|---|---|---|
| Move | Arrow keys | D-pad / Left stick |
| Confirm / Select | Enter | A (South) |
| Back / Cancel | Escape | B (East) / Start |
| Switch panel | Tab | — |
| Search songs | Type to filter | — |

## Playback

| Action | Keyboard | Gamepad |
|---|---|---|
| Pause / Resume | Space | Start |
| Exit to menu | Escape | B (East) |
| Toggle guide vocals | G | — |
| Guide volume up/down | + / - | — |
| Master volume down/up | `[` / `]` | — |
| Slow down/speed up | `,` / `.` | — |
| Set A, set B, clear loop | L | — |
| Jump to A | K | — |
| Cycle background theme | T | — |
| Cycle video flavor | F | — |
| Toggle microphone | M | — |
| Next microphone | N | — |
| Toggle mic monitoring | R | — |
| Toggle fullscreen | F11 | — |
| Skip Intro / Skip Outro | On-screen buttons | A (South) |

Touch devices show on-screen playback controls for core actions instead of relying on keyboard shortcuts. The controls start as a compact row; tap the chevron to reveal volume sliders, device pickers, and the monitor toggle, and tap it again to hide the row. Nightingale remembers which of the three states you left it in.

While a song is playing, Nightingale requests a screen wake lock so the display does not dim or lock mid-song. It releases the lock on pause, on song end, and when the tab is backgrounded, then requests it again when the tab becomes visible while playback is still running. Browsers without the Wake Lock API simply keep their normal screen behavior.

### Transport controls

Every playback screen also has a seek bar with four jump buttons: previous lyric line, back one second, forward one second, and next lyric line. Dragging the bar previews the position, and the song moves there when you let go. Jumping back rewinds the piano roll and removes the score you earned after the new position, so re-singing a line is scored once.

On touch screens the bar and buttons grow to finger-sized targets. On the phone queue page the same controls appear, but they drive the host's playback instead of the phone's.

Set the starting key and tempo from the song details sidebar after analysis. During playback, use the speed controls beside the transport to change tempo for this session while keeping your position and score. Playback mode, master volume, lyric placement and scale, piano roll detail scale, CJK romanization, preferred microphone, mic latency compensation, and analysis defaults live in **Settings**.

To repeat a passage, press **L** once at its start and again at its end. Press **K** to return to the start or **L** again to clear the loop. You can also use the loop buttons during playback and while paused. Changing speed keeps the same passage selected.

### Piano roll

Use the controls above the piano roll to change the time window or shift the visible range by an octave. The shaded notes show the vocal reference and the solid lines follow each singer. Without a vocal reference, you can still see your pitch, but the song is not scored.

Open **Vocal monitor** from the sidebar to practice without playing a song.

## Multiplayer

Use the people button beside **Play** or **Play Queue** to start a two-to-four-player session. Choose one microphone per singer and either a saved profile or **Guest**. During multiplayer, `M` and `N` are disabled because microphones are assigned to players before playback. See [Multiplayer](/docs/multiplayer/) for the full flow.

## Gamepad Notes

- Full navigation of menus, song selection, and settings via gamepad
- D-pad and left stick both work for navigation
- Face buttons map to confirm (A/South) and cancel (B/East)

## Settings Navigation

Settings use the same navigation model: move between General, Playback, Analysis, and Log tabs, change sliders/selects/buttons, and close or restore defaults without a mouse.
