# Qspira (栖页)

Qspira is a player for QSP interactive stories. It opens local `.qsp` games in a browser or desktop window.

The web player supports the current and previous stable major versions of Chrome, Edge, Firefox, and Safari (macOS and iOS).

## Play a story

1. Select **Open** and choose a `.qsp` file.
2. In a browser, select the game's resource folder each time you open the game. The desktop app uses the `.qsp` file's folder automatically. Use **Resource** to choose a different folder.
3. Click a choice or use its number key. Press `0` for choice 10; for higher numbers, type the digits in sequence.

Use **Save** to store your progress and **Load** to restore it. Both dialogs show where your saves are stored. Choose **Export** to download a `.sav` file or **Import save** to add an existing file to your save list.

## Keyboard navigation

Start in **Main** or click a panel to select it. Shortcuts pause while you type in a text field.

| Keys                      | Action                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| `h` `j` `k` `l`           | Scroll left, down, up or right in the current panel.                                        |
| `d` / `u`                 | Scroll down or up by half the current panel's height.                                       |
| `gg` / `Shift` + `g`      | Jump to the top or bottom of the panel.                                                     |
| `Shift` + `h` `j` `k` `l` | Move to the panel in that direction.                                                        |
| `f`                       | Show hints for visible links and controls in the current panel. Type a hint to activate it. |
| `Shift` + `f`             | Show hints across Main, Stats and Objects.                                                  |
| `Backspace` / `Esc`       | Remove the last hint letter or exit hint mode.                                              |
| `o` / `s` / `r`           | Open a game, open the Save dialog or open the Load dialog to restore progress.              |

While hints are visible, single-key shortcuts and numbered actions pause. Mistyped keys leave the letters you've already entered in place. Press `Esc` to exit hint mode.

Desktop shortcuts for Open (`Ctrl+O`), Save (`Ctrl+S`) and Load (`Ctrl+L`) also work in hint mode. On macOS, use `⌘` in place of `Ctrl`.

## Desktop updates

The desktop app checks GitHub for a new stable release at startup and every 24 hours while running. Choose **View release** to open the download page. You decide when to download and install the update.
